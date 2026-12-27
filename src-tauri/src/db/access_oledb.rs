use std::path::Path;
use std::process::Command;

#[cfg(target_os = "windows")]
struct ActiveOledbState {
  pids: std::collections::HashMap<String, u32>,
  cancelled: std::collections::HashSet<String>,
}

#[cfg(target_os = "windows")]
static ACTIVE_OLEDB: std::sync::LazyLock<std::sync::Mutex<ActiveOledbState>> =
  std::sync::LazyLock::new(|| {
    std::sync::Mutex::new(ActiveOledbState {
      pids: std::collections::HashMap::new(),
      cancelled: std::collections::HashSet::new(),
    })
  });

#[cfg(target_os = "windows")]
fn kill_process_tree(pid: u32) {
  use std::os::windows::process::CommandExt;
  let _ = Command::new("taskkill")
    .creation_flags(0x08000000) // CREATE_NO_WINDOW
    .args(["/PID", &pid.to_string(), "/T", "/F"])
    .output();
}

#[cfg(target_os = "windows")]
pub fn cancel_native_oledb_request(request_id: Option<&str>) -> bool {
  let pids_to_kill: Vec<u32> = {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(req_id) = request_id {
      state.cancelled.insert(req_id.to_owned());
      state.pids.remove(req_id).into_iter().collect()
    } else {
      for key in state.pids.keys().cloned().collect::<Vec<_>>() {
        state.cancelled.insert(key);
      }
      state.pids.drain().map(|(_, pid)| pid).collect()
    }
  };
  let killed = !pids_to_kill.is_empty();
  for pid in pids_to_kill {
    kill_process_tree(pid);
  }
  killed || request_id.is_some()
}

#[cfg(target_os = "windows")]
fn run_cancelable_powershell(
  script: &str,
  envs: &[(&str, &str)],
  request_id: Option<&str>,
) -> Result<Vec<u8>, String> {
  use std::io::Read;
  use std::os::windows::process::CommandExt;
  use std::process::Stdio;

  let req_key = request_id.map(str::to_owned);
  if let Some(ref key) = req_key {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    if state.cancelled.remove(key) {
      return Err("Access-Import wurde abgebrochen.".to_string());
    }
  }

  let mut cmd = Command::new("powershell");
  cmd
    .creation_flags(0x08000000) // CREATE_NO_WINDOW
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .args(["-NoProfile", "-NonInteractive", "-Command", script]);
  for (k, v) in envs {
    cmd.env(k, v);
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("PowerShell-OLEDB-Aufruf fehlgeschlagen: {e}"))?;
  let pid = child.id();

  if let Some(ref key) = req_key {
    let already_cancelled = {
      let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
      if state.cancelled.contains(key) {
        true
      } else {
        state.pids.insert(key.clone(), pid);
        false
      }
    };
    if already_cancelled {
      kill_process_tree(pid);
    }
  }

  let mut stdout_pipe = child.stdout.take();
  let mut stderr_pipe = child.stderr.take();

  let out_handle = std::thread::spawn(move || {
    let mut buf = Vec::new();
    if let Some(ref mut pipe) = stdout_pipe {
      let _ = pipe.read_to_end(&mut buf);
    }
    buf
  });
  let err_handle = std::thread::spawn(move || {
    let mut buf = Vec::new();
    if let Some(ref mut pipe) = stderr_pipe {
      let _ = pipe.read_to_end(&mut buf);
    }
    buf
  });

  let status = child
    .wait()
    .map_err(|e| format!("PowerShell-OLEDB-Warten fehlgeschlagen: {e}"))?;
  let stdout = out_handle.join().unwrap_or_default();
  let stderr = err_handle.join().unwrap_or_default();

  let was_cancelled = if let Some(ref key) = req_key {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    state.pids.remove(key);
    state.cancelled.remove(key)
  } else {
    false
  };

  if was_cancelled {
    return Err("Access-Import wurde abgebrochen.".to_string());
  }

  if !status.success() {
    let err = String::from_utf8_lossy(&stderr).trim().to_string();
    return Err(if err.is_empty() {
      "Unbekannter OLEDB-Fehler".to_string()
    } else {
      err
    });
  }

  Ok(stdout)
}

