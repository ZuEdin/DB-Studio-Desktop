use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn is_junction_or_symlink(path: &Path) -> bool {
  if let Ok(meta) = fs::symlink_metadata(path) {
    if meta.file_type().is_symlink() {
      return true;
    }
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::fs::MetadataExt;
      const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
      if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
        return true;
      }
    }
  }
  false
}

fn clear_readonly(path: &Path) {
  if let Ok(meta) = fs::symlink_metadata(path) {
    let mut perms = meta.permissions();
    if perms.readonly() {
      #[cfg(unix)]
      {
        use std::os::unix::fs::PermissionsExt;
        perms.set_mode(perms.mode() | 0o200);
      }
      #[cfg(not(unix))]
      {
        #[allow(clippy::permissions_set_readonly_false)]
        perms.set_readonly(false);
      }
      let _ = fs::set_permissions(path, perms);
    }
  }
}

fn remove_path_once(path: &Path) -> Result<(), String> {
  if !path.exists() && fs::symlink_metadata(path).is_err() {
    return Ok(());
  }

  // Junctions & Symlinks (z. B. node_modules / vendor / .venv) niemals rekursiv löschen,
  // damit der zentrale Shared-Runtime-Cache unberührt bleibt.
  if is_junction_or_symlink(path) {
    #[cfg(target_os = "windows")]
    {
      if fs::remove_dir(path).is_ok() || fs::remove_file(path).is_ok() {
        return Ok(());
      }
      let _ = Command::new("cmd")
        .args(["/C", "rmdir", &path.to_string_lossy()])
        .output();
      if !path.exists() && fs::symlink_metadata(path).is_err() {
        return Ok(());
      }
    }
    #[cfg(not(target_os = "windows"))]
    {
      if fs::remove_file(path).is_ok() || fs::remove_dir(path).is_ok() {
        return Ok(());
      }
    }
    return Err(format!("Symlink/Junction konnte nicht entfernt werden: {}", path.display()));
  }

  if path.is_dir() {
    let entries = fs::read_dir(path)
      .map_err(|e| format!("Ordner nicht lesbar ({}): {e}", path.display()))?;
    for entry in entries.flatten() {
      remove_path_once(&entry.path())?;
    }
    clear_readonly(path);
    fs::remove_dir(path)
      .map_err(|e| format!("Ordner konnte nicht gelöscht werden ({}): {e}", path.display()))?;
  } else {
    clear_readonly(path);
    fs::remove_file(path)
      .map_err(|e| format!("Datei konnte nicht gelöscht werden ({}): {e}", path.display()))?;
  }
  Ok(())
}

fn remove_path_resilient(path: &Path) -> Result<(), String> {
  let mut last_err = String::new();
  for attempt in 0..5 {
    match remove_path_once(path) {
      Ok(()) => return Ok(()),
      Err(err) => {
        last_err = err;
        if attempt < 4 {
          std::thread::sleep(std::time::Duration::from_millis(200));
        }
      }
    }
  }
  Err(last_err)
}

#[tauri::command]
pub fn clean_local_deploy_dir(target_dir: String) -> Result<usize, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Ok(0);
  }
  let mut removed = 0usize;
  let mut failures: Vec<String> = Vec::new();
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

    match remove_path_resilient(&path) {
      Ok(()) => removed += 1,
      Err(err) => failures.push(format!("{name}: {err}")),
    }
  }

  if !failures.is_empty() {
    return Err(format!(
      "Einige Ordner/Dateien konnten nicht gelöscht werden (möglicherweise noch durch einen Prozess gesperrt): {}",
      failures.join(" | ")
    ));
  }

  Ok(removed)
}
