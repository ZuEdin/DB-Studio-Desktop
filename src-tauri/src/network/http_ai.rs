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
