use crate::projects::paths::sanitize_filename;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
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

#[tauri::command]
pub fn create_local_backup(
  app: AppHandle,
  project_name: String,
  project_json: String,
  backup_dir: Option<String>,
  max_keep: Option<usize>,
) -> Result<BackupResult, String> {
  let dir = resolve_backups_dir(&app, backup_dir)?;
  let safe_name = sanitize_filename(&project_name, "Datenbank");
  let epoch_secs = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0);

  let file_name = format!("{safe_name}_{epoch_secs}.dbsp");
  let target_path = dir.join(&file_name);

  fs::write(&target_path, project_json)
    .map_err(|e| format!("Backup konnte nicht geschrieben werden: {e}"))?;

  let keep = max_keep.unwrap_or(10).max(1);
  let prefix = format!("{safe_name}_");
  let mut matching: Vec<(u64, PathBuf)> = Vec::new();

  if let Ok(entries) = fs::read_dir(&dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
        if name.starts_with(&prefix) && name.ends_with(".dbsp") {
          let modified = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
          matching.push((modified, path));
        }
      }
    }
  }

  matching.sort_by(|a, b| b.0.cmp(&a.0));
  let mut rotated_count = 0usize;
  if matching.len() > keep {
    for (_, old_path) in matching.iter().skip(keep) {
      if fs::remove_file(old_path).is_ok() {
        rotated_count += 1;
      }
    }
  }

  Ok(BackupResult {
    success: true,
    file_path: target_path.to_string_lossy().to_string(),
    rotated_count,
    total_backups: matching.len().saturating_sub(rotated_count),
  })
}

#[tauri::command]
pub fn list_local_backups(
  app: AppHandle,
  backup_dir: Option<String>,
) -> Result<Vec<BackupEntry>, String> {
  let dir = resolve_backups_dir(&app, backup_dir)?;
  let mut list = Vec::new();

  if let Ok(entries) = fs::read_dir(&dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if !path.is_file() {
        continue;
      }
      let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default()
        .to_string();
      if !file_name.ends_with(".dbsp") {
        continue;
      }
      if let Ok(meta) = entry.metadata() {
        let size_kb = ((meta.len() as f64) / 1024.0 * 10.0).round() / 10.0;
        let modified_ms = meta
          .modified()
          .ok()
          .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
          .map(|d| d.as_millis() as u64)
          .unwrap_or(0);
        list.push(BackupEntry {
          file_name,
          file_path: path.to_string_lossy().to_string(),
          size_kb,
          modified_ms,
        });
      }
    }
  }

  list.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
  Ok(list)
}
