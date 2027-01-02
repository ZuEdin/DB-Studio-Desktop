use crate::projects::paths::{resolve_projects_dir, storage_key};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::Write;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupResult {
  pub success: bool,
  pub file_path: String,
  pub rotated_count: usize,
  pub total_backups: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
  pub file_name: String,
  pub file_path: String,
  pub size_kb: f64,
  pub modified_ms: u64,
  pub legacy: bool,
  pub error: Option<String>,
}

fn resolve_backups_dir(app: &AppHandle, custom_dir: Option<String>) -> Result<PathBuf, String> {
  let dir = if let Some(custom) = custom_dir.filter(|s| !s.trim().is_empty()) {
    PathBuf::from(custom)
  } else {
    let base = app
      .path()
      .document_dir()
      .or_else(|_| app.path().app_data_dir())
      .map_err(|e| format!("Konnte Benutzerverzeichnis nicht auflösen: {e}"))?;
    base.join("DB Studio Pro").join("Backups")
  };

  if !dir.exists() {
    fs::create_dir_all(&dir)
      .map_err(|e| format!("Konnte Backup-Ordner nicht anlegen: {e}"))?;
  }
  Ok(dir)
}

static BACKUP_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn validate_project(bytes: &[u8], id: &str) -> Result<Value, String> {
  let project: Value = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
  if project["id"].as_str() != Some(id) || !project["name"].is_string() {
    return Err("Sicherung gehört nicht zu diesem Projekt".into());
  }
  let tables = project["data"]["tables"].as_array().ok_or("Tabellen fehlen")?;
  for table in tables {
    let fields = table["fields"].as_array().ok_or("Felder fehlen")?;
    if !table["name"].is_string() || fields.iter().any(|f| !f["name"].is_string() || !f["type"].is_string())
      || table.get("data").is_some_and(|rows| !rows.as_array().is_some_and(|a| a.iter().all(Value::is_object))) {
      return Err("Ungültige Tabellenstruktur".into());
    }
  }
  Ok(project)
}

fn publish(path: &Path, bytes: &[u8]) -> Result<(), String> {
  let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Zielordner fehlt")?)
    .map_err(|e| e.to_string())?;
  tmp.write_all(bytes).and_then(|_| tmp.as_file().sync_all()).map_err(|e| e.to_string())?;
  tmp.persist_noclobber(path).map_err(|e| e.to_string())?;
  Ok(())
}

// Keep legacy files in place. Only verified, managed snapshots may rotate.
fn read_snapshot(path: &Path, id: &str, legacy: bool) -> Result<Value, String> {
  if !fs::symlink_metadata(path).map_err(|e| e.to_string())?.is_file() {
    return Err("Keine reguläre Sicherungsdatei".into());
  }
  let bytes = fs::read(path).map_err(|e| e.to_string())?;
  if !legacy {
    let stem = path.file_stem().and_then(|s| s.to_str()).ok_or("Dateiname fehlt")?;
    if !stem.starts_with("backup-") || !stem.ends_with(&format!("-{:x}", Sha256::digest(&bytes))) {
      return Err("Prüfsumme der Sicherung stimmt nicht".into());
    }
  }
  validate_project(&bytes, id)
}

fn snapshots(root: &Path, id: &str, include_legacy: bool) -> Result<Vec<BackupEntry>, String> {
  let mut list = Vec::new();
  for (dir, legacy) in [(root.join(storage_key(id)?), false), (root.to_owned(), true)] {
    if (legacy && !include_legacy) || !dir.try_exists().map_err(|e| e.to_string())? {
      continue;
    }
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
      let entry = entry.map_err(|e| e.to_string())?;
      let path = entry.path();
      if path.extension().and_then(|e| e.to_str()) != Some("dbsp") {
        continue;
      }
      let error = read_snapshot(&path, id, legacy).err();
      // Report damaged managed backups alongside valid ones. Never rotate them.
      if error.is_some() && (legacy || !include_legacy) {
        continue;
      }
      let meta = entry.metadata().map_err(|e| e.to_string())?;
      let modified = meta.modified().map_err(|e| e.to_string())?;
      list.push(BackupEntry {
        file_name: entry.file_name().to_string_lossy().into_owned(),
        file_path: path.to_string_lossy().into_owned(),
        size_kb: (meta.len() as f64 / 1024.0 * 10.0).round() / 10.0,
        modified_ms: modified.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64,
        legacy,
        error,
      });
    }
  }
  list.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms).then_with(|| b.file_name.cmp(&a.file_name)));
  Ok(list)
}

