use super::inspect::{cancel_native_oledb_request, read_access, run_cancelable_powershell, ACTIVE_OLEDB};

#[test]
fn cancel_native_oledb_terminates_running_process() {
  let req_id = format!("test-cancel-{}", std::process::id());
  let req_clone = req_id.clone();
  let started = std::time::Instant::now();
  let handle = std::thread::spawn(move || {
    run_cancelable_powershell("Start-Sleep -Seconds 30; Write-Output 'done'", &[], Some(&req_clone))
  });

  // Wait until the PowerShell process is registered
  for _ in 0..100 {
    let registered = {
      let state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
      state.pids.contains_key(&req_id)
    };
    if registered {
      break;
    }
    std::thread::sleep(std::time::Duration::from_millis(50));
  }

  assert!(cancel_native_oledb_request(Some(&req_id)));
  let result = handle.join().unwrap();
  assert!(result.is_err());
  assert!(result.unwrap_err().contains("abgebrochen"));
  assert!(started.elapsed() < std::time::Duration::from_secs(10));

  let state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
  assert!(!state.pids.contains_key(&req_id));
  assert!(!state.cancelled.contains(&req_id));
}

#[test]
fn access_p0_edge_cases_unreadable_table_and_pure_date_format() {
  let tmp = tempfile::tempdir().unwrap();
  let dir = tmp.path();
  let link_target = dir.join("LinkTarget.mdb");
  let unreadable = dir.join("UnreadableTable.mdb");
  let date_file = dir.join("DateFormats.mdb");
  let setup_ps = format!(
    r#"
$ErrorActionPreference = 'Stop'
$engine = New-Object -ComObject DAO.DBEngine.120
$dbTarget = $engine.CreateDatabase('{}', ';LANGID=0x0409;CP=1252;COUNTRY=0', 64)
try {{
  $dbTarget.Execute('CREATE TABLE MissingSource (ID LONG PRIMARY KEY)')
}} finally {{ $dbTarget.Close() }}

$db1 = $engine.CreateDatabase('{}', ';LANGID=0x0409;CP=1252;COUNTRY=0', 64)
try {{
  $db1.Execute('CREATE TABLE ValidData (ID LONG PRIMARY KEY, Title TEXT(50))')
  $db1.Execute("INSERT INTO ValidData VALUES (1, 'Eins')")
  $db1.Execute("INSERT INTO ValidData VALUES (2, 'Zwei')")
  $td = $db1.CreateTableDef('BrokenLink')
  $td.Connect = ';DATABASE={}'
  $td.SourceTableName = 'MissingSource'
  $db1.TableDefs.Append($td)
}} finally {{ $db1.Close() }}
Remove-Item -LiteralPath '{}' -Force

$db2 = $engine.CreateDatabase('{}', ';LANGID=0x0409;CP=1252;COUNTRY=0', 64)
try {{
  $db2.Execute('CREATE TABLE DateSamples (ID LONG PRIMARY KEY, BirthDate DATETIME, ShiftTime DATETIME, RawStamp DATETIME)')
  $td2 = $db2.TableDefs.Item('DateSamples')
  $fDate = $td2.Fields.Item('BirthDate')
  $fDate.Properties.Append($fDate.CreateProperty('Format', 10, 'Short Date'))
  $fTime = $td2.Fields.Item('ShiftTime')
  $fTime.Properties.Append($fTime.CreateProperty('Format', 10, 'Long Time'))
  $db2.Execute('INSERT INTO DateSamples VALUES (1, #03/29/2026#, #14:35:42#, #03/29/2026 00:00:00#)')
  $db2.Execute('INSERT INTO DateSamples VALUES (2, #10/25/2026#, #00:05:09#, #12/26/2026 14:35:42#)')
}} finally {{ $db2.Close() }}
"#,
    link_target.to_string_lossy().replace('\'', "''"),
    unreadable.to_string_lossy().replace('\'', "''"),
    link_target.to_string_lossy().replace('\'', "''"),
    link_target.to_string_lossy().replace('\'', "''"),
    date_file.to_string_lossy().replace('\'', "''")
  );
  let setup_res = run_cancelable_powershell(&setup_ps, &[], None);
  if let Err(err) = setup_res {
    if err.contains("DAO.DBEngine.120") || err.contains("80040154") {
      eprintln!("Skipping DAO edge-case test (ACE/DAO 12 not installed): {err}");
      return;
    }
    panic!("DAO fixture creation failed: {err}");
  }

  // A3: Single unreadable/linked table in an otherwise valid file must fail with table name
  let original_unreadable = std::fs::read(&unreadable).unwrap();
  let err = read_access(unreadable.to_str().unwrap(), None, None).unwrap_err();
  assert!(err.contains("BrokenLink"), "Expected BrokenLink in error, got: {err}");
  assert_eq!(original_unreadable, std::fs::read(&unreadable).unwrap());

  // B1: Pure Date, pure Time, and unformatted midnight timestamp
  let bytes = read_access(date_file.to_str().unwrap(), None, None).unwrap();
  let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
  let table = json["tables"].as_array().unwrap().iter().find(|t| t["name"] == "DateSamples").unwrap();
  let cols = table["columns"].as_array().unwrap();
  assert_eq!(cols.iter().find(|c| c["name"] == "BirthDate").unwrap()["dataType"], "Date");
  assert_eq!(cols.iter().find(|c| c["name"] == "ShiftTime").unwrap()["dataType"], "Time");
  assert_eq!(cols.iter().find(|c| c["name"] == "RawStamp").unwrap()["dataType"], "DateTime");
  let rows = table["rows"].as_array().unwrap();
  assert_eq!(rows[0]["BirthDate"], "2026-03-29");
  assert_eq!(rows[1]["BirthDate"], "2026-10-25");
  assert_eq!(rows[0]["ShiftTime"], "14:35:42");
  assert_eq!(rows[1]["ShiftTime"], "00:05:09");
  assert_eq!(rows[0]["RawStamp"], "2026-03-29 00:00:00");
  assert_eq!(rows[1]["RawStamp"], "2026-12-26 14:35:42");
  let warnings = json["warnings"].as_array().unwrap();
  assert!(warnings.iter().any(|w| w.as_str().unwrap_or("").contains("DateSamples.RawStamp")));
}

