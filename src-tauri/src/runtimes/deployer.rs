use super::cache::{link_project_to_shared_runtime, prepare_shared_runtime};
use super::stacks::resolve_shared_runtimes_dir;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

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

fn emit_progress(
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

fn find_dir_with_file_recursive(root: &Path, filename: &str, depth: usize) -> Option<PathBuf> {
  if root.join(filename).exists() {
    return Some(root.to_path_buf());
  }
  if depth == 0 {
    return None;
  }
  if let Ok(entries) = fs::read_dir(root) {
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_dir() {
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        if matches!(name, "node_modules" | ".git" | "target" | "bin" | "obj" | "dist") {
          continue;
        }
        if let Some(found) = find_dir_with_file_recursive(&path, filename, depth - 1) {
          return Some(found);
        }
      }
    }
  }
  None
}

fn find_csproj_run_dir(root: &Path, depth: usize) -> Option<PathBuf> {
  if let Ok(entries) = fs::read_dir(root) {
    let mut dirs = Vec::new();
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_file() {
        if let Some(fname) = path.file_name().and_then(|n| n.to_str()) {
          if fname.ends_with(".Api.csproj") || fname.ends_with(".csproj") {
            return Some(root.to_path_buf());
          }
        }
      } else if path.is_dir() {
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        if !matches!(name, "node_modules" | ".git" | "target" | "bin" | "obj") {
          dirs.push(path);
        }
      }
    }
    if depth > 0 {
      dirs.sort_by_key(|d| {
        let n = d.file_name().and_then(|x| x.to_str()).unwrap_or_default();
        if n.contains("Api") { 0 } else { 1 }
      });
      for sub in dirs {
        if let Some(found) = find_csproj_run_dir(&sub, depth - 1) {
          return Some(found);
        }
      }
    }
  }
  None
}

fn url_encode_basic(s: &str) -> String {
  s.replace('%', "%25")
    .replace(' ', "%20")
    .replace('#', "%23")
    .replace('&', "%26")
    .replace('=', "%3D")
    .replace('?', "%3F")
    .replace('\\', "%5C")
    .replace(':', "%3A")
}

#[tauri::command]
pub fn open_runner_window(app: AppHandle, title: String, url: String) -> Result<(), String> {
  let label = "dbstudio_local_runner";
  if let Some(existing) = app.get_webview_window(label) {
    let _ = existing.set_title(&title);
    let _ = existing.unminimize();
    let _ = existing.set_focus();
    if url.starts_with("http://") || url.starts_with("https://") {
      let parsed_url: tauri::Url = url
        .parse()
        .map_err(|e| format!("Ungültige URL ({url}): {e}"))?;
      let _ = existing.navigate(parsed_url);
    }
    return Ok(());
  }

  let webview_url = if url.starts_with("http://") || url.starts_with("https://") {
    let parsed_url: tauri::Url = url
      .parse()
      .map_err(|e| format!("Ungültige URL ({url}): {e}"))?;
    WebviewUrl::External(parsed_url)
  } else {
    WebviewUrl::App(PathBuf::from(url))
  };

  WebviewWindowBuilder::new(&app, label, webview_url)
    .title(&title)
    .inner_size(1320.0, 860.0)
    .min_inner_size(800.0, 560.0)
    .resizable(true)
    .build()
    .map_err(|e| format!("Konnte Runner-Fenster nicht öffnen: {e}"))?;

  Ok(())
}

