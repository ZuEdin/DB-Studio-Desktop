use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[tauri::command]
pub fn save_native_file_bytes(
  file_path: String,
  bytes: Vec<u8>,
  open_after_save: Option<bool>,
) -> Result<String, String> {
  let path = Path::new(&file_path);
  if let Some(parent) = path.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent)
        .map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
    }
  }
  fs::write(path, bytes)
    .map_err(|e| format!("Datei konnte nicht gespeichert werden ({file_path}): {e}"))?;

  if open_after_save.unwrap_or(false) {
    let _ = open::that(path);
  }

  Ok(file_path)
}

fn resolve_secrets_file(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("AppData-Verzeichnis nicht verfügbar: {e}"))?;
  if !base.exists() {
    fs::create_dir_all(&base).map_err(|e| format!("Fehler: {e}"))?;
  }
  Ok(base.join("dbstudio_secrets.json"))
}

#[tauri::command]
pub fn save_secure_secret(app: AppHandle, key: String, value: String) -> Result<(), String> {
  let path = resolve_secrets_file(&app)?;
  let mut map: HashMap<String, String> = if path.exists() {
    fs::read_to_string(&path)
      .ok()
      .and_then(|s| serde_json::from_str(&s).ok())
      .unwrap_or_default()
  } else {
    HashMap::new()
  };
  map.insert(key, value);
  let content = serde_json::to_string_pretty(&map).map_err(|e| format!("Fehler: {e}"))?;
  fs::write(&path, content).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
  Ok(())
}

#[tauri::command]
pub fn load_secure_secret(app: AppHandle, key: String) -> Result<Option<String>, String> {
  let path = resolve_secrets_file(&app)?;
  if !path.exists() {
    return Ok(None);
  }
  let map: HashMap<String, String> = fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();
  Ok(map.get(&key).cloned())
}
