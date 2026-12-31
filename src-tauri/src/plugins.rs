use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

fn resolve_plugins_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("AppData-Verzeichnis nicht gefunden: {e}"))?;
  let dir = base.join("plugins");
  crate::ipc_guard::check_local_path(&dir)?;
  if !dir.exists() {
    fs::create_dir_all(&dir)
      .map_err(|e| format!("Plugins-Ordner konnte nicht erstellt werden: {e}"))?;
  }
  Ok(dir)
}

// Trust is part of the application build. Neither the plugin nor IPC can
// provision a publisher, grant a capability or choose an arbitrary program.
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct TrustGrant {
  id: String,
  public_key: String,
  permissions: Vec<String>,
  #[serde(default)]
  commands: Vec<AllowedCommand>,
}

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct AllowedCommand {
  program: String,
  args: Vec<String>,
}

fn trust_policy() -> Result<Vec<TrustGrant>, String> {
  serde_json::from_str(include_str!("plugin-trust.json"))
    .map_err(|e| format!("Ungültige Plugin-Vertrauensliste: {e}"))
}

fn valid_id(id: &str) -> bool {
  !id.is_empty() && id.len() <= 128 && !id.starts_with('.') && !id.ends_with('.')
    && !id.contains("..")
    && id.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.'))
}

fn manifest_file(dir: &Path, id: &str) -> Result<PathBuf, String> {
  if !valid_id(id) { return Err("Ungültige Plugin-ID.".into()); }
  let path = dir.join(format!("{id}.dbplugin.json"));
  crate::ipc_guard::check_local_path(&path)?;
  Ok(path)
}

fn grant_for<'a>(plugin: &Value, policy: &'a [TrustGrant]) -> Result<&'a TrustGrant, String> {
  let id = plugin["id"].as_str().ok_or("Plugin-ID fehlt.")?;
  let key = decode_hex_32(plugin["publicKey"].as_str().ok_or("Ed25519-Schlüssel fehlt.")?)?;
  let grant = policy.iter().find(|g| g.id == id && decode_hex_32(&g.public_key) == Ok(key))
    .ok_or("Kein Vertrauensanker für Plugin-ID und Herausgeberschlüssel.")?;
  if let Some(requested) = plugin.get("permissions") {
    for (name, value) in requested.as_object().ok_or("Ungültiges Berechtigungsformat.")? {
      if value.as_bool().ok_or("Plugin-Rechte müssen boolesch sein.")?
        && !grant.permissions.contains(name) {
        return Err(format!("Plugin-Recht nicht freigegeben: {name}"));
      }
    }
  }
  Ok(grant)
}

