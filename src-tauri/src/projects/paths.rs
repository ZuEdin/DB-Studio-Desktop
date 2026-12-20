use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub fn resolve_projects_dir(app: &AppHandle) -> Result<PathBuf, String> {
  let base_dir = app
    .path()
    .document_dir()
    .or_else(|_| app.path().app_data_dir())
    .map_err(|e| format!("Konnte Benutzerverzeichnis nicht auflösen: {e}"))?;

  let projects_dir = base_dir.join("DB Studio Pro").join("Projects");
  if !projects_dir.exists() {
    fs::create_dir_all(&projects_dir)
      .map_err(|e| format!("Konnte Projektordner nicht anlegen: {e}"))?;
  }
  Ok(projects_dir)
}

pub fn sanitize_project_id(id: &str) -> Result<String, String> {
  let safe_id: String = id
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
    .collect();
  if safe_id.is_empty() {
    return Err("Ungültige Projekt-ID".to_string());
  }
  Ok(safe_id)
}

pub fn sanitize_filename(name: &str, fallback_id: &str) -> String {
  let cleaned: String = name
    .trim()
    .chars()
    .map(|c| match c {
      '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
      c if c.is_control() => '_',
      _ => c,
    })
    .collect();
  let trimmed = cleaned.trim_matches(|c: char| c == ' ' || c == '.');
  if trimmed.is_empty() {
    fallback_id.to_string()
  } else {
    trimmed.to_string()
  }
}

pub fn is_project_filename(path: &Path) -> bool {
  path
    .file_name()
    .and_then(|n| n.to_str())
    .map(|n| n.ends_with(".dbsp") || n.ends_with(".dbstudio") || n.ends_with(".dbstudio.json"))
    .unwrap_or(false)
}

pub fn is_project_extension(arg: &str) -> bool {
  let lower = arg.to_lowercase();
  lower.ends_with(".dbsp") || lower.ends_with(".dbstudio") || lower.ends_with(".dbstudio.json")
}

pub fn is_access_extension(arg: &str) -> bool {
  let lower = arg.to_lowercase();
  lower.ends_with(".accdb") || lower.ends_with(".mdb")
}

pub fn read_project_id_from_file(path: &Path) -> Option<String> {
  let content = fs::read_to_string(path).ok()?;
  let parsed: Value = serde_json::from_str(&content).ok()?;
  parsed.get("id").and_then(|v| v.as_str()).map(|s| s.to_string())
}

pub fn find_all_files_for_id(dir: &Path, id: &str) -> Vec<PathBuf> {
  let mut matches = Vec::new();
  if let Ok(entries) = fs::read_dir(dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_file() && is_project_filename(&path) {
        if read_project_id_from_file(&path).as_deref() == Some(id) {
          matches.push(path);
        }
      }
    }
  }
  matches
}

pub fn find_existing_project_file(app: &AppHandle, id: &str) -> Result<Option<PathBuf>, String> {
  let safe_id = sanitize_project_id(id)?;
  let dir = resolve_projects_dir(app)?;

  for ext in ["dbsp", "dbstudio", "dbstudio.json"] {
    let candidate = dir.join(format!("{safe_id}.{ext}"));
    if candidate.exists() {
      return Ok(Some(candidate));
    }
  }

  Ok(find_all_files_for_id(&dir, id).into_iter().next())
}

pub fn resolve_named_project_file(dir: &Path, id: &str, name: &str) -> Result<PathBuf, String> {
  let safe_id = sanitize_project_id(id)?;
  let base_name = sanitize_filename(name, &safe_id);
  let primary = dir.join(format!("{base_name}.dbsp"));

  if !primary.exists() || read_project_id_from_file(&primary).as_deref() == Some(id) {
    return Ok(primary);
  }

  let short_id: String = safe_id.chars().take(8).collect();
  Ok(dir.join(format!("{base_name}_{short_id}.dbsp")))
}
