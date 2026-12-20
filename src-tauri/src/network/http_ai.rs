use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeHttpRequest {
  pub url: String,
  pub method: Option<String>,
  pub headers: Option<HashMap<String, String>>,
  pub body: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeHttpResponse {
  pub ok: bool,
  pub status: u16,
  pub body: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateCheckResult {
  pub current_version: String,
  pub latest_version: Option<String>,
  pub update_available: bool,
  pub download_url: Option<String>,
  pub notes: Option<String>,
}

#[tauri::command]
pub async fn execute_native_http_request(
  request: NativeHttpRequest,
) -> Result<NativeHttpResponse, String> {
  let client = reqwest::Client::new();
  let method_str = request.method.unwrap_or_else(|| "GET".to_string()).to_uppercase();
  let method = reqwest::Method::from_bytes(method_str.as_bytes())
    .map_err(|e| format!("Ungültige HTTP-Methode: {e}"))?;

  let mut req_builder = client.request(method, &request.url);
  if let Some(headers) = request.headers {
    for (k, v) in headers {
      req_builder = req_builder.header(k, v);
    }
  }
  if let Some(body) = request.body {
    req_builder = req_builder.body(body);
  }

  let resp = req_builder
    .send()
    .await
    .map_err(|e| format!("HTTP-Request fehlgeschlagen: {e}"))?;

  let status = resp.status().as_u16();
  let ok = resp.status().is_success();
  let body = resp
    .text()
    .await
    .map_err(|e| format!("Fehler beim Lesen der Antwort: {e}"))?;

  Ok(NativeHttpResponse { ok, status, body })
}

#[tauri::command]
pub async fn call_gemini_native(
  api_key: String,
  model: Option<String>,
  prompt: String,
  system_instruction: Option<String>,
) -> Result<Value, String> {
  let model_name = model.unwrap_or_else(|| "gemini-2.5-flash".to_string());
  let url = format!(
    "https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
  );

  let mut payload = json!({
    "contents": [{ "parts": [{ "text": prompt }] }]
  });
  if let Some(sys) = system_instruction.filter(|s| !s.trim().is_empty()) {
    payload["systemInstruction"] = json!({ "parts": [{ "text": sys }] });
  }

  let client = reqwest::Client::new();
  let resp = client
    .post(&url)
    .json(&payload)
    .send()
    .await
    .map_err(|e| format!("Gemini-API-Fehler: {e}"))?;

  let status = resp.status();
  let json_body: Value = resp
    .json()
    .await
    .map_err(|e| format!("Antwort-Parsing-Fehler: {e}"))?;

  if !status.is_success() {
    return Err(format!("Gemini API ({status}): {json_body}"));
  }
  Ok(json_body)
}

#[tauri::command]
pub async fn check_app_update(manifest_url: String) -> Result<AppUpdateCheckResult, String> {
  let current = env!("CARGO_PKG_VERSION").to_string();
  let client = reqwest::Client::new();
  let resp = client
    .get(&manifest_url)
    .send()
    .await
    .map_err(|e| format!("Update-Check fehlgeschlagen: {e}"))?;

  if !resp.status().is_success() {
    return Err(format!("Update-Server antwortete mit Status {}", resp.status()));
  }

  let data: Value = resp
    .json()
    .await
    .map_err(|e| format!("Ungültiges Update-Manifest: {e}"))?;

  let latest = data
    .get("version")
    .and_then(|v| v.as_str())
    .map(|s| s.trim_start_matches('v').to_string());
  let download_url = data.get("url").and_then(|v| v.as_str()).map(|s| s.to_string());
  let notes = data.get("notes").and_then(|v| v.as_str()).map(|s| s.to_string());

  let update_available = latest.as_ref().map(|l| l != &current).unwrap_or(false);

  Ok(AppUpdateCheckResult {
    current_version: current,
    latest_version: latest,
    update_available,
    download_url,
    notes,
  })
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CachedApiEntry {
  pub name: String,
  pub url: String,
  pub method: Option<String>,
  pub headers: Option<HashMap<String, String>>,
  pub data: Value,
  pub last_fetched_at_ms: u64,
}

fn resolve_api_cache_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
  use tauri::Manager;
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    std::fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join("api_cache.json"))
}

fn load_api_cache_inner(app: &tauri::AppHandle) -> Result<Vec<CachedApiEntry>, String> {
  let path = resolve_api_cache_path(app)?;
  if !path.exists() {
    return Ok(Vec::new());
  }
  let raw = std::fs::read_to_string(&path)
    .map_err(|e| format!("API-Cache konnte nicht gelesen werden: {e}"))?;
  serde_json::from_str::<Vec<CachedApiEntry>>(&raw)
    .map_err(|e| format!("API-Cache-JSON ungültig: {e}"))
}

fn save_api_cache_inner(app: &tauri::AppHandle, list: &[CachedApiEntry]) -> Result<(), String> {
  let path = resolve_api_cache_path(app)?;
  let json = serde_json::to_string_pretty(list)
    .map_err(|e| format!("API-Cache konnte nicht serialisiert werden: {e}"))?;
  std::fs::write(&path, json).map_err(|e| format!("API-Cache konnte nicht gespeichert werden: {e}"))
}

#[tauri::command]
pub fn list_cached_apis(app: tauri::AppHandle) -> Result<Vec<CachedApiEntry>, String> {
  load_api_cache_inner(&app)
}

#[tauri::command]
pub fn save_cached_api(
  app: tauri::AppHandle,
  entry: CachedApiEntry,
) -> Result<Vec<CachedApiEntry>, String> {
  if entry.name.trim().is_empty() {
    return Err("Bitte einen Namen für den API-Cache-Eintrag angeben.".to_string());
  }
  let mut list = load_api_cache_inner(&app)?;
  if let Some(existing) = list.iter_mut().find(|x| x.name == entry.name) {
    *existing = entry;
  } else {
    list.push(entry);
  }
  save_api_cache_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn delete_cached_api(app: tauri::AppHandle, name: String) -> Result<Vec<CachedApiEntry>, String> {
  let mut list = load_api_cache_inner(&app)?;
  list.retain(|x| x.name != name);
  save_api_cache_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn update_cached_api_data(
  app: tauri::AppHandle,
  name: String,
  data: Value,
) -> Result<CachedApiEntry, String> {
  let mut list = load_api_cache_inner(&app)?;
  let item = list
    .iter_mut()
    .find(|x| x.name == name)
    .ok_or_else(|| format!("API-Cache '{name}' nicht gefunden."))?;
  item.data = data;
  item.last_fetched_at_ms = std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0);
  let updated = item.clone();
  save_api_cache_inner(&app, &list)?;
  Ok(updated)
}

#[tauri::command]
pub async fn refresh_cached_api(
  app: tauri::AppHandle,
  name: String,
) -> Result<CachedApiEntry, String> {
  let mut list = load_api_cache_inner(&app)?;
  let idx = list
    .iter()
    .position(|x| x.name == name)
    .ok_or_else(|| format!("API-Cache '{name}' nicht gefunden."))?;

  let req = NativeHttpRequest {
    url: list[idx].url.clone(),
    method: list[idx].method.clone(),
    headers: list[idx].headers.clone(),
    body: None,
  };
  let resp = execute_native_http_request(req).await?;
  if !resp.ok {
    return Err(format!("API-Refresh fehlgeschlagen (HTTP {})", resp.status));
  }
  let parsed: Value = serde_json::from_str(&resp.body)
    .unwrap_or_else(|_| Value::String(resp.body));
  list[idx].data = parsed;
  list[idx].last_fetched_at_ms = std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0);
  let updated = list[idx].clone();
  save_api_cache_inner(&app, &list)?;
  Ok(updated)
}
