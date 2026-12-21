use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsWatchEventPayload {
  pub path: String,
  pub exists: bool,
  pub size: u64,
  pub modified_ms: u128,
}

#[derive(Default)]
pub struct FsWatcherRegistry {
  pub active: Arc<Mutex<HashMap<String, bool>>>,
}

fn read_stamp(path: &PathBuf) -> (bool, u64, u128) {
  match fs::metadata(path) {
    Ok(meta) => {
      let mod_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0);
      (true, meta.len(), mod_ms)
    }
    Err(_) => (false, 0, 0),
  }
}

#[tauri::command]
pub fn watch_path_changes(
  app: AppHandle,
  registry: State<'_, FsWatcherRegistry>,
  path: String,
) -> Result<(), String> {
  let clean = path.trim().to_string();
  if clean.is_empty() {
    return Err("Pfad darf nicht leer sein.".to_string());
  }
  {
    let mut map = registry.active.lock().map_err(|_| "Lock-Fehler".to_string())?;
    if map.get(&clean) == Some(&true) {
      return Ok(());
    }
    map.insert(clean.clone(), true);
  }

  let active_ref = Arc::clone(&registry.active);
  std::thread::spawn(move || {
    let pb = PathBuf::from(&clean);
    let mut last_stamp = read_stamp(&pb);

    loop {
      std::thread::sleep(Duration::from_millis(1500));
      let still_watching = active_ref
        .lock()
        .map(|m| m.get(&clean) == Some(&true))
        .unwrap_or(false);
      if !still_watching {
        break;
      }

      let next_stamp = read_stamp(&pb);
      if next_stamp != last_stamp {
        last_stamp = next_stamp;
        let _ = app.emit(
          "fs-watch-changed",
          FsWatchEventPayload {
            path: clean.clone(),
            exists: next_stamp.0,
            size: next_stamp.1,
            modified_ms: next_stamp.2,
          },
        );
      }
    }
  });

  Ok(())
}

#[tauri::command]
pub fn unwatch_path_changes(
  registry: State<'_, FsWatcherRegistry>,
  path: String,
) -> Result<(), String> {
  let mut map = registry.active.lock().map_err(|_| "Lock-Fehler".to_string())?;
  map.remove(path.trim());
  Ok(())
}
