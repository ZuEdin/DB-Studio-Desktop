use super::vault::{
  keyring_delete, mask_secret_preview, remove_secret_from_vault, store_secret_in_vault,
  unprotect_secret_dpapi,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const API_TOKENS_META_FILE: &str = "api_tokens_meta.json";

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApiTokenMeta {
  key: String,
  label: String,
  provider: String,
  storage_ref: String,
  storage_backend: String,
  preview: String,
  updated_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiTokenEntryPublic {
  pub key: String,
  pub label: String,
  pub provider: String,
  pub storage_backend: String,
  pub preview: String,
  pub updated_at_ms: u64,
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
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

fn resolve_api_tokens_meta_file(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("AppData-Verzeichnis nicht verfügbar: {e}"))?;
  if !base.exists() {
    fs::create_dir_all(&base).map_err(|e| format!("Fehler: {e}"))?;
  }
  Ok(base.join(API_TOKENS_META_FILE))
}

fn load_api_tokens_meta(app: &AppHandle) -> Result<Vec<ApiTokenMeta>, String> {
  let path = resolve_api_tokens_meta_file(app)?;
  if !path.is_file() {
    return Ok(Vec::new());
  }
  let raw = fs::read_to_string(&path).map_err(|e| format!("Fehler beim Lesen der Token-Metadaten: {e}"))?;
  Ok(serde_json::from_str(&raw).unwrap_or_default())
}

fn save_api_tokens_meta(app: &AppHandle, list: &[ApiTokenMeta]) -> Result<(), String> {
  let path = resolve_api_tokens_meta_file(app)?;
  let content = serde_json::to_string_pretty(list).map_err(|e| format!("Fehler: {e}"))?;
  let tmp = path.with_extension("json.tmp");
  fs::write(&tmp, content).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
  fs::rename(&tmp, &path).map_err(|e| format!("Fehler beim Finalisieren: {e}"))?;
  Ok(())
}

#[tauri::command]
pub fn list_api_tokens(app: AppHandle) -> Result<Vec<ApiTokenEntryPublic>, String> {
  let list = load_api_tokens_meta(&app)?;
  Ok(
    list
      .into_iter()
      .map(|m| ApiTokenEntryPublic {
        key: m.key,
        label: m.label,
        provider: m.provider,
        storage_backend: m.storage_backend,
        preview: m.preview,
        updated_at_ms: m.updated_at_ms,
      })
      .collect(),
  )
}

#[tauri::command]
pub fn save_api_token(
  app: AppHandle,
  key: String,
  value: String,
  label: Option<String>,
  provider: Option<String>,
) -> Result<ApiTokenEntryPublic, String> {
  let clean_key = key.trim().to_string();
  let clean_val = value.trim().to_string();
  if clean_key.is_empty() {
    return Err("Bitte einen eindeutigen Token-Schlüssel angeben (z. B. GEMINI_API_KEY).".to_string());
  }
  if clean_val.is_empty() {
    return Err("Bitte einen gültigen API-Token-Wert eingeben.".to_string());
  }

  let vault_key = format!("api_token:{clean_key}");
  let (storage_ref, storage_backend) = store_secret_in_vault(&vault_key, &clean_val)?;
  let preview = mask_secret_preview(&clean_val);
  let display_label = label
    .as_deref()
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .unwrap_or(&clean_key)
    .to_string();
  let prov = provider
    .as_deref()
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .unwrap_or("custom")
    .to_string();
  let updated = now_ms();

  let mut list = load_api_tokens_meta(&app)?;
  list.retain(|item| item.key != clean_key);
  let meta = ApiTokenMeta {
    key: clean_key.clone(),
    label: display_label.clone(),
    provider: prov.clone(),
    storage_ref,
    storage_backend: storage_backend.clone(),
    preview: preview.clone(),
    updated_at_ms: updated,
  };
  list.push(meta);
  list.sort_by(|a, b| a.key.cmp(&b.key));
  save_api_tokens_meta(&app, &list)?;

  Ok(ApiTokenEntryPublic {
    key: clean_key,
    label: display_label,
    provider: prov,
    storage_backend,
    preview,
    updated_at_ms: updated,
  })
}

#[tauri::command]
pub fn delete_api_token(app: AppHandle, key: String) -> Result<bool, String> {
  let clean_key = key.trim();
  let mut list = load_api_tokens_meta(&app)?;
  if let Some(existing) = list.iter().find(|i| i.key == clean_key) {
    remove_secret_from_vault(&existing.storage_ref, Some(&format!("api_token:{clean_key}")));
  } else {
    keyring_delete(&format!("api_token:{clean_key}"));
  }
  list.retain(|item| item.key != clean_key);
  save_api_tokens_meta(&app, &list)?;
  Ok(true)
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
  let vault_key = format!("secret:{key}");
  let (stored_ref, _backend) = store_secret_in_vault(&vault_key, &value)?;
  map.insert(key, stored_ref);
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
    keyring_delete(&format!("secret:{key}"));
    return Ok(());
  }
  let mut map: HashMap<String, String> = fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();
  if let Some(existing) = map.remove(&key) {
    remove_secret_from_vault(&existing, Some(&format!("secret:{key}")));
    let content = serde_json::to_string_pretty(&map).map_err(|e| format!("Fehler: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Fehler beim Finalisieren: {e}"))?;
  } else {
    keyring_delete(&format!("secret:{key}"));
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
