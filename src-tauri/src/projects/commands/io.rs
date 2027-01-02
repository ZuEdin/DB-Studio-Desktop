use crate::projects::paths::{
  find_existing_project_file, locate_project, read_project_id_from_file, remember_project,
  resolve_named_project_file, resolve_projects_dir,
};
use serde::Serialize;
use serde_json::Value;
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

pub(super) fn write_atomic(target_path: &Path, content: &str) -> Result<(), String> {
  if let Some(parent) = target_path.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent)
        .map_err(|e| format!("Konnte Zielordner nicht anlegen ({}): {e}", parent.display()))?;
    }
  }
  let parent = target_path.parent().ok_or("Zielordner fehlt.")?;
  let mut tmp = tempfile::NamedTempFile::new_in(parent)
    .map_err(|e| format!("Temporäre Datei konnte nicht erstellt werden: {e}"))?;
  tmp.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
  tmp.as_file().sync_all().map_err(|e| e.to_string())?;

  let mut current = tmp;
  for attempt in 0..6u64 {
    match current.persist(target_path) {
      Ok(_) => return Ok(()),
      Err(err) => {
        let is_readonly = fs::metadata(target_path)
          .map(|m| m.permissions().readonly())
          .unwrap_or(false);
        let is_transient_lock = cfg!(windows)
          && !is_readonly
          && matches!(
            err.error.kind(),
            std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::WouldBlock
          );
        if is_transient_lock && attempt < 5 {
          current = err.file;
          std::thread::sleep(std::time::Duration::from_millis(5u64 << attempt));
          continue;
        }
        return Err(format!(
          "Atomares Umbenennen fehlgeschlagen ({}): {}",
          target_path.display(),
          err
        ));
      }
    }
  }
  Ok(())
}

pub fn save_local_project_inner(app: &AppHandle, project: &Value) -> Result<(), String> {
  save_in_dir(&resolve_projects_dir(app)?, project)
}

pub(super) fn save_in_dir(dir: &Path, project: &Value) -> Result<(), String> {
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

  // Optimistic locking (T22): if caller supplies _expectedLastModified, reject stale overwrites
  if let Some(expected_lm) = project.get("_expectedLastModified").and_then(|v| v.as_i64()) {
    if let Some(existing_path) = previous.as_ref() {
      if let Ok(existing_raw) = fs::read_to_string(existing_path) {
        if let Ok(existing_val) = serde_json::from_str::<Value>(&existing_raw) {
          if let Some(disk_lm) = existing_val.get("lastModified").and_then(|v| v.as_i64()) {
            if disk_lm != expected_lm {
              return Err(format!(
                "CONFLICT: Projekt '{}' wurde zwischenzeitlich extern geändert (erwartet {}, auf Platte {}). Speichern abgebrochen, um Datenverlust zu verhindern.",
                name, expected_lm, disk_lm
              ));
            }
          }
        }
      }
    }
  }

  let mut clean_project = project.clone();
  if let Some(obj) = clean_project.as_object_mut() {
    obj.remove("_expectedLastModified");
  }

  let serialized = serde_json::to_string_pretty(&clean_project)
    .map_err(|e| format!("Fehler beim Serialisieren des Projekts: {e}"))?;

  write_atomic(&target_path, &serialized)?;

  remember_project(dir, id, &target_path);
  if let Some(old) = previous.filter(|p| p != &target_path) {
    let saved = target_path.canonicalize().map_err(|e| e.to_string())?;
    if old.canonicalize().map_err(|e| e.to_string())? != saved
      && read_project_id_from_file(&old).as_deref() == Some(id)
    {
      fs::remove_file(&old)
        .map_err(|e| format!("Gespeichert, alte Datei nicht entfernt ({}): {e}", old.display()))?;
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
pub fn take_pending_access_file(
  state: State<'_, PendingAccessFile>,
) -> Result<Option<AccessOpenPayload>, String> {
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
