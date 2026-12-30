use std::path::Path;
#[cfg(target_os = "windows")]
use std::process::Command;

#[cfg(target_os = "windows")]
pub(super) struct ActiveOledbState {
  pub pids: std::collections::HashMap<String, u32>,
  pub cancelled: std::collections::HashSet<String>,
}

#[cfg(target_os = "windows")]
pub(super) static ACTIVE_OLEDB: std::sync::LazyLock<std::sync::Mutex<ActiveOledbState>> =
  std::sync::LazyLock::new(|| {
    std::sync::Mutex::new(ActiveOledbState {
      pids: std::collections::HashMap::new(),
      cancelled: std::collections::HashSet::new(),
    })
  });

#[cfg(target_os = "windows")]
fn kill_process_tree(pid: u32) {
  use std::os::windows::process::CommandExt;
  let _ = Command::new("taskkill")
    .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
    .args(["/PID", &pid.to_string(), "/T", "/F"])
    .output();
}

#[cfg(target_os = "windows")]
pub fn cancel_native_oledb_request(request_id: Option<&str>) -> bool {
  let pids_to_kill: Vec<u32> = {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(req_id) = request_id {
      state.cancelled.insert(req_id.to_owned());
      state.pids.remove(req_id).into_iter().collect()
    } else {
      for key in state.pids.keys().cloned().collect::<Vec<_>>() {
        state.cancelled.insert(key);
      }
      state.pids.drain().map(|(_, pid)| pid).collect()
    }
  };
  let killed = !pids_to_kill.is_empty();
  for pid in pids_to_kill {
    kill_process_tree(pid);
  }
  killed || request_id.is_some()
}

#[cfg(target_os = "windows")]
pub(super) fn run_cancelable_powershell(
  script: &str,
  envs: &[(&str, &str)],
  request_id: Option<&str>,
) -> Result<Vec<u8>, String> {
  use std::io::Read;
  use std::os::windows::process::CommandExt;
  use std::process::Stdio;

  let req_key = request_id.map(str::to_owned);
  if let Some(ref key) = req_key {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    if state.cancelled.remove(key) {
      return Err("Access-Import wurde abgebrochen.".to_string());
    }
  }

  let mut cmd = Command::new("powershell");
  cmd
    .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .args(["-NoProfile", "-NonInteractive", "-Command", script]);
  for (k, v) in envs {
    cmd.env(k, v);
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("PowerShell-OLEDB-Aufruf fehlgeschlagen: {e}"))?;
  let pid = child.id();

  if let Some(ref key) = req_key {
    let already_cancelled = {
      let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
      if state.cancelled.contains(key) {
        true
      } else {
        state.pids.insert(key.clone(), pid);
        false
      }
    };
    if already_cancelled {
      kill_process_tree(pid);
    }
  }

  let mut stdout_pipe = child.stdout.take();
  let mut stderr_pipe = child.stderr.take();

  let out_handle = std::thread::spawn(move || {
    let mut buf = Vec::new();
    if let Some(ref mut pipe) = stdout_pipe {
      let _ = pipe.read_to_end(&mut buf);
    }
    buf
  });
  let err_handle = std::thread::spawn(move || {
    let mut buf = Vec::new();
    if let Some(ref mut pipe) = stderr_pipe {
      let _ = pipe.read_to_end(&mut buf);
    }
    buf
  });

  let status = child
    .wait()
    .map_err(|e| format!("PowerShell-OLEDB-Warten fehlgeschlagen: {e}"))?;
  let stdout = out_handle.join().unwrap_or_default();
  let stderr = err_handle.join().unwrap_or_default();

  let was_cancelled = if let Some(ref key) = req_key {
    let mut state = ACTIVE_OLEDB.lock().unwrap_or_else(|e| e.into_inner());
    state.pids.remove(key);
    state.cancelled.remove(key)
  } else {
    false
  };

  if was_cancelled {
    return Err("Access-Import wurde abgebrochen.".to_string());
  }

  if !status.success() {
    let err = String::from_utf8_lossy(&stderr).trim().to_string();
    return Err(if err.is_empty() {
      "Unbekannter OLEDB-Fehler".to_string()
    } else {
      err
    });
  }

  Ok(stdout)
}

#[tauri::command(async)]
pub fn access_inspect_native_oledb(
  file_path: String,
  password: Option<String>,
  request_id: Option<String>,
) -> Result<tauri::ipc::Response, String> {
  read_access(&file_path, password, request_id.as_deref()).map(tauri::ipc::Response::new)
}

#[tauri::command]
pub fn access_cancel_native_oledb(request_id: Option<String>) -> Result<bool, String> {
  #[cfg(target_os = "windows")]
  {
    Ok(cancel_native_oledb_request(request_id.as_deref()))
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = request_id;
    Ok(false)
  }
}

pub(super) fn read_access(
  file_path: &str,
  password: Option<String>,
  request_id: Option<&str>,
) -> Result<Vec<u8>, String> {
  if !Path::new(&file_path).exists() {
    return Err(format!("Access-Datei nicht gefunden: {file_path}"));
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = (password, request_id);
    return Err("Nativer ACE/OLEDB-Treiber ist nur unter Windows verfügbar. Bitte Browser-WASM-Engine nutzen.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    std::fs::File::open(file_path).map_err(|err| match err.raw_os_error() {
      Some(32 | 33) => "Access-Datei ist exklusiv gesperrt. Bitte in Access schließen und erneut versuchen.".to_owned(),
      _ => format!("Kein Lesezugriff auf die Access-Datei: {err}"),
    })?;
    let pwd = password.unwrap_or_default();
    // Send UTF-8 bytes directly. The WebView decodes JSON once, without a Rust object tree.
    run_cancelable_powershell(
      include_str!("access_inspect.ps1"),
      &[
        ("DBSTUDIO_ACCESS_FILE", file_path),
        ("DBSTUDIO_ACCESS_PASSWORD", &pwd),
      ],
      request_id,
    )
  }
}
