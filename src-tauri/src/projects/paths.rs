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

// Hash the exact ID so case, punctuation and Windows device names cannot alias.
pub fn storage_key(id: &str) -> Result<String, String> {
  use sha2::{Digest, Sha256};
  if id.trim().is_empty() {
    return Err("Leere Projekt-ID".into());
  }
  Ok(format!("project-{:x}", Sha256::digest(id.as_bytes())))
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

#[cfg(test)]
thread_local! { pub static READ_BYTES: std::cell::Cell<usize> = const { std::cell::Cell::new(0) }; }

pub fn read_project_id_from_file(path: &Path) -> Option<String> {
  let content = fs::read_to_string(path).ok()?;
  #[cfg(test)]
  READ_BYTES.set(READ_BYTES.get() + content.len());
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

// The index is a hint only. Recheck ownership before overwriting a file
// because users can move or replace .dbsp files outside the application.
type ProjectIndex = std::collections::HashMap<(PathBuf, String), PathBuf>;
static INDEX: std::sync::LazyLock<std::sync::Mutex<ProjectIndex>> =
  std::sync::LazyLock::new(Default::default);

pub fn remember_project(dir: &Path, id: &str, path: &Path) {
  let mut index = INDEX.lock().unwrap_or_else(|e| e.into_inner());
  index.insert((dir.to_owned(), id.to_owned()), path.to_owned());
}

pub fn locate_project(dir: &Path, id: &str) -> Result<Option<PathBuf>, String> {
  let cached = INDEX.lock().unwrap_or_else(|e| e.into_inner())
    .get(&(dir.to_owned(), id.to_owned())).cloned();
  if let Some(path) = cached {
    if read_project_id_from_file(&path).as_deref() == Some(id) {
      return Ok(Some(path));
    }
  }

  let safe_id = sanitize_project_id(id)?;
  for ext in ["dbsp", "dbstudio", "dbstudio.json"] {
    let candidate = dir.join(format!("{safe_id}.{ext}"));
    if read_project_id_from_file(&candidate).as_deref() == Some(id) {
      remember_project(dir, id, &candidate);
      return Ok(Some(candidate));
    }
  }

  let mut matches = find_all_files_for_id(dir, id);
  if matches.len() > 1 {
    return Err(format!("Mehrere Projektdateien für ID {id}. Bitte Zuordnung prüfen."));
  }
  let found = matches.pop();
  if let Some(path) = &found {
    remember_project(dir, id, path);
  }
  Ok(found)
}

pub fn find_existing_project_file(app: &AppHandle, id: &str) -> Result<Option<PathBuf>, String> {
  locate_project(&resolve_projects_dir(app)?, id)
}

pub fn resolve_named_project_file(dir: &Path, id: &str, name: &str) -> Result<PathBuf, String> {
  let safe_id = sanitize_project_id(id)?;
  let base_name = sanitize_filename(name, &safe_id);
  let primary = dir.join(format!("{base_name}.dbsp"));

  if !primary.try_exists().map_err(|e| e.to_string())? || read_project_id_from_file(&primary).as_deref() == Some(id) {
    return Ok(primary);
  }

  let short_id: String = safe_id.chars().take(8).collect();
  let secondary = dir.join(format!("{base_name}_{short_id}.dbsp"));
  if !secondary.try_exists().map_err(|e| e.to_string())? || read_project_id_from_file(&secondary).as_deref() == Some(id) {
    return Ok(secondary);
  }
  let unique = dir.join(format!("{}.dbsp", storage_key(id)?));
  if unique.try_exists().map_err(|e| e.to_string())? && read_project_id_from_file(&unique).as_deref() != Some(id) {
    return Err("Projektdatei bereits belegt".into());
  }
  Ok(unique)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn same_display_name_and_id_prefix_do_not_overwrite_projects() {
    let dir = tempfile::tempdir().unwrap();
    let ids = ["12345678-a", "12345678-b", "12345678-c"];
    for id in ids {
      let path = resolve_named_project_file(dir.path(), id, "Firma").unwrap();
      assert!(!path.exists());
      fs::write(path, serde_json::json!({"id": id}).to_string()).unwrap();
    }
    for id in ids {
      let path = resolve_named_project_file(dir.path(), id, "Firma").unwrap();
      assert_eq!(read_project_id_from_file(&path).as_deref(), Some(id));
    }
  }
}
