use std::process::Command;

#[cfg(target_os = "windows")]
const RUN_REG_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(target_os = "windows")]
const APP_REG_NAME: &str = "DB Studio Pro";

#[tauri::command]
pub fn get_windows_autostart() -> Result<bool, String> {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let out = Command::new("reg")
      .args(["query", RUN_REG_KEY, "/v", APP_REG_NAME])
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("Registry-Abfrage fehlgeschlagen: {e}"))?;
    Ok(out.status.success())
  }

  #[cfg(not(target_os = "windows"))]
  {
    Ok(false)
  }
}

#[tauri::command]
pub fn set_windows_autostart(enabled: bool) -> Result<bool, String> {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    if enabled {
      let exe = std::env::current_exe()
        .map_err(|e| format!("Programmpfad konnte nicht ermittelt werden: {e}"))?;
      let quoted = format!("\"{}\"", exe.to_string_lossy());
      let out = Command::new("reg")
        .args(["add", RUN_REG_KEY, "/v", APP_REG_NAME, "/t", "REG_SZ", "/d", &quoted, "/f"])
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| format!("Autostart konnte nicht aktiviert werden: {e}"))?;
      if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
      }
      Ok(true)
    } else {
      let _ = Command::new("reg")
        .args(["delete", RUN_REG_KEY, "/v", APP_REG_NAME, "/f"])
        .creation_flags(0x08000000)
        .output();
      Ok(false)
    }
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = enabled;
    Err("Windows-Autostart ist nur unter Windows verfügbar.".to_string())
  }
}
