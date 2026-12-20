use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

static LOG_FILE_PATH: OnceLock<Mutex<PathBuf>> = OnceLock::new();
const MAX_LOG_BYTES: u64 = 2 * 1024 * 1024; // 2 MB

pub fn resolve_logs_dir(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .unwrap_or_else(|_| std::env::temp_dir());
  let dir = base.join("DB Studio Pro").join("logs");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Log-Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir)
}

fn rotate_if_needed(path: &Path) {
  if let Ok(meta) = fs::metadata(path) {
    if meta.len() >= MAX_LOG_BYTES {
      let backup = path.with_extension("log.1");
      let _ = fs::remove_file(&backup);
      let _ = fs::rename(path, backup);
    }
  }
}

pub fn append_log(level: &str, message: &str) {
  let Some(lock) = LOG_FILE_PATH.get() else {
    return;
  };
  let Ok(path) = lock.lock() else {
    return;
  };
  rotate_if_needed(&path);
  let ts = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0);
  if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&*path) {
    let _ = writeln!(file, "[{ts}] [{level}] {message}");
  }
}

pub fn install_panic_hook(app: &AppHandle) {
  if let Ok(dir) = resolve_logs_dir(app) {
    let log_file = dir.join("app.log");
    let _ = LOG_FILE_PATH.set(Mutex::new(log_file));
    append_log("INFO", &format!("=== DB Studio Pro v{} gestartet ===", env!("CARGO_PKG_VERSION")));

    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
      let location = info
        .location()
        .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
        .unwrap_or_else(|| "unknown".to_string());
      let payload = if let Some(s) = info.payload().downcast_ref::<&str>() {
        (*s).to_string()
      } else if let Some(s) = info.payload().downcast_ref::<String>() {
        s.clone()
      } else {
        "Unknown panic payload".to_string()
      };
      append_log("PANIC", &format!("at {location}: {payload}"));
      default_hook(info);
    }));
  }
}

#[tauri::command]
pub fn get_app_logs_dir(app: AppHandle) -> Result<String, String> {
  let dir = resolve_logs_dir(&app)?;
  Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn read_recent_app_logs(app: AppHandle, max_lines: Option<usize>) -> Result<String, String> {
  let dir = resolve_logs_dir(&app)?;
  let log_file = dir.join("app.log");
  if !log_file.exists() {
    return Ok(String::new());
  }
  let raw = fs::read_to_string(&log_file)
    .map_err(|e| format!("Logfile konnte nicht gelesen werden: {e}"))?;
  let limit = max_lines.unwrap_or(100);
  let lines: Vec<&str> = raw.lines().collect();
  let start = lines.len().saturating_sub(limit);
  Ok(lines[start..].join("\n"))
}
