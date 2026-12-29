mod dotnet_runner;
mod fs_helpers;
mod node_runner;
mod php_runner;
mod process_launcher;
mod python_runner;
mod runner_window;
mod tauri_runner;

use fs_helpers::{link_shared_runtimes_and_icons, write_generated_files};
use process_launcher::spawn_project_runner_and_wait;
use runner_window::{
  focus_runner_window_if_open_impl, inspect_deploy_dir_state_impl, open_runner_window_impl,
  url_encode_basic, DeployDirInspection,
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedFileEntry {
  pub path: String,
  pub content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDeployResult {
  pub success: bool,
  pub target_dir: String,
  pub files_written: usize,
  pub junction_linked: bool,
  pub runner_started: bool,
  pub url: String,
  pub message: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunnerProgressEvent {
  pub project_name: String,
  pub target_dir: String,
  pub port: u16,
  pub percent: u8,
  pub phase: String,
  pub message: String,
  pub url: String,
  pub ready: bool,
  pub error: Option<String>,
}

pub(super) fn emit_progress(
  app: &AppHandle,
  project_name: &str,
  target_dir: &str,
  port: u16,
  percent: u8,
  phase: &str,
  message: &str,
  ready: bool,
  error: Option<String>,
) {
  let _ = app.emit(
    "runner-progress",
    RunnerProgressEvent {
      project_name: project_name.to_string(),
      target_dir: target_dir.to_string(),
      port,
      percent,
      phase: phase.to_string(),
      message: message.to_string(),
      url: format!("http://localhost:{port}"),
      ready,
      error,
    },
  );
}

#[tauri::command]
pub fn open_runner_window(app: AppHandle, title: String, url: String) -> Result<(), String> {
  open_runner_window_impl(app, title, url)
}

#[tauri::command]
pub fn focus_runner_window_if_open(app: AppHandle) -> bool {
  focus_runner_window_if_open_impl(&app)
}

#[tauri::command]
pub fn inspect_deploy_dir_state(target_dir: String) -> DeployDirInspection {
  inspect_deploy_dir_state_impl(&target_dir)
}

#[tauri::command]
pub async fn restart_local_runner(
  app: AppHandle,
  target_dir: String,
  project_name: String,
  port: u16,
) -> Result<bool, String> {
  if target_dir.trim().is_empty() {
    return Err("Kein Zielordner für Neustart vorhanden.".to_string());
  }
  let runner_id = format!("runner_{port}");
  let state = app.state::<crate::ops::process_manager::ProcessRegistry>();
  let _ = crate::ops::process_manager::stop_local_runner(state, runner_id);

  emit_progress(
    &app,
    &project_name,
    &target_dir,
    port,
    25,
    "Neustart",
    &format!("Stoppe laufenden Server auf Port {port}..."),
    false,
    None,
  );

  tokio::time::sleep(std::time::Duration::from_millis(350)).await;

  emit_progress(
    &app,
    &project_name,
    &target_dir,
    port,
    55,
    "Server-Start",
    &format!("Starte lokalen Dev-Server auf Port {port} neu..."),
    false,
    None,
  );

  let root = PathBuf::from(&target_dir);
  spawn_project_runner_and_wait(&app, &root, &target_dir, &project_name, port, 5000, true)
}

#[tauri::command]
pub async fn deploy_and_run_local_project(
  app: AppHandle,
  target_dir: String,
  project_name: String,
  files: Vec<GeneratedFileEntry>,
  stack: String,
  port: u16,
  backend_port: Option<u16>,
  open_window: bool,
) -> Result<LocalDeployResult, String> {
  if open_window {
    let app_route = format!(
      "index.html#/runner?name={}&dir={}&port={}",
      url_encode_basic(&project_name),
      url_encode_basic(&target_dir),
      port
    );
    let _ = open_runner_window(app.clone(), format!("{project_name} – Vorschau & Runner"), app_route);
  }

  emit_progress(
    &app,
    &project_name,
    &target_dir,
    port,
    10,
    "Dateien",
    &format!("Schreibe {} generierte Dateien...", files.len()),
    false,
    None,
  );

  let root = PathBuf::from(&target_dir);
  let files_written = write_generated_files(&root, &target_dir, &files)?;

  emit_progress(
    &app,
    &project_name,
    &target_dir,
    port,
    30,
    "Shared Runtimes",
    "Prüfe zentralen Shared_Runtimes-Pool & verknüpfe Abhängigkeiten...",
    false,
    None,
  );

  let junction_linked =
    link_shared_runtimes_and_icons(&app, &root, &project_name, &target_dir, &stack, port).await?;

  emit_progress(
    &app,
    &project_name,
    &target_dir,
    port,
    65,
    "Server-Start",
    &format!("Starte lokalen Dev-Server auf Port {port}..."),
    false,
    None,
  );

  let runner_started = spawn_project_runner_and_wait(
    &app,
    &root,
    &target_dir,
    &project_name,
    port,
    backend_port.unwrap_or(5000),
    open_window,
  )?;
  let url = format!("http://localhost:{port}");

  Ok(LocalDeployResult {
    success: true,
    target_dir,
    files_written,
    junction_linked,
    runner_started,
    url,
    message: if junction_linked {
      format!("{files_written} Dateien geschrieben & Shared-Runtime verknüpft.")
    } else {
      format!("{files_written} Dateien in den Zielordner geschrieben.")
    },
  })
}
