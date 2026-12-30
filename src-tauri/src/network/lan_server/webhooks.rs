use super::server::AxumAppContext;
use axum::{
  extract::{Path as AxumPath, State as AxumState},
  http::StatusCode,
  Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebhookEvent {
  pub id: String,
  pub hook_id: String,
  pub payload: Value,
  pub received_at_ms: u64,
  pub acked: bool,
}

fn resolve_webhook_queue_path(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join("webhook_queue.json"))
}

fn load_webhook_queue_inner(app: &AppHandle) -> Vec<WebhookEvent> {
  let Ok(path) = resolve_webhook_queue_path(app) else {
    return Vec::new();
  };
  if !path.exists() {
    return Vec::new();
  }
  fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default()
}

fn save_webhook_queue_inner(app: &AppHandle, list: &[WebhookEvent]) -> Result<(), String> {
  let path = resolve_webhook_queue_path(app)?;
  let json = serde_json::to_string_pretty(list)
    .map_err(|e| format!("Webhook-Queue Serialisierungsfehler: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Webhook-Queue Schreibfehler: {e}"))
}

pub(super) async fn api_webhook_ingest(
  AxumState(ctx): AxumState<AxumAppContext>,
  AxumPath(hook_id): AxumPath<String>,
  Json(payload): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
  let now_ms = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0);
  let ev = WebhookEvent {
    id: format!("wh_{now_ms}"),
    hook_id,
    payload,
    received_at_ms: now_ms,
    acked: false,
  };
  let mut list = load_webhook_queue_inner(&ctx.app);
  list.push(ev.clone());
  if list.len() > 200 {
    let drain_len = list.len() - 200;
    list.drain(0..drain_len);
  }
  if save_webhook_queue_inner(&ctx.app, &list).is_err() {
    return Err(StatusCode::INTERNAL_SERVER_ERROR);
  }
  let _ = ctx.app.emit("webhook-received", &ev);
  Ok(Json(json!({ "success": true, "eventId": ev.id })))
}

pub(super) async fn api_webhook_queue(
  AxumState(ctx): AxumState<AxumAppContext>,
) -> Json<Vec<WebhookEvent>> {
  Json(load_webhook_queue_inner(&ctx.app))
}

pub(super) async fn api_webhook_ack(
  AxumState(ctx): AxumState<AxumAppContext>,
  AxumPath(event_id): AxumPath<String>,
) -> Result<Json<Value>, StatusCode> {
  let mut list = load_webhook_queue_inner(&ctx.app);
  if let Some(ev) = list.iter_mut().find(|e| e.id == event_id) {
    ev.acked = true;
    let _ = save_webhook_queue_inner(&ctx.app, &list);
    return Ok(Json(json!({ "success": true })));
  }
  Err(StatusCode::NOT_FOUND)
}

#[tauri::command]
pub fn list_webhook_queue(app: AppHandle) -> Vec<WebhookEvent> {
  load_webhook_queue_inner(&app)
}

#[tauri::command]
pub fn ack_webhook_event(app: AppHandle, event_id: String) -> Result<Vec<WebhookEvent>, String> {
  let mut list = load_webhook_queue_inner(&app);
  if let Some(ev) = list.iter_mut().find(|e| e.id == event_id) {
    ev.acked = true;
  }
  save_webhook_queue_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn clear_webhook_queue(app: AppHandle) -> Result<(), String> {
  save_webhook_queue_inner(&app, &[])
}
