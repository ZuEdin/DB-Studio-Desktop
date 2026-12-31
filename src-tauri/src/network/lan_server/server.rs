use super::collab::{api_collab_ws, CollabRoom};
use super::webhooks::{api_webhook_ack, api_webhook_ingest, api_webhook_queue};
use crate::projects::commands::{get_local_project_inner, save_local_project_inner};
use axum::{
  extract::{Request, State as AxumState},
  http::{HeaderMap, StatusCode},
  middleware::{self, Next},
  response::Response,
  routing::{get, post},
  Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use axum_server::Handle as AxumServerHandle;
use rand::{rngs::OsRng, RngCore};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::net::{SocketAddr, UdpSocket};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::oneshot;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LanServerStatus {
  pub running: bool,
  pub port: u16,
  pub lan_url: Option<String>,
  pub https_port: Option<u16>,
  pub https_url: Option<String>,
  pub tls_mode: Option<String>,
  pub project_id: Option<String>,
  pub pairing_token: Option<String>,
  pub bind_host: Option<String>,
}

pub struct LanServerControl {
  pub port: u16,
  pub lan_url: Option<String>,
  pub https_port: Option<u16>,
  pub https_url: Option<String>,
  pub tls_mode: Option<String>,
  pub project_id: String,
  pub pairing_token: String,
  pub bind_host: String,
  pub shutdown_tx: Option<oneshot::Sender<()>>,
  pub https_handle: Option<AxumServerHandle>,
}

pub struct LanServerState(pub Mutex<Option<LanServerControl>>);

impl Default for LanServerState {
  fn default() -> Self {
    Self(Mutex::new(None))
  }
}

#[derive(Clone)]
pub(super) struct AxumAppContext {
  pub app: AppHandle,
  pub project_id: String,
  pub pairing_token: String,
  pub rooms: Arc<Mutex<HashMap<String, CollabRoom>>>,
}

fn generate_pairing_token() -> String {
  let mut bytes = [0u8; 32];
  OsRng.fill_bytes(&mut bytes);
  bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub(crate) fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
  if a.len() != b.len() {
    return false;
  }
  let mut diff = 0u8;
  for (&x, &y) in a.iter().zip(b.iter()) {
    diff |= x ^ y;
  }
  diff == 0
}

pub(crate) fn extract_bearer_or_header_token(headers: &HeaderMap, query: Option<&str>) -> Option<String> {
  if let Some(auth) = headers.get("authorization").and_then(|v| v.to_str().ok()) {
    if let Some(tok) = auth.strip_prefix("Bearer ").map(str::trim).filter(|s| !s.is_empty()) {
      return Some(tok.to_string());
    }
  }
  if let Some(tok) = headers
    .get("x-dbstudio-token")
    .and_then(|v| v.to_str().ok())
    .map(str::trim)
    .filter(|s| !s.is_empty())
  {
    return Some(tok.to_string());
  }
  if let Some(q) = query {
    for pair in q.split('&') {
      if let Some((k, v)) = pair.split_once('=') {
        if k == "token" && !v.trim().is_empty() {
          return Some(v.trim().to_string());
        }
      }
    }
  }
  None
}

pub(crate) fn verify_pairing_token(expected: &str, headers: &HeaderMap, query: Option<&str>) -> bool {
  if expected.len() < 16 {
    return false;
  }
  let Some(provided) = extract_bearer_or_header_token(headers, query) else {
    return false;
  };
  constant_time_eq(expected.as_bytes(), provided.as_bytes())
}

pub(crate) fn validate_project_payload_id(payload: &Value, expected_project_id: &str) -> bool {
  let top_id = payload.get("id").and_then(|v| v.as_str()).map(str::trim);
  let meta_id = payload
    .get("meta")
    .and_then(|m| m.get("id"))
    .and_then(|v| v.as_str())
    .map(str::trim);

  match (top_id, meta_id) {
    (Some(id), Some(mid)) => id == expected_project_id && mid == expected_project_id,
    (Some(id), None) => id == expected_project_id,
    (None, Some(mid)) => mid == expected_project_id,
    (None, None) => false,
  }
}

pub(crate) fn resolve_bind_host(bind_lan: Option<bool>) -> &'static str {
  if bind_lan.unwrap_or(false) {
    "0.0.0.0"
  } else {
    "127.0.0.1"
  }
}

