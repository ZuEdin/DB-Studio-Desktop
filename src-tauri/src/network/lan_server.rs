use crate::projects::commands::{get_local_project_inner, save_local_project_inner};
use axum::{
  extract::State as AxumState,
  http::StatusCode,
  routing::get,
  Json, Router,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::net::UdpSocket;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::oneshot;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LanServerStatus {
  pub running: bool,
  pub port: u16,
  pub lan_url: Option<String>,
  pub project_id: Option<String>,
}

pub struct LanServerControl {
  pub port: u16,
  pub lan_url: String,
  pub project_id: String,
  pub shutdown_tx: Option<oneshot::Sender<()>>,
}

pub struct LanServerState(pub Mutex<Option<LanServerControl>>);

impl Default for LanServerState {
  fn default() -> Self {
    Self(Mutex::new(None))
  }
}

#[derive(Clone)]
struct AxumAppContext {
  app: AppHandle,
  project_id: String,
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
      project_id: Some(ctrl.project_id.clone()),
    })
  } else {
    Ok(LanServerStatus {
      running: false,
      port: 3030,
      lan_url: None,
      project_id: None,
    })
  }
}

#[tauri::command]
pub async fn start_lan_team_server(
  app: AppHandle,
  port: u16,
  project_id: String,
) -> Result<LanServerStatus, String> {
  stop_lan_server_internal(&app);

  let bind_addr = format!("0.0.0.0:{port}");
  let listener = tokio::net::TcpListener::bind(&bind_addr)
    .await
    .map_err(|e| format!("Konnte LAN-Port {port} nicht binden: {e}"))?;

  let lan_ip = detect_local_lan_ip();
  let lan_url = format!("http://{lan_ip}:{port}");
  let (tx, rx) = oneshot::channel::<()>();

  let ctx = AxumAppContext {
    app: app.clone(),
    project_id: project_id.clone(),
  };

  let router = Router::new()
    .route("/api/health", get(api_health))
    .route("/api/project", get(api_get_project).post(api_post_project))
    .with_state(ctx);

  tauri::async_runtime::spawn(async move {
    let _ = axum::serve(listener, router)
      .with_graceful_shutdown(async {
        let _ = rx.await;
      })
      .await;
  });

  let state = app.state::<LanServerState>();
  if let Ok(mut guard) = state.0.lock() {
    *guard = Some(LanServerControl {
      port,
      lan_url: lan_url.clone(),
      project_id: project_id.clone(),
      shutdown_tx: Some(tx),
    });
  }

  Ok(LanServerStatus {
    running: true,
    port,
    lan_url: Some(lan_url),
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
    project_id: None,
  })
}
