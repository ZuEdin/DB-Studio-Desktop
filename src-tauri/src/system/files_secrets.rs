use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

const DPAPI_PREFIX: &str = "dpapi:v1:";

fn b64_encode(bytes: &[u8]) -> String {
  const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
  for chunk in bytes.chunks(3) {
    let b0 = chunk[0] as u32;
    let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
    let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
    let n = (b0 << 16) | (b1 << 8) | b2;
    out.push(TABLE[((n >> 18) & 63) as usize] as char);
    out.push(TABLE[((n >> 12) & 63) as usize] as char);
    out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
    out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
  }
  out
}

pub fn protect_secret_dpapi(plain: &str) -> Result<String, String> {
  if plain.is_empty() || plain.starts_with(DPAPI_PREFIX) {
    return Ok(plain.to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let b64_in = b64_encode(plain.as_bytes());
    let script = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$raw = [Convert]::FromBase64String($env:DBSP_DPAPI_IN)
$enc = [System.Security.Cryptography.ProtectedData]::Protect($raw, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
Write-Output ([Convert]::ToBase64String($enc))
"#;
    let out = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", script])
      .env("DBSP_DPAPI_IN", b64_in)
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("DPAPI-Verschlüsselung fehlgeschlagen: {e}"))?;
    if !out.status.success() {
      let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
      return Err(format!("DPAPI Protect Fehler: {err}"));
    }
    let enc_b64 = String::from_utf8_lossy(&out.stdout).trim().to_string();
    Ok(format!("{DPAPI_PREFIX}{enc_b64}"))
  }

  #[cfg(not(target_os = "windows"))]
  {
    Ok(plain.to_string())
  }
}

pub fn unprotect_secret_dpapi(stored: &str) -> Result<String, String> {
  if stored.is_empty() || !stored.starts_with(DPAPI_PREFIX) {
    return Ok(stored.to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let cipher_b64 = &stored[DPAPI_PREFIX.len()..];
    let script = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$enc = [Convert]::FromBase64String($env:DBSP_DPAPI_IN)
$raw = [System.Security.Cryptography.ProtectedData]::Unprotect($enc, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
Write-Output ([System.Text.Encoding]::UTF8.GetString($raw))
"#;
    let out = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", script])
      .env("DBSP_DPAPI_IN", cipher_b64)
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("DPAPI-Entschlüsselung fehlgeschlagen: {e}"))?;
    if !out.status.success() {
      let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
      return Err(format!("DPAPI Unprotect Fehler: {err}"));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim_end_matches(&['\r', '\n'][..]).to_string())
  }

  #[cfg(not(target_os = "windows"))]
  {
    Ok(stored.to_string())
  }
}

#[tauri::command]
pub fn save_native_file_bytes(
  file_path: String,
  bytes: Vec<u8>,
  open_after_save: Option<bool>,
) -> Result<String, String> {
  let path = Path::new(&file_path);
  if let Some(parent) = path.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent)
        .map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
    }
  }
  fs::write(path, bytes)
    .map_err(|e| format!("Datei konnte nicht gespeichert werden ({file_path}): {e}"))?;

  if open_after_save.unwrap_or(false) {
    let _ = open::that(path);
  }

  Ok(file_path)
}

fn resolve_secrets_file(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("AppData-Verzeichnis nicht verfügbar: {e}"))?;
  if !base.exists() {
    fs::create_dir_all(&base).map_err(|e| format!("Fehler: {e}"))?;
  }
  Ok(base.join("dbstudio_secrets.json"))
}

#[tauri::command]
pub fn save_secure_secret(app: AppHandle, key: String, value: String) -> Result<(), String> {
  let path = resolve_secrets_file(&app)?;
  let mut map: HashMap<String, String> = if path.exists() {
    fs::read_to_string(&path)
      .ok()
      .and_then(|s| serde_json::from_str(&s).ok())
      .unwrap_or_default()
  } else {
    HashMap::new()
  };
  let encrypted = protect_secret_dpapi(&value)?;
  map.insert(key, encrypted);
  let content = serde_json::to_string_pretty(&map).map_err(|e| format!("Fehler: {e}"))?;
  let tmp = path.with_extension("json.tmp");
  fs::write(&tmp, content).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
  fs::rename(&tmp, &path).map_err(|e| format!("Fehler beim Finalisieren: {e}"))?;
  Ok(())
}

#[tauri::command]
pub fn delete_secure_secret(app: AppHandle, key: String) -> Result<(), String> {
  let path = resolve_secrets_file(&app)?;
  if !path.exists() {
    return Ok(());
  }
  let mut map: HashMap<String, String> = fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();
  if map.remove(&key).is_some() {
    let content = serde_json::to_string_pretty(&map).map_err(|e| format!("Fehler: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Fehler beim Finalisieren: {e}"))?;
  }
  Ok(())
}

#[tauri::command]
pub fn load_secure_secret(app: AppHandle, key: String) -> Result<Option<String>, String> {
  let path = resolve_secrets_file(&app)?;
  if !path.exists() {
    return Ok(None);
  }
  let map: HashMap<String, String> = fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();
  match map.get(&key) {
    Some(val) => Ok(Some(unprotect_secret_dpapi(val)?)),
    None => Ok(None),
  }
}
