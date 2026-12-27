use super::paths::{
  find_all_files_for_id, find_existing_project_file, is_project_filename,
  resolve_named_project_file, resolve_projects_dir, remember_project, locate_project,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, State};

pub struct PendingOpenFile(pub Mutex<Option<String>>);
pub struct PendingAccessFile(pub Mutex<Option<String>>);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccessOpenPayload {
  pub file_name: String,
  pub file_path: String,
  pub bytes: Vec<u8>,
}

pub fn build_access_payload(file_path: &str) -> Result<AccessOpenPayload, String> {
  let path = PathBuf::from(file_path);
  let file_name = path
    .file_name()
    .and_then(|n| n.to_str())
    .unwrap_or("database.accdb")
    .to_string();
  let bytes = fs::read(&path)
    .map_err(|e| format!("Konnte Access-Datei nicht lesen ({file_path}): {e}"))?;
  Ok(AccessOpenPayload {
    file_name,
    file_path: file_path.to_string(),
    bytes,
  })
}

fn write_atomic(target_path: &Path, content: &str) -> Result<(), String> {
  if let Some(parent) = target_path.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent)
        .map_err(|e| format!("Konnte Zielordner nicht anlegen ({}): {e}", parent.display()))?;
    }
  }
  let tmp_name = format!(
    "{}.tmp.{}",
    target_path
      .file_name()
      .and_then(|n| n.to_str())
      .unwrap_or("project"),
    std::process::id()
  );
  let tmp_path = target_path.with_file_name(tmp_name);
  {
    let mut file = fs::File::create(&tmp_path)
      .map_err(|e| format!("Temporäre Datei konnte nicht erstellt werden ({}): {e}", tmp_path.display()))?;
    file
      .write_all(content.as_bytes())
      .map_err(|e| format!("Fehler beim Schreiben der temporären Datei: {e}"))?;
    file
      .sync_all()
      .map_err(|e| format!("Fehler beim Synchronisieren auf Datenträger: {e}"))?;
  }
  if let Err(e) = fs::rename(&tmp_path, target_path) {
    let _ = fs::remove_file(&tmp_path);
    return Err(format!("Atomares Umbenennen fehlgeschlagen ({}): {e}", target_path.display()));
  }
  Ok(())
}

pub fn save_local_project_inner(app: &AppHandle, project: &Value) -> Result<(), String> {
  save_in_dir(&resolve_projects_dir(app)?, project)
}

fn save_in_dir(dir: &Path, project: &Value) -> Result<(), String> {
  if project["isMetadataOnly"] == true || !project["data"]["tables"].is_array() {
    return Err("Unvollständige Projektdaten. Speichern abgebrochen.".into());
  }
  let id = project
    .get("id")
    .and_then(|v| v.as_str())
    .ok_or_else(|| "Projekt enthält keine gültige 'id'".to_string())?;
  let name = project
    .get("name")
    .and_then(|v| v.as_str())
    .unwrap_or("Datenbank");

  // Serialize name selection and publication across desktop windows.
  static SAVE_LOCK: Mutex<()> = Mutex::new(());
  let _save = SAVE_LOCK.lock().map_err(|e| e.to_string())?;
  let previous = locate_project(dir, id)?;
  let target_path = resolve_named_project_file(dir, id, name)?;

  let serialized = serde_json::to_string_pretty(project)
    .map_err(|e| format!("Fehler beim Serialisieren des Projekts: {e}"))?;

  write_atomic(&target_path, &serialized)?;

  remember_project(dir, id, &target_path);
  if let Some(old) = previous.filter(|p| p != &target_path) {
    let saved = target_path.canonicalize().map_err(|e| e.to_string())?;
    if old.canonicalize().map_err(|e| e.to_string())? != saved
      && super::paths::read_project_id_from_file(&old).as_deref() == Some(id) {
      fs::remove_file(&old).map_err(|e| format!("Gespeichert, alte Datei nicht entfernt ({}): {e}", old.display()))?;
    }
  }
  Ok(())
}

pub fn get_local_project_inner(app: &AppHandle, id: &str) -> Result<Option<Value>, String> {
  let Some(file_path) = find_existing_project_file(app, id)? else {
    return Ok(None);
  };
  let content = fs::read_to_string(&file_path)
    .map_err(|e| format!("Fehler beim Lesen der Projektdatei: {e}"))?;
  let parsed: Value = serde_json::from_str(&content)
    .map_err(|e| format!("Fehler beim Parsen der Projektdatei: {e}"))?;
  Ok(Some(parsed))
}

