use super::{run_command_in, LocalCmdResult};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

#[tauri::command]
pub fn run_docker_compose(target_dir: String, action: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  let args: Vec<&str> = match action.as_str() {
    "up" => vec!["compose", "up", "-d"],
    "down" => vec!["compose", "down"],
    "ps" => vec!["compose", "ps"],
    _ => return Err(format!("Unbekannte Docker-Aktion: {action}")),
  };
  run_command_in(&dir, "docker", &args)
}

#[tauri::command]
pub fn build_local_tauri_app(target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  run_command_in(&dir, "npm", &["run", "tauri", "build"])
}

#[tauri::command]
pub fn clean_local_deploy_dir(target_dir: String) -> Result<usize, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Ok(0);
  }
  let mut removed = 0usize;
  let entries = fs::read_dir(&dir)
    .map_err(|e| format!("Fehler beim Lesen des Zielordners: {e}"))?;

  for entry in entries.flatten() {
    let path = entry.path();
    let name = path
      .file_name()
      .and_then(|n| n.to_str())
      .unwrap_or_default();

    if name == ".git" || name.starts_with(".env") {
      continue;
    }

    if name == "node_modules" {
      #[cfg(target_os = "windows")]
      {
        let _ = Command::new("cmd")
          .args(["/C", "rmdir", &path.to_string_lossy()])
          .output();
      }
      #[cfg(not(target_os = "windows"))]
      {
        let _ = fs::remove_file(&path);
      }
      removed += 1;
      continue;
    }

    if path.is_dir() {
      if fs::remove_dir_all(&path).is_ok() {
        removed += 1;
      }
    } else if fs::remove_file(&path).is_ok() {
      removed += 1;
    }
  }

  Ok(removed)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
  let target = PathBuf::from(&path);
  if !target.exists() {
    return Err(format!("Pfad existiert nicht: {path}"));
  }

  #[cfg(target_os = "windows")]
  {
    if target.is_file() {
      Command::new("explorer.exe")
        .arg(format!("/select,{}", target.display()))
        .spawn()
        .map_err(|e| format!("Explorer konnte nicht gestartet werden: {e}"))?;
    } else {
      Command::new("explorer.exe")
        .arg(target)
        .spawn()
        .map_err(|e| format!("Explorer konnte nicht gestartet werden: {e}"))?;
    }
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = open::that(&target);
  }

  Ok(())
}