#[tauri::command(async)]
pub fn access_inspect_native_oledb(
  file_path: String,
  password: Option<String>,
  request_id: Option<String>,
) -> Result<tauri::ipc::Response, String> {
  read_access(&file_path, password, request_id.as_deref()).map(tauri::ipc::Response::new)
}

#[tauri::command]
pub fn access_cancel_native_oledb(request_id: Option<String>) -> Result<bool, String> {
  #[cfg(target_os = "windows")]
  {
    Ok(cancel_native_oledb_request(request_id.as_deref()))
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = request_id;
    Ok(false)
  }
}

fn read_access(
  file_path: &str,
  password: Option<String>,
  request_id: Option<&str>,
) -> Result<Vec<u8>, String> {
  if !Path::new(&file_path).exists() {
    return Err(format!("Access-Datei nicht gefunden: {file_path}"));
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = (password, request_id);
    return Err("Nativer ACE/OLEDB-Treiber ist nur unter Windows verfügbar. Bitte Browser-WASM-Engine nutzen.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    std::fs::File::open(file_path).map_err(|err| match err.raw_os_error() {
      Some(32 | 33) => "Access-Datei ist exklusiv gesperrt. Bitte in Access schließen und erneut versuchen.".to_owned(),
      _ => format!("Kein Lesezugriff auf die Access-Datei: {err}"),
    })?;
    let pwd = password.unwrap_or_default();
    // Send UTF-8 bytes directly. The WebView decodes JSON once, without a Rust object tree.
    run_cancelable_powershell(
      include_str!("access_inspect.ps1"),
      &[
        ("DBSTUDIO_ACCESS_FILE", file_path),
        ("DBSTUDIO_ACCESS_PASSWORD", &pwd),
      ],
      request_id,
    )
  }
}

#[cfg(all(test, windows))]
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

#[cfg(all(test, windows))]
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

#[cfg(all(test, windows))]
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
      assert_eq!(rows.iter().map(|r| r["Cents"].as_i64().unwrap()).sum::<i64>(), 17*n*(n+1)/2 - 42*n);
    }
    assert_eq!(source, std::fs::read(&path).unwrap());
    std::fs::write(folder.join(format!("Members.{ext}.json")), bytes).unwrap();
  }
}

