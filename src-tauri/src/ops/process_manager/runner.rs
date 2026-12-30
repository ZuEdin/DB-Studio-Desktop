use super::ports::{kill_pid_tree, kill_port_listeners};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningProcessInfo {
  pub id: String,
  pub pid: u32,
  pub project_name: String,
  pub target_dir: String,
  pub port: u16,
  pub command: String,
  pub started_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunnerLogEvent {
  pub runner_id: String,
  pub service: String,
  pub stream: String,
  pub line: String,
  pub timestamp_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunnerExitedEvent {
  pub runner_id: String,
  pub service: String,
  pub port: u16,
  pub exit_code: Option<i32>,
  pub timestamp_ms: u64,
}

pub struct ProcessRegistry(pub Mutex<HashMap<String, RunningProcessInfo>>);

impl Default for ProcessRegistry {
  fn default() -> Self {
    Self(Mutex::new(HashMap::new()))
  }
}

static RUNNER_LOG_BUFFER: std::sync::OnceLock<Mutex<Vec<RunnerLogEvent>>> = std::sync::OnceLock::new();

fn log_buffer() -> &'static Mutex<Vec<RunnerLogEvent>> {
  RUNNER_LOG_BUFFER.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn record_and_emit_runner_log(app: &AppHandle, event: RunnerLogEvent) {
  if let Ok(mut buf) = log_buffer().lock() {
    if buf.len() >= 300 {
      buf.drain(0..50);
    }
    buf.push(event.clone());
  }
  let _ = app.emit("runner-log", event);
}

pub fn clear_runner_log_buffer() {
  if let Ok(mut buf) = log_buffer().lock() {
    buf.clear();
  }
}

#[tauri::command]
pub fn get_recent_runner_logs() -> Vec<RunnerLogEvent> {
  log_buffer()
    .lock()
    .map(|buf| buf.clone())
    .unwrap_or_default()
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

pub fn spawn_managed_process(
  app: &AppHandle,
  id: &str,
  project_name: &str,
  target_dir: &Path,
  port: u16,
  program: &str,
  args: &[&str],
  extra_env: Option<(&str, String)>,
) -> Result<RunningProcessInfo, String> {
  // Vorherigen Prozess mit gleicher ID sauber beenden
  let registry = app.state::<ProcessRegistry>();
  if let Ok(mut map) = registry.0.lock() {
    if let Some(prev) = map.remove(id) {
      kill_pid_tree(prev.pid);
    }
  }

  #[cfg(target_os = "windows")]
  let mut cmd = {
    use std::os::windows::process::CommandExt;
    let is_direct_exe = matches!(
      program.to_ascii_lowercase().as_str(),
      "node" | "php" | "dotnet" | "python" | "python3"
    ) || program.to_ascii_lowercase().ends_with(".exe");
    let mut c = if is_direct_exe {
      let mut direct = Command::new(program);
      direct.args(args);
      direct
    } else {
      let mut shell = Command::new("cmd");
      shell.arg("/C").arg(program).args(args);
      shell
    };
    c.creation_flags(0x0800_0000);
    c
  };

  #[cfg(not(target_os = "windows"))]
  let mut cmd = {
    let mut c = Command::new(program);
    c.args(args);
    c
  };

  cmd
    .current_dir(target_dir)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

  // Always prepend local node_modules/.bin to PATH so vite, ng, nodemon, tsx, tauri etc.
  // resolve reliably even when node_modules is a Windows Junction or path contains spaces.
  let local_bin = target_dir.join("node_modules").join(".bin");
  if local_bin.is_dir() {
    let sep = if cfg!(windows) { ";" } else { ":" };
    let current_path = std::env::var("PATH").unwrap_or_default();
    cmd.env("PATH", format!("{}{sep}{current_path}", local_bin.display()));
  }

  if let Some((k, v)) = extra_env {
    cmd.env(k, v);
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("Konnte Prozess '{program}' nicht starten: {e}"))?;

  let pid = child.id();
  let info = RunningProcessInfo {
    id: id.to_string(),
    pid,
    project_name: project_name.to_string(),
    target_dir: target_dir.to_string_lossy().to_string(),
    port,
    command: format!("{} {}", program, args.join(" ")),
    started_at_ms: now_ms(),
  };

  if let Ok(mut map) = registry.0.lock() {
    map.insert(id.to_string(), info.clone());
  }

  // Stdout Live-Streaming
  if let Some(stdout) = child.stdout.take() {
    let app_clone = app.clone();
    let runner_id = id.to_string();
    let svc = project_name.to_string();
    std::thread::spawn(move || {
      let reader = BufReader::new(stdout);
      for line in reader.lines().map_while(Result::ok) {
        record_and_emit_runner_log(
          &app_clone,
          RunnerLogEvent {
            runner_id: runner_id.clone(),
            service: svc.clone(),
            stream: "stdout".to_string(),
            line,
            timestamp_ms: now_ms(),
          },
        );
      }
    });
  }

  // Stderr Live-Streaming
  if let Some(stderr) = child.stderr.take() {
    let app_clone = app.clone();
    let runner_id = id.to_string();
    let svc = project_name.to_string();
    std::thread::spawn(move || {
      let reader = BufReader::new(stderr);
      for line in reader.lines().map_while(Result::ok) {
        record_and_emit_runner_log(
          &app_clone,
          RunnerLogEvent {
            runner_id: runner_id.clone(),
            service: svc.clone(),
            stream: "stderr".to_string(),
            line,
            timestamp_ms: now_ms(),
          },
        );
      }
    });
  }

  // Auf Prozessende warten, aus Registry austragen und Frontend benachrichtigen
  let app_exit = app.clone();
  let runner_id_exit = id.to_string();
  let service_exit = project_name.to_string();
  std::thread::spawn(move || {
    let status = child.wait().ok();
    let exit_code = status.and_then(|s| s.code());
    let reg = app_exit.state::<ProcessRegistry>();
    if let Ok(mut map) = reg.0.lock() {
      if map.get(&runner_id_exit).map(|p| p.pid) == Some(pid) {
        map.remove(&runner_id_exit);
      }
    }
    let _ = app_exit.emit(
      "runner-exited",
      RunnerExitedEvent {
        runner_id: runner_id_exit,
        service: service_exit,
        port,
        exit_code,
        timestamp_ms: now_ms(),
      },
    );
  });

  Ok(info)
}

pub fn stop_all_runners(app: &AppHandle) {
  let registry = app.state::<ProcessRegistry>();
  if let Ok(mut map) = registry.0.lock() {
    for (_, info) in map.drain() {
      kill_pid_tree(info.pid);
      kill_port_listeners(info.port);
    }
  }
}

#[tauri::command]
pub fn list_running_processes(state: State<'_, ProcessRegistry>) -> Result<Vec<RunningProcessInfo>, String> {
  let map = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler bei Prozessliste".to_string())?;
  Ok(map.values().cloned().collect())
}

#[tauri::command]
pub fn stop_local_runner(state: State<'_, ProcessRegistry>, id: String) -> Result<bool, String> {
  let mut map = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler beim Stoppen".to_string())?;
  if let Some(info) = map.remove(&id) {
    kill_pid_tree(info.pid);
    kill_port_listeners(info.port);
    Ok(true)
  } else {
    Ok(false)
  }
}