#[tauri::command]
pub fn get_local_projects_dir(app: AppHandle) -> Result<String, String> {
  let dir = resolve_projects_dir(&app)?;
  Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn save_local_project(app: AppHandle, project: Value) -> Result<(), String> {
  save_local_project_inner(&app, &project)
}

#[tauri::command]
pub fn list_local_projects(app: AppHandle) -> Result<Vec<Value>, String> {
  let dir = resolve_projects_dir(&app)?;
  let entries = fs::read_dir(&dir)
    .map_err(|e| format!("Fehler beim Lesen des Projektordners: {e}"))?;

  let mut projects: Vec<Value> = Vec::new();

  for entry in entries.flatten() {
    let path = entry.path();
    if !path.is_file() || !is_project_filename(&path) {
      continue;
    }

    if let Ok(content) = fs::read_to_string(&path) {
      if let Ok(parsed) = serde_json::from_str::<Value>(&content) {
        let id = parsed.get("id").cloned().unwrap_or(Value::Null);
        if let Some(key) = id.as_str() { remember_project(&dir, key, &path); }
        let name = parsed.get("name").cloned().unwrap_or_else(|| json!("Unbenannt"));
        let last_modified = parsed.get("lastModified").cloned().unwrap_or_else(|| json!(0));
        let is_cloud = parsed.get("isCloud").cloned().unwrap_or_else(|| json!(false));
        let owner = parsed.get("owner").cloned().unwrap_or(Value::Null);
        let db_type = parsed
          .pointer("/data/backendConfig/dbType")
          .cloned()
          .unwrap_or(Value::Null);
        let language = parsed
          .pointer("/data/backendConfig/language")
          .cloned()
          .unwrap_or(Value::Null);

        projects.push(json!({
          "id": id,
          "name": name,
          "lastModified": last_modified,
          "isCloud": is_cloud,
          "owner": owner,
          "isMetadataOnly": true,
          "localFilePath": path.to_string_lossy().to_string(),
          "data": {
            "backendConfig": {
              "dbType": db_type,
              "language": language
            }
          }
        }));
      }
    }
  }

  projects.sort_by(|a, b| {
    let ta = a.get("lastModified").and_then(|v| v.as_i64()).unwrap_or(0);
    let tb = b.get("lastModified").and_then(|v| v.as_i64()).unwrap_or(0);
    tb.cmp(&ta)
  });

  Ok(projects)
}

#[tauri::command]
pub fn get_local_project(app: AppHandle, id: String) -> Result<Option<Value>, String> {
  get_local_project_inner(&app, &id)
}

#[tauri::command]
pub fn update_local_project_scope(app: AppHandle, id: String, is_cloud: bool) -> Result<(), String> {
  let Some(file_path) = find_existing_project_file(&app, &id)? else {
    return Ok(());
  };
  let content = fs::read_to_string(&file_path)
    .map_err(|e| format!("Fehler beim Lesen der Projektdatei: {e}"))?;
  let mut parsed: Value = serde_json::from_str(&content)
    .map_err(|e| format!("Fehler beim Parsen der Projektdatei: {e}"))?;

  if let Some(obj) = parsed.as_object_mut() {
    obj.insert("isCloud".to_string(), json!(is_cloud));
    let now_ms = std::time::SystemTime::now()
      .duration_since(std::time::UNIX_EPOCH)
      .map(|d| d.as_millis() as u64)
      .unwrap_or(0);
    obj.insert("lastModified".to_string(), json!(now_ms));
  }

  let serialized = serde_json::to_string_pretty(&parsed)
    .map_err(|e| format!("Fehler beim Serialisieren: {e}"))?;
  write_atomic(&file_path, &serialized)?;
  Ok(())
}

#[tauri::command]
pub fn delete_local_project(app: AppHandle, id: String) -> Result<(), String> {
  let dir = resolve_projects_dir(&app)?;
  for file_path in find_all_files_for_id(&dir, &id) {
    fs::remove_file(&file_path)
      .map_err(|e| format!("Fehler beim Löschen der Projektdatei: {e}"))?;
  }
  Ok(())
}

#[tauri::command]
pub fn take_pending_open_file(state: State<'_, PendingOpenFile>) -> Result<Option<Value>, String> {
  let path_opt = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler".to_string())?
    .take();

  let Some(file_path) = path_opt else {
    return Ok(None);
  };

  let content = fs::read_to_string(&file_path)
    .map_err(|e| format!("Konnte geöffnete Datei nicht lesen ({file_path}): {e}"))?;
  let parsed: Value = serde_json::from_str(&content)
    .map_err(|e| format!("Ungültiges DB-Studio-Dateiformat ({file_path}): {e}"))?;

  Ok(Some(parsed))
}

#[tauri::command]
pub fn is_runtime_mode_requested() -> bool {
  std::env::args().any(|arg| arg == "--runtime")
}

#[tauri::command]
pub fn take_pending_access_file(state: State<'_, PendingAccessFile>) -> Result<Option<AccessOpenPayload>, String> {
  let path_opt = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler".to_string())?
    .take();

  let Some(file_path) = path_opt else {
    return Ok(None);
  };

  Ok(Some(build_access_payload(&file_path)?))
}

#[tauri::command]
pub fn read_dropped_file_bytes(file_path: String) -> Result<AccessOpenPayload, String> {
  build_access_payload(&file_path)
}

#[tauri::command]
pub fn write_text_file(target_path: String, content: String) -> Result<String, String> {
  let path = PathBuf::from(&target_path);
  write_atomic(&path, &content)?;
  Ok(target_path)
}

#[cfg(test)]
mod save_tests {
  use super::*;
  use crate::projects::paths::READ_BYTES;

  #[test]
  fn indexed_save_rechecks_id_after_external_replacement_and_rename() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path();
    let mut project = json!({"id":"one","name":"Club","data":{"tables":[]}});
    save_in_dir(dir, &project).unwrap();
    let original = dir.join("Club.dbsp");
    assert!(save_in_dir(dir, &json!({"id":"one","name":"Club","isMetadataOnly":true})).is_err());
    assert_eq!(fs::read_to_string(&original).unwrap(), serde_json::to_string_pretty(&project).unwrap());
    fs::rename(&original, dir.join("Moved.dbsp")).unwrap();
    fs::write(&original, r#"{"id":"two"}"#).unwrap();
    project["name"] = json!("Renamed");
    save_in_dir(dir, &project).unwrap();
    assert_eq!(fs::read_to_string(original).unwrap(), r#"{"id":"two"}"#);
    assert!(!dir.join("Moved.dbsp").exists());
    assert_eq!(locate_project(dir, "one").unwrap(), Some(dir.join("Renamed.dbsp")));
  }

  #[test]
  fn measure_indexed_save() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path();
    let mut project = json!({"id":"main","name":"Club","data":{"tables":[],"payload":"x".repeat(1024 * 1024)}});
    save_in_dir(dir, &project).unwrap();
    for i in 0..31 {
      project["id"] = json!(format!("other-{i}"));
      fs::write(dir.join(format!("{i}.dbsp")), project.to_string()).unwrap();
    }
    project["id"] = json!("main");
    READ_BYTES.set(0);
    let start = std::time::Instant::now();
    let target = resolve_named_project_file(dir, "main", "Club").unwrap();
    write_atomic(&target, &serde_json::to_string_pretty(&project).unwrap()).unwrap();
    assert_eq!(find_all_files_for_id(dir, "main"), vec![target]);
    let old = (start.elapsed(), READ_BYTES.get());
    READ_BYTES.set(0);
    let start = std::time::Instant::now();
    save_in_dir(dir, &project).unwrap();
    let new = (start.elapsed(), READ_BYTES.get());
    println!("32 x 1 MiB, save time and project bytes read: scan {old:?}, indexed {new:?}");
    assert!(new.1 * 15 < old.1);
  }

  #[cfg(windows)]
  #[test]
  fn write_failure_on_locked_windows_project_preserves_original_and_cleans_temp() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path();
    let original_project = json!({
      "id": "club-c4",
      "name": "Club",
      "data": {
        "tables": [{"id": "t1", "name": "Old", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 1}]}]
      }
    });
    save_in_dir(dir, &original_project).unwrap();
    let target = dir.join("Club.dbsp");
    let before_bytes = fs::read(&target).unwrap();

    let updated_project = json!({
      "id": "club-c4",
      "name": "Club",
      "data": {
        "tables": [
          {"id": "t1", "name": "Old", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 1}]},
          {"id": "t2", "name": "Members501", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 2}]}
        ]
      }
    });

    // Mark the real Windows target file read-only so atomic rename fails with OS error 5
    let mut perms = fs::metadata(&target).unwrap().permissions();
    perms.set_readonly(true);
    fs::set_permissions(&target, perms).unwrap();

    let err = save_in_dir(dir, &updated_project).unwrap_err();
    assert!(err.contains("Atomares Umbenennen fehlgeschlagen") || err.contains("Temporäre Datei"));

    let mut restore_perms = fs::metadata(&target).unwrap().permissions();
    restore_perms.set_readonly(false);
    fs::set_permissions(&target, restore_perms).unwrap();

    let entries: Vec<String> = fs::read_dir(dir)
      .unwrap()
      .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
      .collect();
    assert_eq!(entries, vec!["Club.dbsp".to_string()]);
    assert_eq!(fs::read(&target).unwrap(), before_bytes);
  }

  #[test]
  fn concurrent_saves_remain_valid_json_without_corruption() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().to_path_buf();
    let mut handles = Vec::new();
    for worker in 0..8 {
      let d = dir.clone();
      handles.push(std::thread::spawn(move || {
        for rev in 0..5 {
          let proj = json!({
            "id": "parallel-proj",
            "name": "ParallelClub",
            "lastModified": worker * 100 + rev,
            "data": {
              "tables": [{"id": "t1", "name": "Orders", "fields": [{"name": "id", "type": "INTEGER"}], "data": [{"id": worker * 10 + rev}]}]
            }
          });
          save_in_dir(&d, &proj).unwrap();
        }
      }));
    }
    for h in handles {
      h.join().unwrap();
    }
    let final_path = dir.join("ParallelClub.dbsp");
    let parsed: Value = serde_json::from_str(&fs::read_to_string(&final_path).unwrap()).unwrap();
    assert_eq!(parsed["id"], "parallel-proj");
    assert!(parsed["data"]["tables"].as_array().unwrap().len() == 1);
    let leftovers: Vec<String> = fs::read_dir(&dir)
      .unwrap()
      .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
      .filter(|n| n.contains(".tmp."))
      .collect();
    assert!(leftovers.is_empty(), "Unexpected temp files: {leftovers:?}");
  }
}
