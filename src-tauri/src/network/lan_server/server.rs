use super::collab::{api_collab_ws, CollabRoom};
use super::webhooks::{api_webhook_ack, api_webhook_ingest, api_webhook_queue};
use crate::projects::commands::{get_local_project_inner, save_local_project_inner};
use axum::{
  extract::State as AxumState,
  http::StatusCode,
  routing::{get, post},
  Json, Router,
};
use axum_server::tls_rustls::RustlsConfig;
use axum_server::Handle as AxumServerHandle;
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
}

pub struct LanServerControl {
  pub port: u16,
  pub lan_url: String,
  pub https_port: Option<u16>,
  pub https_url: Option<String>,
  pub tls_mode: Option<String>,
  pub project_id: String,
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
  pub rooms: Arc<Mutex<HashMap<String, CollabRoom>>>,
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

async fn api_health(AxumState(ctx): AxumState<AxumAppContext>) -> Json<Value> {
  Json(json!({
    "status": "ok",
    "service": "DB Studio Pro Embedded LAN Server",
    "projectId": ctx.project_id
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
      lan_url: Some(ctrl.lan_url.clone()),
      https_port: ctrl.https_port,
      https_url: ctrl.https_url.clone(),
      tls_mode: ctrl.tls_mode.clone(),
      project_id: Some(ctrl.project_id.clone()),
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
) -> Result<LanServerStatus, String> {
  stop_lan_server_internal(&app);

  let bind_addr = format!("0.0.0.0:{port}");
  let listener = tokio::net::TcpListener::bind(&bind_addr)
    .await
    .map_err(|e| format!("Konnte LAN-HTTP-Port {port} nicht binden: {e}"))?;

  let lan_ip = detect_local_lan_ip();
  let lan_url = format!("http://{lan_ip}:{port}");
  let (tx, rx) = oneshot::channel::<()>();

  let ctx = AxumAppContext {
    app: app.clone(),
    project_id: project_id.clone(),
    rooms: Arc::new(Mutex::new(HashMap::new())),
  };

  let router = Router::new()
    .route("/api/health", get(api_health))
    .route("/api/project", get(api_get_project).post(api_post_project))
    .route("/ws/collab", get(api_collab_ws))
    .route("/webhooks/ingest/{hook_id}", post(api_webhook_ingest))
    .route("/webhooks/inbound/{hook_id}", post(api_webhook_ingest))
    .route("/webhooks/queue", get(api_webhook_queue))
    .route("/webhooks/queue/{event_id}/ack", post(api_webhook_ack))
    .with_state(ctx);

  let http_router = router.clone();
  tauri::async_runtime::spawn(async move {
    let _ = axum::serve(listener, http_router)
      .with_graceful_shutdown(async {
        let _ = rx.await;
      })
      .await;
  });

  let use_https = enable_https.unwrap_or(true);
  let mut active_https_port: Option<u16> = None;
  let mut active_https_url: Option<String> = None;
  let mut active_tls_mode: Option<String> = Some("disabled".to_string());
  let mut https_handle: Option<AxumServerHandle> = None;

  if use_https {
    let tls_port = https_port.unwrap_or(3443);
    let (tls_config, mode) =
      resolve_or_generate_tls_config(&app, &lan_ip, cert_path, key_path).await?;
    let addr: SocketAddr = format!("0.0.0.0:{tls_port}")
      .parse()
      .map_err(|e| format!("Ungültiger HTTPS-Port: {e}"))?;
    let handle = AxumServerHandle::new();
    let handle_clone = handle.clone();
    let https_router = router;

    tauri::async_runtime::spawn(async move {
      let _ = axum_server::bind_rustls(addr, tls_config)
        .handle(handle_clone)
        .serve(https_router.into_make_service())
        .await;
    });

    active_https_port = Some(tls_port);
    active_https_url = Some(format!("https://{lan_ip}:{tls_port}"));
    active_tls_mode = Some(mode);
    https_handle = Some(handle);
  }

  let state = app.state::<LanServerState>();
  if let Ok(mut guard) = state.0.lock() {
    *guard = Some(LanServerControl {
      port,
      lan_url: lan_url.clone(),
      https_port: active_https_port,
      https_url: active_https_url.clone(),
      tls_mode: active_tls_mode.clone(),
      project_id: project_id.clone(),
      shutdown_tx: Some(tx),
      https_handle,
    });
  }

  Ok(LanServerStatus {
    running: true,
    port,
    lan_url: Some(lan_url),
    https_port: active_https_port,
    https_url: active_https_url,
    tls_mode: active_tls_mode,
    project_id: Some(project_id),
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
  })
}