async fn require_pairing_token(
  AxumState(ctx): AxumState<AxumAppContext>,
  req: Request,
  next: Next,
) -> Result<Response, StatusCode> {
  if !verify_pairing_token(&ctx.pairing_token, req.headers(), req.uri().query()) {
    return Err(StatusCode::UNAUTHORIZED);
  }
  Ok(next.run(req).await)
}

fn detect_local_lan_ip() -> String {
  if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
    if socket.connect("8.8.8.8:80").is_ok() {
      if let Ok(addr) = socket.local_addr() {
        return addr.ip().to_string();
      }
    }
  }
  "127.0.0.1".to_string()
}

async fn api_health() -> Json<Value> {
  Json(json!({
    "status": "ok",
    "service": "DB Studio Pro Embedded LAN Server",
    "authRequired": true
  }))
}

async fn api_get_project(AxumState(ctx): AxumState<AxumAppContext>) -> Result<Json<Value>, StatusCode> {
  match get_local_project_inner(&ctx.app, &ctx.project_id) {
    Ok(Some(proj)) => Ok(Json(proj)),
    Ok(None) => Err(StatusCode::NOT_FOUND),
    Err(_) => Err(StatusCode::INTERNAL_SERVER_ERROR),
  }
}

async fn api_post_project(
  AxumState(ctx): AxumState<AxumAppContext>,
  Json(payload): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
  if !validate_project_payload_id(&payload, &ctx.project_id) {
    return Err(StatusCode::FORBIDDEN);
  }
  if save_local_project_inner(&ctx.app, &payload).is_err() {
    return Err(StatusCode::INTERNAL_SERVER_ERROR);
  }
  let _ = ctx.app.emit("lan-project-updated", payload);
  Ok(Json(json!({ "success": true })))
}

pub fn stop_lan_server_internal(app: &AppHandle) {
  let state = app.state::<LanServerState>();
  if let Ok(mut guard) = state.0.lock() {
    if let Some(mut ctrl) = guard.take() {
      if let Some(tx) = ctrl.shutdown_tx.take() {
        let _ = tx.send(());
      }
      if let Some(handle) = ctrl.https_handle.take() {
        handle.graceful_shutdown(None);
      }
    }
  }
}

#[tauri::command]
pub fn get_lan_server_status(state: State<'_, LanServerState>) -> Result<LanServerStatus, String> {
  let guard = state
    .0
    .lock()
    .map_err(|_| "Lock-Fehler beim LAN-Server-Status".to_string())?;
  if let Some(ctrl) = guard.as_ref() {
    Ok(LanServerStatus {
      running: true,
      port: ctrl.port,
      lan_url: ctrl.lan_url.clone(),
      https_port: ctrl.https_port,
      https_url: ctrl.https_url.clone(),
      tls_mode: ctrl.tls_mode.clone(),
      project_id: Some(ctrl.project_id.clone()),
      pairing_token: Some(ctrl.pairing_token.clone()),
      bind_host: Some(ctrl.bind_host.clone()),
    })
  } else {
    Ok(LanServerStatus {
      running: false,
      port: 3030,
      lan_url: None,
      https_port: Some(3443),
      https_url: None,
      tls_mode: None,
      project_id: None,
      pairing_token: None,
      bind_host: None,
    })
  }
}