fn create_snapshot(root: &Path, id: &str, bytes: &[u8], keep: usize) -> Result<BackupResult, String> {
  let _lock = BACKUP_LOCK.lock().map_err(|e| e.to_string())?;
  validate_project(bytes, id)?;
  let dir = root.join(storage_key(id)?);
  fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let time = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?;
  let name = format!("backup-{}-{:016x}-{:x}.dbsp", time.as_nanos(), rand::random::<u64>(), Sha256::digest(bytes));
  let path = dir.join(&name);
  let previous = snapshots(root, id, false)?;
  publish(&path, bytes)?;
  read_snapshot(&path, id, false)?;
  let mut rotated_count = 0;
  for old in previous.iter().skip(keep.saturating_sub(1)) {
    let old_path = dir.join(&old.file_name);
    read_snapshot(&old_path, id, false)?;
    fs::remove_file(old_path).map_err(|e| format!("Sicherung erstellt, Rotation fehlgeschlagen: {e}"))?;
    rotated_count += 1;
  }
  Ok(BackupResult {
    success: true,
    file_path: path.to_string_lossy().into_owned(),
    rotated_count,
    total_backups: previous.len() + 1 - rotated_count,
  })
}

#[tauri::command]
pub fn create_local_backup(
  app: AppHandle, project_id: String, project_json: String, backup_dir: Option<String>, max_keep: Option<usize>,
) -> Result<BackupResult, String> {
  create_snapshot(&resolve_backups_dir(&app, backup_dir)?, &project_id, project_json.as_bytes(), max_keep.unwrap_or(10))
}

#[tauri::command]
pub fn list_local_backups(app: AppHandle, project_id: String, backup_dir: Option<String>) -> Result<Vec<BackupEntry>, String> {
  snapshots(&resolve_backups_dir(&app, backup_dir)?, &project_id, true)
}

fn restore_copy(root: &Path, projects: &Path, id: &str, file: &str, legacy: bool) -> Result<String, String> {
  let key = storage_key(id)?;
  if file.contains(['/', '\\', ':']) || !file.ends_with(".dbsp") {
    return Err("Ungültiger Dateiname".into());
  }
  let path = if legacy { root.join(file) } else { root.join(key).join(file) };
  let mut project = read_snapshot(&path, id, legacy)?;
  let new_id = format!("{:032x}", rand::random::<u128>());
  let base_name = project["name"]
    .as_str()
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .unwrap_or("Projekt");
  let name = format!("{base_name} (Wiederherstellung {})", &new_id[..8]);
  project["id"] = new_id.clone().into();
  project["name"] = name.clone().into();
  project["isCloud"] = false.into();
  project["lastModified"] = (SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis() as u64).into();
  if let Some(obj) = project.as_object_mut() {
    obj.remove("localFilePath");
    obj.remove("owner");
  }
  let bytes = serde_json::to_vec_pretty(&project).map_err(|e| e.to_string())?;
  publish(&projects.join(format!("{new_id}.dbsp")), &bytes)?;
  Ok(name)
}

#[tauri::command]
pub fn restore_local_backup(app: AppHandle, project_id: String, file_name: String, legacy: bool, backup_dir: Option<String>) -> Result<String, String> {
  restore_copy(&resolve_backups_dir(&app, backup_dir)?, &resolve_projects_dir(&app)?, &project_id, &file_name, legacy)
}

#[cfg(test)]
mod tests {
  use super::*;
  use serde_json::json;

  fn project(id: &str, name: &str) -> Value {
    json!({"id": id, "name": name, "data": {"tables": [
      {"name":"Customers", "fields":[{"name":"id","type":"INT"}], "data":[{"id":7}]}
    ], "forms": [{"id":"form1"}]}})
  }

