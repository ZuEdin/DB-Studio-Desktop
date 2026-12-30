use super::io::{get_local_project_inner, save_local_project_inner, write_atomic};
use crate::projects::paths::{
  find_all_files_for_id, find_existing_project_file, is_project_filename, remember_project,
  resolve_projects_dir,
};
use serde_json::{json, Value};
use std::fs;
use tauri::AppHandle;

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
        if let Some(key) = id.as_str() {
          remember_project(&dir, key, &path);
        }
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
