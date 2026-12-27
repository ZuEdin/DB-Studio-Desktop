use serde::Serialize;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SidecarStatus {
  pub running: bool,
  pub pid: Option<u32>,
  pub port: u16,
  pub script_path: Option<String>,
}

pub struct SidecarState(pub Mutex<Option<SidecarProcess>>);

pub struct SidecarProcess {
  pub child: Child,
  pub port: u16,
  pub script_path: String,
}

impl Default for SidecarState {
  fn default() -> Self {
    Self(Mutex::new(None))
  }
}

pub fn stop_sidecar_internal(app: &AppHandle) {
  let state = app.state::<SidecarState>();
  if let Ok(mut guard) = state.0.lock() {
    #[allow(unused_mut)]
    if let Some(mut proc_info) = guard.take() {
      #[cfg(target_os = "windows")]
      {
        let pid = proc_info.child.id();
        let _ = Command::new("taskkill")
          .args(["/PID", &pid.to_string(), "/T", "/F"])
          .output();
      }
      #[cfg(not(target_os = "windows"))]
      {
        let _ = proc_info.child.kill();
      }
    }
  }
}

fn find_server_bundle(app: &AppHandle) -> Option<PathBuf> {
  let mut candidates = Vec::new();
  if let Ok(res_dir) = app.path().resource_dir() {
    candidates.push(res_dir.join("server.cjs"));
    candidates.push(res_dir.join("resources").join("server.cjs"));
  }
  if let Ok(cwd) = std::env::current_dir() {
    candidates.push(cwd.join("dist").join("server.cjs"));
    candidates.push(cwd.join("src-tauri").join("resources").join("server.cjs"));
  }
  candidates.into_iter().find(|p| p.exists())
}

#[tauri::command]
pub fn get_sidecar_status(state: State<'_, SidecarState>) -> Result<SidecarStatus, String> {
  let mut guard = state
    .0
    .lock()
    .map_err(|_| "Lock-Fehler beim Sidecar-Status".to_string())?;
  if let Some(proc_info) = guard.as_mut() {
    // Prüfen, ob Prozess noch läuft
    if let Ok(Some(_)) = proc_info.child.try_wait() {
      *guard = None;
      return Ok(SidecarStatus {
        running: false,
        pid: None,
        port: 3000,
        script_path: None,
      });
    }
    Ok(SidecarStatus {
      running: true,
      pid: Some(proc_info.child.id()),
      port: proc_info.port,
      script_path: Some(proc_info.script_path.clone()),
    })
  } else {
    Ok(SidecarStatus {
      running: false,
      pid: None,
      port: 3000,
      script_path: None,
    })
  }
}

#[tauri::command]
pub fn start_express_sidecar(app: AppHandle) -> Result<SidecarStatus, String> {
  stop_sidecar_internal(&app);

  let bundle_path = find_server_bundle(&app)
    .ok_or_else(|| "Kein gebündeltes server.cjs gefunden (bitte `npm run build` ausführen).".to_string())?;

  #[cfg(target_os = "windows")]
  let child = {
    use std::os::windows::process::CommandExt;
    Command::new("node")
      .arg(&bundle_path)
      .env("NODE_ENV", "production")
      .creation_flags(0x08000000)
      .stdout(Stdio::null())
      .stderr(Stdio::null())
      .spawn()
      .map_err(|e| format!("Konnte Express-Sidecar (node) nicht starten: {e}"))?
  };

  #[cfg(not(target_os = "windows"))]
  let child = Command::new("node")
    .arg(&bundle_path)
    .env("NODE_ENV", "production")
    .stdout(Stdio::null())
    .stderr(Stdio::null())
    .spawn()
    .map_err(|e| format!("Konnte Express-Sidecar (node) nicht starten: {e}"))?;

  let pid = child.id();
  let script_str = bundle_path.to_string_lossy().to_string();

  let state = app.state::<SidecarState>();
  if let Ok(mut guard) = state.0.lock() {
    *guard = Some(SidecarProcess {
      child,
      port: 3000,
      script_path: script_str.clone(),
    });
  }

  Ok(SidecarStatus {
    running: true,
    pid: Some(pid),
    port: 3000,
    script_path: Some(script_str),
  })
}

#[tauri::command]
pub fn stop_express_sidecar(app: AppHandle) -> Result<SidecarStatus, String> {
  stop_sidecar_internal(&app);
  Ok(SidecarStatus {
    running: false,
    pid: None,
    port: 3000,
    script_path: None,
  })
}