  #[test]
  fn rotation_is_scoped_and_never_touches_legacy_or_foreign_files() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    for name in ["Firma", "Firma_2025", "Firma_2026"] {
      let bytes = project(name, name).to_string();
      fs::write(root.join(format!("{name}_123.dbsp")), &bytes).unwrap();
      create_snapshot(root, name, bytes.as_bytes(), 2).unwrap();
    }
    let bytes = project("Firma", "Renamed").to_string();
    let a = create_snapshot(root, "Firma", bytes.as_bytes(), 2).unwrap();
    let b = create_snapshot(root, "Firma", bytes.as_bytes(), 2).unwrap();
    assert_ne!(a.file_path, b.file_path);
    assert!(Path::new(&a.file_path).exists());
    assert_eq!(b.rotated_count, 1);
    let foreign = project("other", "Firma").to_string();
    let stray = root.join(storage_key("Firma").unwrap()).join(format!("backup-1-{:x}.dbsp", Sha256::digest(&foreign)));
    fs::write(&stray, &foreign).unwrap();
    assert!(create_snapshot(root, "Firma", foreign.as_bytes(), 1).is_err());
    create_snapshot(root, "Firma", bytes.as_bytes(), 1).unwrap();
    assert!(stray.exists());
    assert!(snapshots(root, "Firma", true).unwrap().iter().any(|e| e.error.is_some()));
    fs::remove_file(stray).unwrap();
    for id in ["Firma", "Firma_2025", "Firma_2026"] {
      assert_eq!(snapshots(root, id, true).unwrap().len(), 2);
    }
  }

  #[test]
  fn physical_end_to_end_backup_and_restore_preserves_data_currency_and_original_project() {
    let dir = tempfile::tempdir().unwrap();
    let backups_root = dir.path().join("backups");
    let projects_root = dir.path().join("projects");
    fs::create_dir_all(&projects_root).unwrap();

    let orig_id = "proj_e2e_restore_01";
    let original = json!({
      "formatVersion": "2.0",
      "id": orig_id,
      "name": "FinanzDemo",
      "isCloud": true,
      "localFilePath": "C:/temp/original.dbsp",
      "owner": "alice",
      "lastModified": 1700000000000u64,
      "data": {
        "tables": [
          {
            "id": "t_kunden",
            "name": "kunden",
            "fields": [
              {"id": "f_kid", "name": "id", "type": "INTEGER", "isPrimaryKey": true},
              {"id": "f_kname", "name": "name", "type": "VARCHAR", "allowNull": false}
            ],
            "data": [
              {"id": 1, "name": "Müller GmbH"},
              {"id": 2, "name": "Österreich AG"}
            ]
          },
          {
            "id": "t_buchungen",
            "name": "buchungen",
            "fields": [
              {"id": "f_bid", "name": "id", "type": "INTEGER", "isPrimaryKey": true},
              {"id": "f_bkid", "name": "kunde_id", "type": "INTEGER", "allowNull": false},
              {"id": "f_betrag", "name": "betrag_eur", "type": "CURRENCY", "precision": 18, "scale": 4}
            ],
            "data": [
              {"id": 10, "kunde_id": 1, "betrag_eur": "149.9000"},
              {"id": 11, "kunde_id": 1, "betrag_eur": "-0.0001"},
              {"id": 12, "kunde_id": 2, "betrag_eur": "99999999999999.9999"}
            ]
          }
        ],
        "relationships": [
          {
            "id": "r_kb",
            "fromTableId": "t_kunden",
            "fromFieldId": "f_kid",
            "toTableId": "t_buchungen",
            "toFieldId": "f_bkid",
            "type": "1:N"
          }
        ],
        "forms": [{"id": "form_main", "name": "Buchungsformular", "sourceId": "t_buchungen"}],
        "reports": [{"id": "rep_main", "name": "Saldenliste", "sourceId": "t_buchungen"}]
      }
    });

    let orig_bytes = serde_json::to_vec_pretty(&original).unwrap();
    let orig_path = projects_root.join(format!("{orig_id}.dbsp"));
    fs::write(&orig_path, &orig_bytes).unwrap();
    let orig_sha_before = format!("{:x}", Sha256::digest(&orig_bytes));

    // 1. Create physical backup snapshot
    let backup = create_snapshot(&backups_root, orig_id, &orig_bytes, 5).unwrap();
    assert!(backup.success);
    let backup_path = PathBuf::from(&backup.file_path);
    assert!(backup_path.is_file(), "Backup file must physically exist");
    let backup_bytes = fs::read(&backup_path).unwrap();
    let backup_sha = format!("{:x}", Sha256::digest(&backup_bytes));
    assert_eq!(backup_sha, orig_sha_before, "Backup file must match original bytes bit-for-bit");

    // 2. Restore into projects directory as an isolated copy
    let backup_file_name = backup_path.file_name().unwrap().to_string_lossy().into_owned();
    let restored_name = restore_copy(&backups_root, &projects_root, orig_id, &backup_file_name, false).unwrap();
    assert!(restored_name.starts_with("FinanzDemo (Wiederherstellung "));

    // 3. Original project file must remain byte-for-bit unchanged
    let orig_bytes_after = fs::read(&orig_path).unwrap();
    let orig_sha_after = format!("{:x}", Sha256::digest(&orig_bytes_after));
    assert_eq!(orig_sha_after, orig_sha_before, "Original project must never be mutated by restore");

    // 4. Find restored project file and verify metadata delta + 100% content & FK fidelity
    let restored_files: Vec<PathBuf> = fs::read_dir(&projects_root)
      .unwrap()
      .filter_map(|e| e.ok().map(|x| x.path()))
      .filter(|p| p != &orig_path && p.extension().and_then(|s| s.to_str()) == Some("dbsp"))
      .collect();
    assert_eq!(restored_files.len(), 1, "Expected exactly one restored project file");

    let restored: Value = serde_json::from_slice(&fs::read(&restored_files[0]).unwrap()).unwrap();
    assert_ne!(restored["id"].as_str().unwrap(), orig_id, "Restore assigns a new isolated project ID");
    assert_eq!(restored["name"].as_str().unwrap(), restored_name);
    assert_eq!(restored["isCloud"], json!(false));
    assert!(restored.get("localFilePath").is_none());
    assert!(restored.get("owner").is_none());

    // Exact content fidelity (tables, currency decimals, relationships, forms, reports)
    assert_eq!(restored["data"], original["data"]);

    // Verify internal FK integrity (every buchungen.kunde_id exists in kunden.id)
    let kunden_ids: Vec<i64> = restored["data"]["tables"][0]["data"]
      .as_array()
      .unwrap()
      .iter()
      .map(|r| r["id"].as_i64().unwrap())
      .collect();
    for row in restored["data"]["tables"][1]["data"].as_array().unwrap() {
      let fk = row["kunde_id"].as_i64().unwrap();
      assert!(kunden_ids.contains(&fk), "Broken FK reference kunde_id={fk}");
    }

    println!(
      "BACKUP_RESTORE_PROOF_OK orig_sha={orig_sha_before} backup_sha={backup_sha} restored_id={}",
      restored["id"].as_str().unwrap()
    );
  }

  fn restored_club(club: &Value) -> Value {
    let dir = tempfile::tempdir().unwrap();
    let projects = tempfile::tempdir().unwrap();
    let bytes = serde_json::to_vec(club).unwrap();
    create_snapshot(dir.path(), "club-reference", &bytes, 10).unwrap();
    let entry = snapshots(dir.path(), "club-reference", true).unwrap().pop().unwrap();
    restore_copy(dir.path(), projects.path(), "club-reference", &entry.file_name, false).unwrap();
    let file = fs::read_dir(projects.path()).unwrap().next().unwrap().unwrap().path();
    let copy: Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
    assert_ne!(copy["id"], club["id"]);
    assert_eq!(copy["data"], club["data"]);
    copy
  }

  #[test]
  fn large_club_restore_preserves_all_rows_and_designs() {
    let mut club = if let Some(out) = std::env::var_os("CLUB_EXPORT") {
      serde_json::from_slice(&fs::read(PathBuf::from(out).join("Club.dbsp")).unwrap()).unwrap()
    } else {
      project("club-reference", "Club")
    };
    let rows = club["data"]["tables"].as_array_mut().unwrap().last_mut().unwrap()["data"].as_array_mut().unwrap();
    for i in rows.len() + 1..=50_000 {
      rows.push(json!({"id":i, "member":1, "cents":4200}));
    }
    assert_eq!(rows.len(), 50_000);
    restored_club(&club);
  }

  #[test]
  #[ignore = "requires ACCESS_FIXTURES from accessMigration.test.ts"]
  fn access_fixture_restore() {
    let folder = PathBuf::from(std::env::var_os("ACCESS_FIXTURES").unwrap());
    for ext in ["mdb", "accdb"] {
      for engine in ["native", "browser"] {
        let file = folder.join(format!("Members.{ext}.{engine}.dbsp"));
        let project: Value = serde_json::from_slice(&fs::read(file).unwrap()).unwrap();
        let copy = restored_club(&project);
        assert_eq!(copy["data"]["tables"].as_array().unwrap().len(), 7);
      }
    }
  }

  #[test]
  #[ignore = "requires CLUB_EXPORT from the frontend club test"]
  fn club_excel_sqlite_restore() {
    use crate::db::excel_native::excel_import_sheet_preview;
    use crate::db::sqlite::{sqlite_execute_query, sqlite_export_to_file};

    let out = PathBuf::from(std::env::var_os("CLUB_EXPORT").expect("missing CLUB_EXPORT"));
    let workbook = out.join("Club.xlsx").to_string_lossy().into_owned();
    let mut club: Value = serde_json::from_slice(&fs::read(out.join("Club.dbsp")).unwrap()).unwrap();
    let db_dir = tempfile::tempdir().unwrap();
    let path = db_dir.path().join("Club.sqlite").to_string_lossy().into_owned();
    let tables = &mut club["data"]["tables"];
    sqlite_export_to_file(path.clone(), serde_json::from_value(tables.clone()).unwrap()).unwrap();
    let query = |sql: &str| sqlite_execute_query(path.clone(), sql.into(), None).unwrap().rows;
    assert_eq!(query("SELECT count(*) AS members FROM Members"), [json!({"members":2})]);
    assert_eq!(query("SELECT count(*) AS dues, sum(cents) AS cents, count(m.id) AS linked
                      FROM Dues d LEFT JOIN Members m ON d.member=m.id"),
               [json!({"dues":3,"cents":7075,"linked":3})]);

    for (name, sql) in [("Members", "SELECT * FROM Members ORDER BY id"), ("Dues", "SELECT * FROM Dues ORDER BY id")] {
      let sheet = excel_import_sheet_preview(workbook.clone(), name.into(), None).unwrap();
      let rows = query(sql);
      assert_eq!(sheet.total_rows, rows.len());
      assert_eq!(sheet.rows.len(), rows.len());
      for (cells, row) in sheet.rows.iter().zip(&rows) {
        assert_eq!(sheet.headers.len(), row.as_object().unwrap().len());
        for (key, cell) in sheet.headers.iter().zip(cells) {
          let value = &row[key];
          if cell.is_number() {
            assert_eq!(cell.as_f64(), value.as_f64());
          } else {
            assert_eq!(cell, value);
          }
        }
      }
      let table = tables.as_array_mut().unwrap().iter_mut().find(|t| t["name"] == name).unwrap();
      // The backup must contain the actual SQLite result, not a second copy of the input.
      assert_eq!(table["data"].as_array().unwrap(), &rows);
      table["data"] = Value::Array(rows);
    }
    let copy = restored_club(&club);
    fs::write(out.join("Club.restored.dbsp"), serde_json::to_vec(&copy).unwrap()).unwrap();
  }

  #[test]
  fn legacy_and_managed_restore_validate_source_and_publish_only_copies() {
    let dir = tempfile::tempdir().unwrap();
    let projects = tempfile::tempdir().unwrap();
    let root = dir.path();
    let active = projects.path().join("Firma.dbsp");
    fs::write(&active, "active").unwrap();
    let original = project("A", "Firma");
    let bytes = original.to_string();
    fs::write(root.join("Firma_123.dbsp"), &bytes).unwrap();
    create_snapshot(root, "A", bytes.as_bytes(), 2).unwrap();
    let list = snapshots(root, "A", true).unwrap();
    assert_eq!(list.len(), 2);
    for entry in list {
      let restore = |id| restore_copy(root, projects.path(), id, &entry.file_name, entry.legacy);
      assert!(restore("B").is_err());
      assert_eq!(read_snapshot(Path::new(&entry.file_path), "A", entry.legacy).unwrap(), original);
      // Simulate an unavailable output directory between validation and publication.
      assert!(restore_copy(root, &active, "A", &entry.file_name, entry.legacy).is_err());
      assert_eq!(fs::read(&active).unwrap(), b"active");
      let name = restore("A").unwrap();
      let restored = fs::read_dir(projects.path()).unwrap().filter_map(|e| {
        let bytes = fs::read(e.ok()?.path()).ok()?;
        serde_json::from_slice::<Value>(&bytes).ok()
      }).find(|v| v["name"] == name).unwrap();
      assert_ne!(restored["id"], "A");
      assert_eq!(restored["data"], original["data"]);
      fs::write(&entry.file_path, if entry.legacy { "{".into() } else { project("A","Changed").to_string() }).unwrap();
      assert!(restore("A").is_err());
    }
    assert!(publish(&active, b"overwrite").is_err());
    assert_eq!(fs::read(&active).unwrap(), b"active");
    assert_eq!(fs::read_dir(projects.path()).unwrap().count(), 3);
  }
}
