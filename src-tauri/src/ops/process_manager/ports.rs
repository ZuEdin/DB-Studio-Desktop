use serde::Serialize;
use std::net::TcpListener;
use std::process::Command;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KillPortResult {
  pub success: bool,
  pub killed_count: usize,
  pub pids: Vec<u32>,
  pub message: String,
}

pub(super) fn kill_pid_tree(pid: u32) {
  #[cfg(target_os = "windows")]
  {
    let _ = Command::new("taskkill")
      .args(["/PID", &pid.to_string(), "/T", "/F"])
      .output();
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = Command::new("kill")
      .args(["-9", &pid.to_string()])
      .output();
  }
}

pub(super) fn kill_port_listeners(port: u16) {
  if port == 0 {
    return;
  }
  #[cfg(target_os = "windows")]
  {
    let ps = format!(
      "Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"
    );
    if let Ok(out) = Command::new("powershell")
      .args(["-NoProfile", "-Command", &ps])
      .output()
    {
      let text = String::from_utf8_lossy(&out.stdout);
      let self_pid = std::process::id();
      for line in text.lines() {
        if let Ok(pid) = line.trim().parse::<u32>() {
          if pid > 4 && pid != self_pid {
            kill_pid_tree(pid);
          }
        }
      }
    }
  }
}

#[tauri::command]
pub fn check_port_in_use(port: u16) -> bool {
  TcpListener::bind(("127.0.0.1", port)).is_err()
}

#[tauri::command]
pub fn kill_port_process(port: u16) -> Result<KillPortResult, String> {
  if port == 0 {
    return Err("Ungültiger Port.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let out = Command::new("netstat")
      .args(["-ano", "-p", "tcp"])
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("netstat fehlgeschlagen: {e}"))?;

    let stdout = String::from_utf8_lossy(&out.stdout);
    let target_suffix = format!(":{port}");
    let self_pid = std::process::id();
    let mut pids: Vec<u32> = Vec::new();

    for line in stdout.lines() {
      let parts: Vec<&str> = line.split_whitespace().collect();
      if parts.len() >= 5 && parts[1].ends_with(&target_suffix) && parts[3].eq_ignore_ascii_case("LISTENING") {
        if let Ok(pid) = parts[4].parse::<u32>() {
          if pid > 0 && pid != self_pid && !pids.contains(&pid) {
            pids.push(pid);
          }
        }
      }
    }

    for &pid in &pids {
      kill_pid_tree(pid);
    }

    let msg = if pids.is_empty() {
      format!("Kein aktiver Prozess auf Port {port} gefunden.")
    } else {
      format!("{} Prozess(e) auf Port {port} beendet (PID: {:?}).", pids.len(), pids)
    };

    Ok(KillPortResult {
      success: true,
      killed_count: pids.len(),
      pids,
      message: msg,
    })
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = port;
    Err("Port-Killer ist aktuell nur unter Windows implementiert.".to_string())
  }
}