async fn resolve_or_generate_tls_config(
  app: &AppHandle,
  lan_ip: &str,
  cert_path: Option<String>,
  key_path: Option<String>,
) -> Result<(RustlsConfig, String), String> {
  if let (Some(cp), Some(kp)) = (
    cert_path.as_deref().map(str::trim).filter(|s| !s.is_empty()),
    key_path.as_deref().map(str::trim).filter(|s| !s.is_empty()),
  ) {
    let cfg = RustlsConfig::from_pem_file(cp, kp)
      .await
      .map_err(|e| format!("Benutzerdefiniertes TLS-Zertifikat konnte nicht geladen werden: {e}"))?;
    return Ok((cfg, "custom".to_string()));
  }

  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let cert_dir = base.join("DB Studio Pro").join("certs");
  if !cert_dir.exists() {
    fs::create_dir_all(&cert_dir).map_err(|e| format!("Zertifikatsordner-Fehler: {e}"))?;
  }
  let cert_file = cert_dir.join("lan_cert.pem");
  let key_file = cert_dir.join("lan_key.pem");

  if !cert_file.is_file() || !key_file.is_file() {
    let subject_alt_names = vec![
      "localhost".to_string(),
      "127.0.0.1".to_string(),
      lan_ip.to_string(),
    ];
    let certified = rcgen::generate_simple_self_signed(subject_alt_names)
      .map_err(|e| format!("Selbstsigniertes Zertifikat konnte nicht erstellt werden: {e}"))?;
    fs::write(&cert_file, certified.cert.pem())
      .map_err(|e| format!("Zertifikat konnte nicht geschrieben werden: {e}"))?;
    fs::write(&key_file, certified.key_pair.serialize_pem())
      .map_err(|e| format!("Private-Key konnte nicht geschrieben werden: {e}"))?;
  }

  let cfg = RustlsConfig::from_pem_file(&cert_file, &key_file)
    .await
    .map_err(|e| format!("TLS-Konfiguration fehlgeschlagen: {e}"))?;
  Ok((cfg, "self-signed".to_string()))
}

#[tauri::command]
pub async fn start_lan_team_server(
  app: AppHandle,
  port: u16,
  project_id: String,
  enable_https: Option<bool>,
  https_port: Option<u16>,
  cert_path: Option<String>,
  key_path: Option<String>,
  bind_lan: Option<bool>,
) -> Result<LanServerStatus, String> {
  stop_lan_server_internal(&app);

  let bind_host = resolve_bind_host(bind_lan);
  let display_host = if bind_host == "0.0.0.0" {
    detect_local_lan_ip()
  } else {
    "127.0.0.1".to_string()
  };
  let pairing_token = generate_pairing_token();

  let ctx = AxumAppContext {
    app: app.clone(),
    project_id: project_id.clone(),
    pairing_token: pairing_token.clone(),
    rooms: Arc::new(Mutex::new(HashMap::new())),
  };

  let protected_routes = Router::new()
    .route("/api/project", get(api_get_project).post(api_post_project))
    .route("/ws/collab", get(api_collab_ws))
    .route("/webhooks/ingest/{hook_id}", post(api_webhook_ingest))
    .route("/webhooks/inbound/{hook_id}", post(api_webhook_ingest))
    .route("/webhooks/queue", get(api_webhook_queue))
    .route("/webhooks/queue/{event_id}/ack", post(api_webhook_ack))
    .layer(middleware::from_fn_with_state(ctx.clone(), require_pairing_token));

  let router = Router::new()
    .route("/api/health", get(api_health))
    .merge(protected_routes)
    .with_state(ctx);

  let use_https = enable_https.unwrap_or(true);
  let active_lan_url: Option<String>;
  let mut active_https_port: Option<u16> = None;
  let mut active_https_url: Option<String> = None;
  let mut active_tls_mode: Option<String> = Some("disabled".to_string());
  let mut shutdown_tx: Option<oneshot::Sender<()>> = None;
  let mut https_handle: Option<AxumServerHandle> = None;

  if use_https {
    // When HTTPS is active, do NOT expose an additional unencrypted HTTP listener.
    let tls_port = https_port.unwrap_or(3443);
    let (tls_config, mode) =
      resolve_or_generate_tls_config(&app, &display_host, cert_path, key_path).await?;
    let addr: SocketAddr = format!("{bind_host}:{tls_port}")
      .parse()
      .map_err(|e| format!("Ungültiger HTTPS-Port: {e}"))?;
    let handle = AxumServerHandle::new();
    let handle_clone = handle.clone();

    tauri::async_runtime::spawn(async move {
      let _ = axum_server::bind_rustls(addr, tls_config)
        .handle(handle_clone)
        .serve(router.into_make_service())
        .await;
    });

    active_https_port = Some(tls_port);
    active_https_url = Some(format!("https://{display_host}:{tls_port}"));
    active_lan_url = active_https_url.clone();
    active_tls_mode = Some(mode);
    https_handle = Some(handle);
  } else {
    let bind_addr = format!("{bind_host}:{port}");
    let listener = tokio::net::TcpListener::bind(&bind_addr)
      .await
      .map_err(|e| format!("Konnte LAN-HTTP-Port {port} nicht binden: {e}"))?;
    let (tx, rx) = oneshot::channel::<()>();

    tauri::async_runtime::spawn(async move {
      let _ = axum::serve(listener, router)
        .with_graceful_shutdown(async {
          let _ = rx.await;
        })
        .await;
    });

    active_lan_url = Some(format!("http://{display_host}:{port}"));
    shutdown_tx = Some(tx);
  }

  let state = app.state::<LanServerState>();
  if let Ok(mut guard) = state.0.lock() {
    *guard = Some(LanServerControl {
      port,
      lan_url: active_lan_url.clone(),
      https_port: active_https_port,
      https_url: active_https_url.clone(),
      tls_mode: active_tls_mode.clone(),
      project_id: project_id.clone(),
      pairing_token: pairing_token.clone(),
      bind_host: bind_host.to_string(),
      shutdown_tx,
      https_handle,
    });
  }

  Ok(LanServerStatus {
    running: true,
    port,
    lan_url: active_lan_url,
    https_port: active_https_port,
    https_url: active_https_url,
    tls_mode: active_tls_mode,
    project_id: Some(project_id),
    pairing_token: Some(pairing_token),
    bind_host: Some(bind_host.to_string()),
  })
}

