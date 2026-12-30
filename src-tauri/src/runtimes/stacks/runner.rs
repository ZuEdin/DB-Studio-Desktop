use serde::Serialize;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StreamingLogEvent {
  pub runner_id: String,
  pub service: String,
  pub stream: String,
  pub line: String,
  pub timestamp_ms: u64,
}

/// Führt `npm` im Silent-Mode (ohne sichtbares CMD-Fenster) aus und streamt jede Zeile live an `runner-log`.
pub fn run_npm_streaming_in_dir(
  app: &AppHandle,
  dir: &Path,
  args: &[&str],
  service_name: &str,
) -> Result<String, String> {
  let now = || {
    SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis() as u64)
      .unwrap_or(0)
  };

  let _ = app.emit(
    "runner-log",
    StreamingLogEvent {
      runner_id: "shared_runtime".to_string(),
      service: service_name.to_string(),
      stream: "stdout".to_string(),
      line: format!("▶ npm {} (in {})", args.join(" "), dir.display()),
      timestamp_ms: now(),
    },
  );

  #[cfg(target_os = "windows")]
  let mut child = Command::new("cmd")
    .arg("/C")
    .arg("npm")
    .args(args)
    .current_dir(dir)
    .creation_flags(CREATE_NO_WINDOW)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("Konnte npm nicht starten: {e}"))?;

  #[cfg(not(target_os = "windows"))]
  let mut child = Command::new("npm")
    .args(args)
    .current_dir(dir)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("Konnte npm nicht starten: {e}"))?;

  let stdout = child.stdout.take();
  let stderr = child.stderr.take();

  let app_out = app.clone();
  let svc_out = service_name.to_string();
  let t_out = std::thread::spawn(move || {
    let mut collected = Vec::new();
    if let Some(out) = stdout {
      for line in BufReader::new(out).lines().map_while(Result::ok) {
        collected.push(line.clone());
        let _ = app_out.emit(
          "runner-log",
          StreamingLogEvent {
            runner_id: "shared_runtime".to_string(),
            service: svc_out.clone(),
            stream: "stdout".to_string(),
            line,
            timestamp_ms: SystemTime::now()
              .duration_since(UNIX_EPOCH)
              .map(|d| d.as_millis() as u64)
              .unwrap_or(0),
          },
        );
      }
    }
    collected.join("\n")
  });

  let app_err = app.clone();
  let svc_err = service_name.to_string();
  let t_err = std::thread::spawn(move || {
    let mut collected = Vec::new();
    if let Some(err) = stderr {
      for line in BufReader::new(err).lines().map_while(Result::ok) {
        collected.push(line.clone());
        let _ = app_err.emit(
          "runner-log",
          StreamingLogEvent {
            runner_id: "shared_runtime".to_string(),
            service: svc_err.clone(),
            stream: "stderr".to_string(),
            line,
            timestamp_ms: SystemTime::now()
              .duration_since(UNIX_EPOCH)
              .map(|d| d.as_millis() as u64)
              .unwrap_or(0),
          },
        );
      }
    }
    collected.join("\n")
  });

  let status = child.wait().map_err(|e| format!("npm wait Fehler: {e}"))?;
  let out_str = t_out.join().unwrap_or_default();
  let err_str = t_err.join().unwrap_or_default();
  let combined = format!("{out_str}\n{err_str}").trim().to_string();

  if status.success() {
    Ok(combined)
  } else {
    Err(combined)
  }
}