#[tauri::command]
pub fn access_export_native_oledb(
  target_path: String,
  format: String,
  tables: Vec<super::sqlite::SyncTablePayload>,
) -> Result<String, String> {
  #[cfg(not(target_os = "windows"))]
  {
    let _ = (target_path, format, tables);
    return Err("Der Export als .accdb / .mdb über ACE/Jet OLEDB ist nur unter Windows verfügbar.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::fs;
    use std::path::PathBuf;

    let out_path = PathBuf::from(&target_path);
    if let Some(parent) = out_path.parent() {
      if !parent.exists() {
        fs::create_dir_all(parent)
          .map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
      }
    }
    if out_path.exists() {
      fs::remove_file(&out_path)
        .map_err(|e| format!("Vorhandene Zieldatei konnte nicht überschrieben werden: {e}"))?;
    }

    let tmp_json = std::env::temp_dir().join(format!(
      "dbsp_access_export_{}.json",
      std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
    ));
    let json_payload = serde_json::to_string(&tables)
      .map_err(|e| format!("Fehler beim Serialisieren der Tabellendaten: {e}"))?;
    fs::write(&tmp_json, json_payload)
      .map_err(|e| format!("Konnte temporäre Export-Datei nicht schreiben: {e}"))?;

    let escaped_out = target_path.replace('\'', "''");
    let escaped_json = tmp_json.to_string_lossy().replace('\'', "''");
    let fmt_lower = format.to_lowercase();
    let providers_expr = if fmt_lower == "mdb" {
      "@('Provider=Microsoft.Jet.OLEDB.4.0;Data Source=' + $outPath + ';', 'Provider=Microsoft.ACE.OLEDB.16.0;Data Source=' + $outPath + ';Jet OLEDB:Engine Type=5;', 'Provider=Microsoft.ACE.OLEDB.12.0;Data Source=' + $outPath + ';Jet OLEDB:Engine Type=5;')"
    } else {
      "@('Provider=Microsoft.ACE.OLEDB.16.0;Data Source=' + $outPath + ';', 'Provider=Microsoft.ACE.OLEDB.12.0;Data Source=' + $outPath + ';')"
    };

    let ps_script = format!(
      r#"
$ErrorActionPreference = 'Stop'
$outPath = '{escaped_out}'
$jsonPath = '{escaped_json}'
$tables = Get-Content -Raw -Encoding UTF8 -Path $jsonPath | ConvertFrom-Json
if ($tables -isnot [System.Array]) {{ $tables = @($tables) }}

$candidates = {providers_expr}
$usedCs = ''
$cat = $null
foreach ($cs in $candidates) {{
  try {{
    if (Test-Path $outPath) {{ Remove-Item -Force $outPath -ErrorAction SilentlyContinue }}
    $cat = New-Object -ComObject ADOX.Catalog
    $cat.Create($cs) | Out-Null
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($cat)
    $cat = $null
    $usedCs = $cs
    break
  }} catch {{
    if ($cat) {{
      try {{ [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($cat) }} catch {{}}
      $cat = $null
    }}
  }}
}}

if (-not $usedCs) {{
  throw "Kein passender Microsoft Access/ACE/Jet OLEDB-Treiber gefunden. Bitte Microsoft Access Database Engine (ACE) installieren oder als .db (SQLite) bzw. schema.sql exportieren."
}}

function Map-AccessType([string]$t, [bool]$isPk) {{
  $u = ($t + '').ToUpper()
  if ($u -match 'INT|SERIAL') {{ return 'INTEGER' }}
  if ($u -match 'REAL|FLOAT|DOUBLE|DEC|NUM|CURR') {{ return 'DOUBLE' }}
  if ($u -match 'BOOL|BIT') {{ return 'BIT' }}
  if ($u -match 'DATE|TIME') {{ return 'DATETIME' }}
  if ($u -match 'MEMO|LONGTEXT|CLOB|JSON|RICH') {{ return 'LONGTEXT' }}
  if ($isPk) {{ return 'TEXT(120)' }}
  return 'TEXT(255)'
}}

$conn = New-Object System.Data.OleDb.OleDbConnection($usedCs)
$conn.Open()
try {{
  foreach ($tbl in $tables) {{
    if (-not $tbl.fields -or $tbl.fields.Count -eq 0) {{ continue }}
    $tName = ($tbl.name -replace '\]', ']]')
    $colDefs = @()
    foreach ($f in $tbl.fields) {{
      $fName = ($f.name -replace '\]', ']]')
      $isPk = [bool]$f.isPrimaryKey
      $aType = Map-AccessType $f.type $isPk
      if ($isPk) {{
        $colDefs += "[$fName] $aType PRIMARY KEY"
      }} else {{
        $colDefs += "[$fName] $aType"
      }}
    }}
    $createSql = "CREATE TABLE [$tName] (" + ($colDefs -join ', ') + ")"
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $createSql
    [void]$cmd.ExecuteNonQuery()

    if ($tbl.data) {{
      $colNames = @()
      $phs = @()
      foreach ($f in $tbl.fields) {{
        $fName = ($f.name -replace '\]', ']]')
        $colNames += "[$fName]"
        $phs += '?'
      }}
      $insertSql = "INSERT INTO [$tName] (" + ($colNames -join ', ') + ") VALUES (" + ($phs -join ', ') + ")"
      foreach ($row in $tbl.data) {{
        $insCmd = $conn.CreateCommand()
        $insCmd.CommandText = $insertSql
        foreach ($f in $tbl.fields) {{
          $val = $row.($f.name)
          $fType = Map-AccessType $f.type ([bool]$f.isPrimaryKey)
          $strVal = if ($null -eq $val) {{ '' }} else {{ ([string]$val).Trim() }}

          if ($fType -eq 'INTEGER') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Integer)
            $p.IsNullable = $true
            $parsedInt = 0
            $parsedDbl = 0.0
            if ($null -ne $val -and $strVal -ne '' -and [int]::TryParse($strVal, [ref]$parsedInt)) {{
              $p.Value = $parsedInt
            }} elseif ($null -ne $val -and $strVal -ne '' -and [double]::TryParse($strVal.Replace(',', '.'), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsedDbl) -and -not [double]::IsNaN($parsedDbl) -and -not [double]::IsInfinity($parsedDbl) -and $parsedDbl -ge [int]::MinValue -and $parsedDbl -le [int]::MaxValue) {{
              $p.Value = [int][Math]::Round($parsedDbl)
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'DOUBLE') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Double)
            $p.IsNullable = $true
            $parsedDbl = 0.0
            $normDbl = $strVal.Replace(',', '.')
            if ($null -ne $val -and $normDbl -ne '' -and [double]::TryParse($normDbl, [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsedDbl) -and -not [double]::IsNaN($parsedDbl) -and -not [double]::IsInfinity($parsedDbl)) {{
              $p.Value = $parsedDbl
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'BIT') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Boolean)
            $p.IsNullable = $true
            if ($val -is [bool]) {{
              $p.Value = [bool]$val
            }} else {{
              $isTrue = ($strVal -eq '1' -or $strVal -ieq 'true' -or $strVal -ieq 'ja' -or $strVal -ieq 'yes')
              $p.Value = $isTrue
            }}
          }} elseif ($fType -eq 'DATETIME') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Date)
            $p.IsNullable = $true
            $parsedDt = [datetime]::MinValue
            $okDt = $false
            if ($val -is [datetime]) {{
              $parsedDt = [datetime]$val
              $okDt = $true
            }} elseif ($null -ne $val -and $strVal -ne '') {{
              $okDt = [datetime]::TryParse($strVal, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::RoundtripKind, [ref]$parsedDt)
              if (-not $okDt) {{
                $okDt = [datetime]::TryParse($strVal, [ref]$parsedDt)
              }}
            }}
            if ($okDt -and $parsedDt.Year -ge 100 -and $parsedDt.Year -le 9999) {{
              $p.Value = New-Object DateTime($parsedDt.Year, $parsedDt.Month, $parsedDt.Day, $parsedDt.Hour, $parsedDt.Minute, $parsedDt.Second)
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'LONGTEXT') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::LongVarWChar)
            $p.IsNullable = $true
            if ($null -eq $val) {{
              $p.Size = 1
              $p.Value = [DBNull]::Value
            }} else {{
              $s = if ($val -is [System.Array] -or $val -is [pscustomobject]) {{ ($val | ConvertTo-Json -Compress -Depth 5) }} else {{ [string]$val }}
              $p.Size = [Math]::Max(1, $s.Length)
              $p.Value = $s
            }}
          }} else {{
            $maxLen = if ($fType -eq 'TEXT(120)') {{ 120 }} else {{ 255 }}
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::VarWChar, $maxLen)
            $p.IsNullable = $true
            if ($null -eq $val) {{
              $p.Value = [DBNull]::Value
            }} else {{
              $s = if ($val -is [System.Array] -or $val -is [pscustomobject]) {{ ($val | ConvertTo-Json -Compress -Depth 5) }} else {{ [string]$val }}
              $p.Value = if ($s.Length -gt $maxLen) {{ $s.Substring(0, $maxLen) }} else {{ $s }}
            }}
          }}
        }}
        try {{
          [void]$insCmd.ExecuteNonQuery()
        }} catch {{
          throw "Access-Export Fehler in Tabelle '$($tbl.name)': $($_.Exception.Message)"
        }}
      }}
    }}
  }}
}} finally {{
  $conn.Close()
}}
Write-Output $outPath
"#
    );

    let output = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
      .output();

    let _ = fs::remove_file(&tmp_json);

    let output = output.map_err(|e| format!("PowerShell-OLEDB-Export fehlgeschlagen: {e}"))?;
    if !output.status.success() {
      let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
      return Err(if err.is_empty() {
        "Unbekannter OLEDB-Exportfehler".to_string()
      } else {
        err
      });
    }

    Ok(target_path)
  }
}