#[tauri::command]
pub fn stop_lan_team_server(app: AppHandle) -> Result<LanServerStatus, String> {
  stop_lan_server_internal(&app);
  Ok(LanServerStatus {
    running: false,
    port: 3030,
    lan_url: None,
    https_port: Some(3443),
    https_url: None,
    tls_mode: None,
    project_id: None,
    pairing_token: None,
    bind_host: None,
  })
}

#[cfg(test)]
mod tests {
  use super::*;
  use axum::http::HeaderValue;

  #[test]
  fn pairing_token_verification_rejects_missing_or_wrong_tokens() {
    let token = generate_pairing_token();
    assert_eq!(token.len(), 64);

    let empty = HeaderMap::new();
    assert!(!verify_pairing_token(&token, &empty, None));

    let mut wrong = HeaderMap::new();
    wrong.insert("authorization", HeaderValue::from_static("Bearer wrong-token"));
    assert!(!verify_pairing_token(&token, &wrong, None));

    let mut valid_bearer = HeaderMap::new();
    valid_bearer.insert(
      "authorization",
      HeaderValue::from_str(&format!("Bearer {token}")).unwrap(),
    );
    assert!(verify_pairing_token(&token, &valid_bearer, None));

    let mut valid_header = HeaderMap::new();
    valid_header.insert("x-dbstudio-token", HeaderValue::from_str(&token).unwrap());
    assert!(verify_pairing_token(&token, &valid_header, None));

    assert!(verify_pairing_token(&token, &empty, Some(&format!("room=1&token={token}"))));
  }

  #[test]
  fn validate_project_payload_id_blocks_foreign_and_missing_ids() {
    assert!(!validate_project_payload_id(&json!({ "name": "no-id" }), "proj-1"));
    assert!(!validate_project_payload_id(&json!({ "id": "proj-other" }), "proj-1"));
    assert!(!validate_project_payload_id(
      &json!({ "id": "proj-1", "meta": { "id": "proj-other" } }),
      "proj-1"
    ));
    assert!(validate_project_payload_id(&json!({ "id": "proj-1" }), "proj-1"));
    assert!(validate_project_payload_id(
      &json!({ "id": "proj-1", "meta": { "id": "proj-1" } }),
      "proj-1"
    ));
  }

  #[test]
  fn bind_host_defaults_to_loopback_and_allows_explicit_lan() {
    assert_eq!(resolve_bind_host(None), "127.0.0.1");
    assert_eq!(resolve_bind_host(Some(false)), "127.0.0.1");
    assert_eq!(resolve_bind_host(Some(true)), "0.0.0.0");
  }
}