fn spawn_project_runner_and_wait(
  app: &AppHandle,
  root: &Path,
  target_dir: &str,
  project_name: &str,
  port: u16,
  open_window: bool,
) -> Result<bool, String> {
  let run_dir = find_dir_with_file_recursive(root, "package.json", 3).unwrap_or_else(|| root.to_path_buf());
  let mut runner_started = false;
  let runner_id = format!("runner_{port}");
  let port_str = port.to_string();

  if run_dir.join("package.json").exists() {
    let pkg_content = fs::read_to_string(run_dir.join("package.json")).unwrap_or_default();
    let is_vite = pkg_content.contains("\"vite\"");
    let npm_args: Vec<&str> = if is_vite {
      vec!["run", "dev", "--", "--port", &port_str]
    } else {
      vec!["run", "dev"]
    };
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &runner_id,
      project_name,
      &run_dir,
      port,
      "npm",
      &npm_args,
      None,
    )
    .is_ok()
    {
      runner_started = true;
    }
  } else if let Some(dotnet_dir) = find_csproj_run_dir(root, 3) {
    let base_shared = resolve_shared_runtimes_dir(app)?;
    let nuget_cache = base_shared.join("dotnet-ef").join("packages");
    let _ = fs::create_dir_all(&nuget_cache);
    let url_arg = format!("http://localhost:{port}");
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &runner_id,
      project_name,
      &dotnet_dir,
      port,
      "dotnet",
      &["run", "--urls", &url_arg],
      Some(("NUGET_PACKAGES", nuget_cache.to_string_lossy().to_string())),
    )
    .is_ok()
    {
      runner_started = true;
    }
  }

  if open_window && runner_started {
    let app_wait = app.clone();
    let name_wait = project_name.to_string();
    let dir_wait = target_dir.to_string();
    std::thread::spawn(move || {
      let addr = format!("127.0.0.1:{port}");
      for i in 0..120 {
        let pct = 70 + ((i.min(25) as u8));
        if std::net::TcpStream::connect(&addr).is_ok() {
          emit_progress(
            &app_wait,
            &name_wait,
            &dir_wait,
            port,
            100,
            "Bereit",
            &format!("Anwendung läuft auf http://localhost:{port}"),
            true,
            None,
          );
          return;
        }
        if i % 4 == 0 {
          emit_progress(
            &app_wait,
            &name_wait,
            &dir_wait,
            port,
            pct,
            "Kompilierung",
            &format!("Warte auf Dev-Server (Port {port})..."),
            false,
            None,
          );
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
      }
      emit_progress(
        &app_wait,
        &name_wait,
        &dir_wait,
        port,
        95,
        "Timeout",
        "Server hat innerhalb von 30s nicht auf dem Port geantwortet. Bitte Live-Logs prüfen.",
        false,
        Some("Port-Timeout".to_string()),
      );
    });
  } else if !runner_started {
    emit_progress(
      app,
      project_name,
      target_dir,
      port,
      100,
      "Nur Export",
      "Dateien geschrieben (kein Dev-Server-Skript gefunden).",
      false,
      Some("Kein package.json oder .csproj gefunden".to_string()),
    );
  }

  Ok(runner_started)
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
  spawn_project_runner_and_wait(&app, &root, &target_dir, &project_name, port, true)
}

#[tauri::command]
pub async fn deploy_and_run_local_project(
  app: AppHandle,
  target_dir: String,
  project_name: String,
  files: Vec<GeneratedFileEntry>,
  stack: String,
  port: u16,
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
  if !root.exists() {
    fs::create_dir_all(&root)
      .map_err(|e| format!("Konnte Zielordner nicht anlegen ({target_dir}): {e}"))?;
  }

  let mut files_written = 0usize;
  for file in &files {
    let rel = PathBuf::from(&file.path);
    if rel.is_absolute()
      || rel
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
      continue;
    }
    let full_path = root.join(rel);
    if let Some(parent) = full_path.parent() {
      let _ = fs::create_dir_all(parent);
    }
    fs::write(&full_path, &file.content)
      .map_err(|e| format!("Fehler beim Schreiben von {}: {e}", full_path.display()))?;
    files_written += 1;
  }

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

  let mut junction_linked = false;
  let run_dir = find_dir_with_file_recursive(&root, "package.json", 3).unwrap_or_else(|| root.clone());

  if run_dir.join("package.json").exists() {
    let shared_nm = resolve_shared_runtimes_dir(&app)?.join(&stack).join("node_modules");
    if !shared_nm.exists() {
      emit_progress(
        &app,
        &project_name,
        &target_dir,
        port,
        40,
        "Erst-Installation",
        &format!("Lade einmalig Basis-Abhängigkeiten für '{stack}' in Shared_Runtimes..."),
        false,
        None,
      );
      let app_prep = app.clone();
      let stack_prep = stack.clone();
      let _ = tauri::async_runtime::spawn_blocking(move || prepare_shared_runtime(app_prep, stack_prep)).await;
    }
    if link_project_to_shared_runtime(app.clone(), run_dir.to_string_lossy().to_string(), stack.clone()).is_ok() {
      junction_linked = true;
    }
  }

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

  let runner_started =
    spawn_project_runner_and_wait(&app, &root, &target_dir, &project_name, port, open_window)?;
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
