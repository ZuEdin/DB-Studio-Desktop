#[cfg(target_os = "linux")]
use keyring_core as keyring;
use serde::Serialize;
use std::path::Path;

const DPAPI_PREFIX: &str = "dpapi:v1:";
const KEYRING_PREFIX: &str = "keyring:v1:";
const KEYRING_SERVICE: &str = "DB Studio Pro";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecretStorageStatus {
  pub backend: String,
  pub label: String,
  pub os_vault_available: bool,
}

pub fn mask_secret_preview(plain: &str) -> String {
  let trimmed = plain.trim();
  if trimmed.len() <= 8 {
    return "••••••••".to_string();
  }
  let prefix: String = trimmed.chars().take(4).collect();
  let suffix: String = trimmed
    .chars()
    .rev()
    .take(4)
    .collect::<String>()
    .chars()
    .rev()
    .collect();
  format!("{prefix}••••{suffix}")
}

#[cfg(target_os = "windows")]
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

fn keyring_set(entry_key: &str, plain: &str) -> Result<(), String> {
  let entry = keyring::Entry::new(KEYRING_SERVICE, entry_key)
    .map_err(|e| format!("OS-Tresor-Eintrag fehlgeschlagen: {e}"))?;
  entry
    .set_password(plain)
    .map_err(|e| format!("Konnte Geheimnis nicht im OS-Tresor speichern: {e}"))
}

fn keyring_get(entry_key: &str) -> Result<String, String> {
  let entry = keyring::Entry::new(KEYRING_SERVICE, entry_key)
    .map_err(|e| format!("OS-Tresor-Eintrag fehlgeschlagen: {e}"))?;
  entry
    .get_password()
    .map_err(|e| format!("Konnte Geheimnis nicht aus OS-Tresor lesen: {e}"))
}

pub(super) fn keyring_delete(entry_key: &str) {
  if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, entry_key) {
    let _ = entry.delete_credential();
  }
}

pub fn protect_secret_dpapi(plain: &str) -> Result<String, String> {
  if plain.is_empty() || plain.starts_with(DPAPI_PREFIX) || plain.starts_with(KEYRING_PREFIX) {
    return Ok(plain.to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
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
      .creation_flags(0x0800_0000)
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
  if stored.is_empty() {
    return Ok(String::new());
  }

  if let Some(entry_key) = stored.strip_prefix(KEYRING_PREFIX) {
    return keyring_get(entry_key);
  }

  if !stored.starts_with(DPAPI_PREFIX) {
    return Ok(stored.to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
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
      .creation_flags(0x0800_0000)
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

/// Speichert ein Geheimnis bevorzugt direkt im Betriebssystem-Tresor (Windows Credential Manager,
/// macOS Keychain, Linux Secret Service). Gibt den gespeicherten Referenz-String sowie das verwendete
/// Backend zurück. Fällt auf Windows bei Bedarf sauber auf DPAPI zurück.
pub fn store_secret_in_vault(entry_key: &str, plain: &str) -> Result<(String, String), String> {
  if plain.is_empty() {
    return Ok((String::new(), "empty".to_string()));
  }
  if keyring_set(entry_key, plain).is_ok() {
    let backend = if cfg!(target_os = "windows") {
      "windows-credential-manager"
    } else if cfg!(target_os = "macos") {
      "macos-keychain"
    } else {
      "linux-secret-service"
    };
    return Ok((format!("{KEYRING_PREFIX}{entry_key}"), backend.to_string()));
  }

  #[cfg(target_os = "windows")]
  {
    let dpapi = protect_secret_dpapi(plain)?;
    Ok((dpapi, "windows-dpapi".to_string()))
  }

  #[cfg(not(target_os = "windows"))]
  {
    Err("Kein OS-Schlüsselbund (Keychain/Secret Service) verfügbar. Geheimnis wurde nicht unverschlüsselt gespeichert.".to_string())
  }
}

pub fn remove_secret_from_vault(stored_ref: &str, fallback_entry_key: Option<&str>) {
  if let Some(entry_key) = stored_ref.strip_prefix(KEYRING_PREFIX) {
    keyring_delete(entry_key);
  } else if let Some(key) = fallback_entry_key {
    keyring_delete(key);
  }
}

#[tauri::command]
pub fn get_secret_storage_status() -> SecretStorageStatus {
  let probe_ok = keyring::Entry::new(KEYRING_SERVICE, "__probe__").is_ok();
  if cfg!(target_os = "windows") {
    SecretStorageStatus {
      backend: if probe_ok { "windows-credential-manager".to_string() } else { "windows-dpapi".to_string() },
      label: if probe_ok {
        "Windows Anmeldeinformationsverwaltung (OS-Tresor + DPAPI-Fallback)".to_string()
      } else {
        "Windows DPAPI (Benutzerkonto-Verschlüsselung)".to_string()
      },
      os_vault_available: true,
    }
  } else if cfg!(target_os = "macos") {
    SecretStorageStatus {
      backend: "macos-keychain".to_string(),
      label: "macOS Schlüsselbund (Keychain)".to_string(),
      os_vault_available: probe_ok,
    }
  } else {
    SecretStorageStatus {
      backend: "linux-secret-service".to_string(),
      label: "Linux Secret Service / Keyring".to_string(),
      os_vault_available: probe_ok,
    }
  }
}

#[tauri::command]
pub fn save_native_file_bytes(
  file_path: String,
  bytes: Vec<u8>,
  open_after_save: Option<bool>,
) -> Result<String, String> {
  let path = Path::new(&file_path);
  use std::io::Write;
  let parent = path.parent().ok_or("Zielordner fehlt.")?;
  let mut tmp = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
  tmp.write_all(&bytes).map_err(|e| e.to_string())?;
  tmp.persist(path).map_err(|e| format!("Datei konnte nicht gespeichert werden: {e}"))?;

  if open_after_save.unwrap_or(false) && path.extension().and_then(|s| s.to_str())
    .is_some_and(|s| matches!(s.to_ascii_lowercase().as_str(), "pdf" | "png" | "jpg" | "jpeg" | "xlsx" | "docx" | "txt")) {
    let _ = open::that(path);
  }

  Ok(file_path)
}