#[test]
#[ignore = "requires scripts/access-fixtures.ps1 and ACE"]
fn access_fixture_roundtrip() {
  use std::os::windows::fs::OpenOptionsExt;
  let folder = std::path::PathBuf::from(std::env::var("ACCESS_FIXTURES").unwrap());
  let protected = folder.join("Protected.mdb");
  let original = std::fs::read(&protected).unwrap();
  {
    let _locked = std::fs::OpenOptions::new().read(true).share_mode(0).open(&protected).unwrap();
    assert!(read_access(protected.to_str().unwrap(), None, None).unwrap_err().contains("gesperrt"));
  }
  assert!(read_access(protected.to_str().unwrap(), Some("wrong".into()), None).is_err());
  assert!(read_access(protected.to_str().unwrap(), Some("fixture".into()), None).is_ok());
  assert_eq!(original, std::fs::read(&protected).unwrap());
  let corrupt = folder.join("Corrupt.mdb");
  std::fs::write(&corrupt, &original[..80]).unwrap();
  assert!(read_access(corrupt.to_str().unwrap(), None, None).is_err());
  for ext in ["mdb", "accdb"] {
    let path = folder.join(format!("Members.{ext}"));
    let source = std::fs::read(&path).unwrap();
    let start = std::time::Instant::now();
    let bytes = read_access(path.to_str().unwrap(), None, None).unwrap();
    println!("{ext} OLEDB: {:?}, {} bytes", start.elapsed(), bytes.len());
    let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    for n in [501, 0, 499, 500, 10001] {
      let name = format!("Members{n}");
      let table = json["tables"].as_array().unwrap().iter().find(|t| t["name"] == name).unwrap();
      assert_eq!(table["rowCount"], n);
      let rows = table["rows"].as_array().unwrap();
      let mut ids: Vec<_> = rows.iter().map(|r| r["ID"].as_i64().unwrap()).collect();
      ids.sort_unstable();
      assert_eq!(ids, (1..=n).collect::<Vec<_>>());
      assert_eq!(rows.iter().map(|r| r["Cents"].as_i64().unwrap()).sum::<i64>(), 17 * n * (n + 1) / 2 - 42 * n);
    }
    assert_eq!(source, std::fs::read(&path).unwrap());
    std::fs::write(folder.join(format!("Members.{ext}.json")), bytes).unwrap();
  }
}
