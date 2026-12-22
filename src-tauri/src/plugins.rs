use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

fn resolve_plugins_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("AppData-Verzeichnis nicht gefunden: {e}"))?;
  let dir = base.join("plugins");
  if !dir.exists() {
    fs::create_dir_all(&dir)
      .map_err(|e| format!("Plugins-Ordner konnte nicht erstellt werden: {e}"))?;
  }
  Ok(dir)
}

fn sanitize_plugin_id(raw: &str) -> String {
  let cleaned: String = raw
    .chars()
    .map(|c| {
      if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
        c
      } else {
        '-'
      }
    })
    .collect();
  if cleaned.is_empty() {
    "plugin".to_string()
  } else {
    cleaned
  }
}

#[tauri::command]
pub fn get_plugins_dir(app: tauri::AppHandle) -> Result<String, String> {
  let dir = resolve_plugins_dir(&app)?;
  Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_installed_plugins(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
  let dir = resolve_plugins_dir(&app)?;
  let mut result = Vec::new();
  let entries = fs::read_dir(&dir)
    .map_err(|e| format!("Plugins-Ordner konnte nicht gelesen werden: {e}"))?;

  for entry in entries.flatten() {
    let path = entry.path();
    if !path.is_file() {
      continue;
    }
    let name = path
      .file_name()
      .and_then(|n| n.to_str())
      .unwrap_or_default();
    if !name.ends_with(".json") {
      continue;
    }
    if let Ok(content) = fs::read_to_string(&path) {
      if let Ok(parsed) = serde_json::from_str::<Value>(&content) {
        result.push(parsed);
      }
    }
  }
  Ok(result)
}

#[tauri::command]
pub fn save_installed_plugin(app: tauri::AppHandle, plugin: Value) -> Result<String, String> {
  let dir = resolve_plugins_dir(&app)?;
  let id = plugin
    .get("id")
    .and_then(|v| v.as_str())
    .ok_or_else(|| "Plugin-ID fehlt.".to_string())?;
  let safe_id = sanitize_plugin_id(id);
  let target = dir.join(format!("{safe_id}.dbplugin.json"));
  let tmp = dir.join(format!("{safe_id}.dbplugin.json.tmp"));

  let serialized = serde_json::to_string_pretty(&plugin)
    .map_err(|e| format!("Plugin konnte nicht serialisiert werden: {e}"))?;
  {
    use std::io::Write;
    let mut file = fs::File::create(&tmp)
      .map_err(|e| format!("Plugin konnte nicht geschrieben werden: {e}"))?;
    file
      .write_all(serialized.as_bytes())
      .map_err(|e| format!("Plugin konnte nicht geschrieben werden: {e}"))?;
    file
      .sync_all()
      .map_err(|e| format!("Plugin konnte nicht synchronisiert werden: {e}"))?;
  }
  fs::rename(&tmp, &target)
    .map_err(|e| format!("Plugin-Datei konnte nicht finalisiert werden: {e}"))?;

  Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn delete_installed_plugin(app: tauri::AppHandle, plugin_id: String) -> Result<(), String> {
  let dir = resolve_plugins_dir(&app)?;
  let safe_id = sanitize_plugin_id(&plugin_id);
  let target = dir.join(format!("{safe_id}.dbplugin.json"));
  if target.exists() {
    fs::remove_file(&target)
      .map_err(|e| format!("Plugin-Datei konnte nicht gelöscht werden: {e}"))?;
  }
  Ok(())
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginVerificationResult {
  pub valid: bool,
  pub digest: String,
  pub sha256: String,
  pub signature_match: Option<bool>,
  pub ed25519_verified: Option<bool>,
  pub warnings: Vec<String>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginKeypairResult {
  pub public_key_hex: String,
  pub secret_key_hex: String,
}

fn fnv1a_128_hex(input: &[u8]) -> String {
  let mut hash: u128 = 0x6c62272e07bb0142_62b821756295c58d;
  let prime: u128 = 0x0000000001000000_000000000000013b;
  for &b in input {
    hash ^= b as u128;
    hash = hash.wrapping_mul(prime);
  }
  format!("{hash:032x}")
}

fn sha256_hex(input: &[u8]) -> String {
  use sha2::{Digest, Sha256};
  let mut hasher = Sha256::new();
  hasher.update(input);
  let bytes = hasher.finalize();
  bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn decode_hex_32(hex_str: &str) -> Result<[u8; 32], String> {
  let clean = hex_str.trim();
  if clean.len() != 64 {
    return Err("Erwartet wird ein 64-stelliger Hex-String (32 Bytes).".to_string());
  }
  let mut out = [0u8; 32];
  for i in 0..32 {
    out[i] = u8::from_str_radix(&clean[i * 2..i * 2 + 2], 16)
      .map_err(|_| "Ungültiges Hex-Zeichen.".to_string())?;
  }
  Ok(out)
}

fn decode_hex_64(hex_str: &str) -> Result<[u8; 64], String> {
  let clean = hex_str.trim();
  if clean.len() != 128 {
    return Err("Erwartet wird ein 128-stelliger Hex-Signatur-String (64 Bytes).".to_string());
  }
  let mut out = [0u8; 64];
  for i in 0..64 {
    out[i] = u8::from_str_radix(&clean[i * 2..i * 2 + 2], 16)
      .map_err(|_| "Ungültiges Hex-Zeichen.".to_string())?;
  }
  Ok(out)
}

fn canonical_manifest_bytes(plugin: &Value) -> Vec<u8> {
  let mut canonical = plugin.clone();
  if let Some(obj) = canonical.as_object_mut() {
    obj.remove("signature");
    obj.remove("ed25519Signature");
    obj.remove("publicKey");
    obj.remove("installedAt");
  }
  serde_json::to_string(&canonical).unwrap_or_default().into_bytes()
}

#[tauri::command]
pub fn generate_plugin_signing_keypair() -> PluginKeypairResult {
  use ed25519_dalek::SigningKey;
  let mut csprng = rand::rngs::OsRng;
  let signing_key = SigningKey::generate(&mut csprng);
  let verifying_key = signing_key.verifying_key();
  let secret_hex: String = signing_key.to_bytes().iter().map(|b| format!("{b:02x}")).collect();
  let public_hex: String = verifying_key.to_bytes().iter().map(|b| format!("{b:02x}")).collect();
  PluginKeypairResult {
    public_key_hex: public_hex,
    secret_key_hex: secret_hex,
  }
}

#[tauri::command]
pub fn sign_plugin_manifest(plugin: Value, secret_key_hex: String) -> Result<Value, String> {
  use ed25519_dalek::{Signer, SigningKey};
  let secret_bytes = decode_hex_32(&secret_key_hex)?;
  let signing_key = SigningKey::from_bytes(&secret_bytes);
  let verifying_key = signing_key.verifying_key();
  let msg = canonical_manifest_bytes(&plugin);
  let sig = signing_key.sign(&msg);

  let mut signed = plugin;
  let digest = format!("sha256:{}", sha256_hex(&msg));
  let sig_hex: String = sig.to_bytes().iter().map(|b| format!("{b:02x}")).collect();
  let pub_hex: String = verifying_key.to_bytes().iter().map(|b| format!("{b:02x}")).collect();

  if let Some(obj) = signed.as_object_mut() {
    obj.insert("signature".to_string(), Value::String(digest));
    obj.insert("ed25519Signature".to_string(), Value::String(sig_hex));
    obj.insert("publicKey".to_string(), Value::String(pub_hex));
  }
  Ok(signed)
}

#[tauri::command]
pub fn verify_plugin_manifest(plugin: Value) -> Result<PluginVerificationResult, String> {
  use ed25519_dalek::{Signature, Verifier, VerifyingKey};

  let mut warnings = Vec::new();
  let id = plugin.get("id").and_then(|v| v.as_str()).unwrap_or("");
  let name = plugin.get("name").and_then(|v| v.as_str()).unwrap_or("");
  if id.trim().is_empty() || name.trim().is_empty() {
    warnings.push("Plugin-Manifest enthält keine gültige ID oder keinen Namen.".to_string());
  }

  let canonical_bytes = canonical_manifest_bytes(&plugin);
  let digest = format!("fnv128:{}", fnv1a_128_hex(&canonical_bytes));
  let sha256 = format!("sha256:{}", sha256_hex(&canonical_bytes));

  let signature_match = plugin
    .get("signature")
    .and_then(|v| v.as_str())
    .map(|sig| {
      let s = sig.trim();
      s == sha256 || s == digest
    });

  if signature_match == Some(false) {
    warnings.push("Signatur-Prüfsumme (SHA-256) stimmt nicht mit dem Manifest überein.".to_string());
  }

  let ed25519_verified = match (
    plugin.get("ed25519Signature").and_then(|v| v.as_str()),
    plugin.get("publicKey").and_then(|v| v.as_str()),
  ) {
    (Some(sig_hex), Some(pub_hex)) => {
      let ok = (|| -> Result<bool, String> {
        let pub_bytes = decode_hex_32(pub_hex)?;
        let sig_bytes = decode_hex_64(sig_hex)?;
        let vk = VerifyingKey::from_bytes(&pub_bytes).map_err(|e| format!("{e}"))?;
        let sig = Signature::from_bytes(&sig_bytes);
        Ok(vk.verify(&canonical_bytes, &sig).is_ok())
      })()
      .unwrap_or(false);
      if !ok {
        warnings.push("Kryptografische Ed25519-Signatur ist ungültig!".to_string());
      }
      Some(ok)
    }
    _ => None,
  };

  if let Some(perms) = plugin.get("permissions") {
    if perms.get("allowCliExecution").and_then(|v| v.as_bool()) == Some(true) {
      warnings.push("Dieses Plugin fordert CLI-/Prozess-Ausführung an.".to_string());
    }
    if perms.get("allowNetwork").and_then(|v| v.as_bool()) == Some(true) {
      warnings.push("Dieses Plugin fordert Netzwerk-/URL-Zugriff an.".to_string());
    }
  }

  Ok(PluginVerificationResult {
    valid: !id.trim().is_empty()
      && !name.trim().is_empty()
      && signature_match != Some(false)
      && ed25519_verified != Some(false),
    digest,
    sha256,
    signature_match,
    ed25519_verified,
    warnings,
  })
}

#[tauri::command]
pub fn execute_plugin_cli_command(
  app: tauri::AppHandle,
  plugin_id: String,
  command: String,
  args: Vec<String>,
) -> Result<String, String> {
  let dir = resolve_plugins_dir(&app)?;
  let safe_id = sanitize_plugin_id(&plugin_id);
  let target = dir.join(format!("{safe_id}.dbplugin.json"));
  if !target.is_file() {
    return Err("Plugin ist nicht im %APPDATA%-Verzeichnis registriert.".to_string());
  }
  let raw = fs::read_to_string(&target)
    .map_err(|e| format!("Plugin-Manifest konnte nicht gelesen werden: {e}"))?;
  let parsed: Value = serde_json::from_str(&raw)
    .map_err(|e| format!("Plugin-Manifest ungültig: {e}"))?;

  if parsed.get("enabled").and_then(|v| v.as_bool()) != Some(true) {
    return Err("Plugin ist deaktiviert.".to_string());
  }
  let allowed = parsed
    .get("permissions")
    .and_then(|p| p.get("allowCliExecution"))
    .and_then(|v| v.as_bool())
    .unwrap_or(false);
  if !allowed {
    return Err("Berechtigung 'allowCliExecution' wurde für dieses Plugin nicht erteilt.".to_string());
  }

  let mut cmd = std::process::Command::new(command.trim());
  cmd.args(&args);
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x08000000);
  }
  let out = cmd
    .output()
    .map_err(|e| format!("Plugin-Befehl konnte nicht gestartet werden: {e}"))?;
  let stdout = String::from_utf8_lossy(&out.stdout).to_string();
  let stderr = String::from_utf8_lossy(&out.stderr).to_string();
  if !out.status.success() {
    return Err(if stderr.trim().is_empty() { stdout } else { stderr });
  }
  Ok(stdout)
}


#[cfg(test)]
mod tests {
  use super::*;
  use serde_json::json;

  #[test]
  fn sanitize_plugin_id_removes_traversal() {
    assert_eq!(sanitize_plugin_id("../evil/plugin"), "---evil-plugin");
    assert_eq!(sanitize_plugin_id("my_plugin-1"), "my_plugin-1");
  }

  #[test]
  fn sign_and_verify_plugin_manifest_roundtrip() {
    let keys = generate_plugin_signing_keypair();
    let manifest = json!({
      "id": "demo-plugin",
      "name": "Demo Plugin",
      "version": "1.0.0",
      "permissions": { "allowProjectRead": true }
    });
    let signed = sign_plugin_manifest(manifest, keys.secret_key_hex).expect("sign failed");
    let res = verify_plugin_manifest(signed.clone()).expect("verify failed");
    assert!(res.valid);
    assert_eq!(res.signature_match, Some(true));
    assert_eq!(res.ed25519_verified, Some(true));

    let mut tampered = signed;
    tampered["version"] = json!("9.9.9");
    let tampered_res = verify_plugin_manifest(tampered).expect("verify failed");
    assert!(!tampered_res.valid);
    assert_eq!(tampered_res.ed25519_verified, Some(false));
  }
}