#[tauri::command]
pub fn get_plugins_dir(app: tauri::AppHandle) -> Result<String, String> {
  let dir = resolve_plugins_dir(&app)?;
  Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_installed_plugins(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
  let dir = resolve_plugins_dir(&app)?;
  let policy = trust_policy()?;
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
    if !name.ends_with(".dbplugin.json") || crate::ipc_guard::check_local_path(&path).is_err() {
      continue;
    }
    if let Ok(content) = fs::read_to_string(&path) {
      if let Ok(parsed) = serde_json::from_str::<Value>(&content) {
        let id = parsed["id"].as_str().unwrap_or_default();
        if name == format!("{id}.dbplugin.json") && verify_with_policy(&parsed, &policy).valid {
          result.push(parsed);
        }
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
  let target = manifest_file(&dir, id)?;
  let verification = verify_with_policy(&plugin, &trust_policy()?);
  if !verification.valid {
    return Err(format!("Plugin abgelehnt: {}", verification.warnings.join(" · ")));
  }
  let mut tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
  let serialized = serde_json::to_string_pretty(&plugin)
    .map_err(|e| format!("Plugin konnte nicht serialisiert werden: {e}"))?;
  {
    use std::io::Write;
    tmp.write_all(serialized.as_bytes()).map_err(|e| e.to_string())?;
    tmp.as_file().sync_all().map_err(|e| e.to_string())?;
  }
  tmp.persist(&target).map_err(|e| format!("Plugin-Datei konnte nicht finalisiert werden: {e}"))?;
  Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn delete_installed_plugin(app: tauri::AppHandle, plugin_id: String) -> Result<(), String> {
  let dir = resolve_plugins_dir(&app)?;
  let target = manifest_file(&dir, &plugin_id)?;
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
  pub trusted: bool,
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
  if !clean.is_ascii() || clean.len() != 64 {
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
  if !clean.is_ascii() || clean.len() != 128 {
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
  Ok(verify_with_policy(&plugin, &trust_policy()?))
}

fn verify_with_policy(plugin: &Value, policy: &[TrustGrant]) -> PluginVerificationResult {
  use ed25519_dalek::{Signature, VerifyingKey};

  let mut warnings = Vec::new();
  let id = plugin.get("id").and_then(|v| v.as_str()).unwrap_or("");
  let name = plugin.get("name").and_then(|v| v.as_str()).unwrap_or("");
  if !valid_id(id) || name.trim().is_empty() {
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
        Ok(vk.verify_strict(&canonical_bytes, &sig).is_ok())
      })()
      .unwrap_or(false);
      if !ok {
        warnings.push("Kryptografische Ed25519-Signatur ist ungültig!".to_string());
      }
      Some(ok)
    }
    _ => None,
  };

  if ed25519_verified.is_none() {
    warnings.push("Eine vollständige Ed25519-Signatur ist erforderlich.".into());
  }
  let grant = grant_for(plugin, policy);
  if let Err(message) = &grant { warnings.push(message.clone()); }
  let trusted = ed25519_verified == Some(true) && grant.is_ok();
  if let Some(perms) = plugin.get("permissions") {
    if perms.get("allowCliExecution").and_then(|v| v.as_bool()) == Some(true) {
      warnings.push("Dieses Plugin fordert CLI-/Prozess-Ausführung an.".to_string());
    }
    if perms.get("allowNetwork").and_then(|v| v.as_bool()) == Some(true) {
      warnings.push("Dieses Plugin fordert Netzwerk-/URL-Zugriff an.".to_string());
    }
  }

  PluginVerificationResult {
    trusted,
    valid: valid_id(id)
      && !name.trim().is_empty()
      && signature_match != Some(false)
      && trusted,
    digest,
    sha256,
    signature_match,
    ed25519_verified,
    warnings,
  }
}

fn authorize_command<'a>(
  plugin: &Value, id: &str, program: &str, args: &[String], policy: &'a [TrustGrant],
) -> Result<&'a AllowedCommand, String> {
  if plugin["id"].as_str() != Some(id) || !verify_with_policy(plugin, policy).valid {
    return Err("Plugin-Identität, Signatur oder Berechtigung ungültig.".into());
  }
  if plugin["enabled"].as_bool() != Some(true) {
    return Err("Plugin ist deaktiviert.".into());
  }
  if plugin["permissions"]["allowCliExecution"].as_bool() != Some(true) {
    return Err("CLI-Ausführung ist nicht freigegeben.".into());
  }
  let command = grant_for(plugin, policy)?.commands.iter()
    .find(|c| c.program == program && c.args == args)
    .ok_or("Programm oder Argumente sind nicht freigegeben.")?;
  crate::ipc_guard::check_local_path(Path::new(&command.program))?;
  Ok(command)
}

#[tauri::command]
pub fn execute_plugin_cli_command(
  app: tauri::AppHandle,
  plugin_id: String,
  command: String,
  args: Vec<String>,
) -> Result<String, String> {
  let dir = resolve_plugins_dir(&app)?;
  let target = manifest_file(&dir, &plugin_id)?;
  if !target.is_file() {
    return Err("Plugin ist nicht im %APPDATA%-Verzeichnis registriert.".to_string());
  }
  let raw = fs::read_to_string(&target)
    .map_err(|e| format!("Plugin-Manifest konnte nicht gelesen werden: {e}"))?;
  let parsed: Value = serde_json::from_str(&raw)
    .map_err(|e| format!("Plugin-Manifest ungültig: {e}"))?;

  let policy = trust_policy()?;
  let allowed = authorize_command(&parsed, &plugin_id, &command, &args, &policy)?;
  let mut cmd = std::process::Command::new(&allowed.program);
  cmd.args(&allowed.args);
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
  fn ids_and_hex_fail_closed() {
    for id in ["", "../evil", "a/b", "a:b", "a..b", "foo "] { assert!(!valid_id(id)); }
    assert!(valid_id("org.example_plugin-1"));
    assert!(decode_hex_32(&format!("aé{}", "0".repeat(61))).is_err());
    assert!(decode_hex_64(&format!("aé{}", "0".repeat(125))).is_err());
    trust_policy().unwrap();
  }

  #[test]
  fn signature_requires_pinned_identity_and_permissions() {
    let keys = generate_plugin_signing_keypair();
    let policy = vec![TrustGrant {
      id: "demo".into(), public_key: keys.public_key_hex.clone(),
      permissions: vec!["allowProjectRead".into()], commands: vec![],
    }];
    let manifest = json!({"id":"demo","name":"Demo","permissions":{"allowProjectRead":true}});
    let sign = |value| sign_plugin_manifest(value, keys.secret_key_hex.clone()).unwrap();
    assert!(!verify_with_policy(&manifest, &policy).valid);
    let mut signed = sign(manifest.clone());
    let verified = verify_with_policy(&signed, &policy);
    assert!(verified.valid && verified.trusted);
    assert_eq!(verified.signature_match, Some(true));
    let untrusted = verify_with_policy(&signed, &[]);
    assert_eq!(untrusted.ed25519_verified, Some(true));
    assert!(!untrusted.valid);
    let other = generate_plugin_signing_keypair();
    assert!(!verify_with_policy(&sign_plugin_manifest(manifest, other.secret_key_hex).unwrap(), &policy).valid);
    signed["version"] = json!("9.9.9");
    assert_eq!(verify_with_policy(&signed, &policy).ed25519_verified, Some(false));
    signed["permissions"]["allowNetwork"] = json!(true);
    assert!(!verify_with_policy(&sign(signed), &policy).valid);
  }

  #[test]
  fn command_requires_signed_enabled_plugin_and_exact_native_grant() {
    let keys = generate_plugin_signing_keypair();
    let dir = tempfile::tempdir().unwrap();
    let program = dir.path().join("tool.exe").to_string_lossy().to_string();
    let args = vec!["--version".to_string()];
    let policy = vec![TrustGrant {
      id: "demo".into(), public_key: keys.public_key_hex.clone(),
      permissions: vec!["allowCliExecution".into()],
      commands: vec![AllowedCommand { program: program.clone(), args: args.clone() }],
    }];
    let signed = |enabled, cli| sign_plugin_manifest(json!({
      "id":"demo","name":"Demo","enabled":enabled, "permissions":{"allowCliExecution":cli}
    }), keys.secret_key_hex.clone()).unwrap();
    let plugin = signed(true, true);
    assert!(authorize_command(&plugin, "demo", &program, &args, &policy).is_ok());
    assert!(authorize_command(&plugin, "demo", &program, &[], &policy).is_err());
    assert!(authorize_command(&plugin, "other", &program, &args, &policy).is_err());
    assert!(authorize_command(&plugin, "demo", "other.exe", &args, &policy).is_err());
    assert!(authorize_command(&signed(false, true), "demo", &program, &args, &policy).is_err());
    assert!(authorize_command(&signed(true, false), "demo", &program, &args, &policy).is_err());
    assert!(authorize_command(&plugin, "demo", &program, &args, &[]).is_err());
  }
}
