use super::dotnet_runner::{
  extract_maui_windows_tfm, launch_blazor_client, launch_dotnet_backend, launch_maui_desktop,
  read_csproj_content,
};
use super::emit_progress;
use super::fs_helpers::{find_all_csproj_dirs, find_all_dirs_with_file_recursive};
use super::node_runner::{launch_node_backend, launch_web_frontend_dev_server};
use super::php_runner::{launch_laravel_backend, launch_php_backend};
use super::python_runner::launch_python_backend;
use super::tauri_runner::{is_tauri_project, launch_tauri_desktop};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

pub(super) fn emit_runner_log(
  app: &AppHandle,
  runner_id: &str,
  service: &str,
  stream: &str,
  line: String,
) {
  crate::ops::process_manager::record_and_emit_runner_log(
    app,
    crate::ops::process_manager::RunnerLogEvent {
      runner_id: runner_id.to_string(),
      service: service.to_string(),
      stream: stream.to_string(),
      line,
      timestamp_ms: std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0),
    },
  );
}

pub(super) fn ensure_port_free(port: u16) {
  if crate::ops::process_manager::check_port_in_use(port) {
    let _ = crate::ops::process_manager::kill_port_process(port);
    std::thread::sleep(std::time::Duration::from_millis(250));
  }
}

fn port_is_http_ready(port: u16) -> bool {
  use std::io::{Read, Write};
  use std::time::Duration;

  let stream = std::net::TcpStream::connect(("127.0.0.1", port))
    .or_else(|_| std::net::TcpStream::connect(("::1", port)));
  let Ok(mut stream) = stream else {
    return false;
  };
  let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
  let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
  let req = format!("GET / HTTP/1.1\r\nHost: localhost:{port}\r\nConnection: close\r\n\r\n");
  if stream.write_all(req.as_bytes()).is_err() {
    return false;
  }
  let mut buf = [0u8; 32];
  match stream.read(&mut buf) {
    Ok(n) if n >= 7 => buf.starts_with(b"HTTP/1."),
    _ => false,
  }
}

pub(super) fn spawn_project_runner_and_wait(
  app: &AppHandle,
  root: &Path,
  target_dir: &str,
  project_name: &str,
  port: u16,
  backend_port: u16,
  open_window: bool,
) -> Result<bool, String> {
  crate::ops::process_manager::clear_runner_log_buffer();

  let mut pkg_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "package.json", 4, &mut pkg_dirs);

  let mut frontend_dir: Option<PathBuf> = None;
  let mut node_backend_dir: Option<PathBuf> = None;

  for dir in &pkg_dirs {
    let pkg_content = fs::read_to_string(dir.join("package.json")).unwrap_or_default();
    let is_fe = pkg_content.contains("\"vite\"")
      || pkg_content.contains("\"react\"")
      || pkg_content.contains("\"vue\"")
      || pkg_content.contains("\"@vitejs/plugin-vue\"")
      || pkg_content.contains("\"@angular/core\"")
      || pkg_content.contains("\"@angular/cli\"")
      || pkg_content.contains("\"@tauri-apps")
      || dir.to_string_lossy().to_lowercase().contains("frontend");
    if is_fe && frontend_dir.is_none() {
      frontend_dir = Some(dir.clone());
    } else if node_backend_dir.is_none() {
      node_backend_dir = Some(dir.clone());
    }
  }

  let mut csproj_dirs = Vec::new();
  find_all_csproj_dirs(root, 4, &mut csproj_dirs);
  let mut dotnet_dir: Option<PathBuf> = None;
  let mut blazor_client_dir: Option<PathBuf> = None;
  let mut maui_app_dir: Option<(PathBuf, String)> = None;

  for dir in &csproj_dirs {
    let content = read_csproj_content(dir);
    let dir_name = dir.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    if content.contains("<UseMaui>true</UseMaui>")
      || dir_name.ends_with(".Maui")
      || dir_name.ends_with(".MauiNative")
    {
      if maui_app_dir.is_none() {
        maui_app_dir = Some((dir.clone(), extract_maui_windows_tfm(&content)));
      }
    } else if content.contains("Microsoft.NET.Sdk.BlazorWebAssembly") || dir_name.ends_with(".Client") {
      if blazor_client_dir.is_none() {
        blazor_client_dir = Some(dir.clone());
      }
    } else if dotnet_dir.is_none() || dir_name.ends_with(".Server") || dir_name.contains("Api") {
      dotnet_dir = Some(dir.clone());
    }
  }

  if blazor_client_dir.is_some() || maui_app_dir.is_some() {
    frontend_dir = None;
  }

  let has_separate_frontend = frontend_dir.is_some() || maui_app_dir.is_some();

  let mut laravel_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "artisan", 3, &mut laravel_dirs);
  let mut php_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "index.php", 3, &mut php_dirs);
  let mut py_main_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "main.py", 3, &mut py_main_dirs);
  let mut py_app_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "app.py", 3, &mut py_app_dirs);
  let mut py_manage_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "manage.py", 3, &mut py_manage_dirs);

  let mut runner_started = false;
  let mut primary_wait_port = port;

  // 1. Backend starten (.NET, Node, Laravel, PHP oder Python)
  if let Some(ref csproj_dir) = dotnet_dir {
    let (started, be_port) =
      launch_dotnet_backend(app, csproj_dir, project_name, port, backend_port, has_separate_frontend)?;
    if started {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some(ref be_dir) = node_backend_dir {
    let (started, be_port) =
      launch_node_backend(app, be_dir, project_name, port, backend_port, frontend_dir.is_some());
    if started {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some(laravel_dir) = laravel_dirs.first() {
    let (started, be_port) = launch_laravel_backend(
      app,
      laravel_dir,
      project_name,
      target_dir,
      port,
      backend_port,
      frontend_dir.is_some(),
    )?;
    if started {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some(php_dir) = php_dirs
    .iter()
    .find(|d| d.file_name().and_then(|n| n.to_str()) == Some("public"))
    .or_else(|| php_dirs.first())
  {
    let (started, be_port) =
      launch_php_backend(app, php_dir, project_name, port, backend_port, frontend_dir.is_some());
    if started {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some((py_dir, entry_file)) = py_main_dirs
    .first()
    .map(|d| (d, "main.py"))
    .or_else(|| py_app_dirs.first().map(|d| (d, "app.py")))
    .or_else(|| py_manage_dirs.first().map(|d| (d, "manage.py")))
  {
    let (started, be_port) = launch_python_backend(
      app,
      py_dir,
      root,
      entry_file,
      project_name,
      target_dir,
      port,
      backend_port,
      frontend_dir.is_some(),
    );
    if started {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  }

  // 2. Frontend starten (Tauri Desktop, React / Vue / Angular / Vite, Blazor WASM oder .NET MAUI Desktop)
  if let Some(ref fe_dir) = frontend_dir {
    let started = if is_tauri_project(root, fe_dir) {
      launch_tauri_desktop(app, fe_dir, project_name, port)
    } else {
      launch_web_frontend_dev_server(app, fe_dir, project_name, port)
    };
    if started {
      runner_started = true;
      primary_wait_port = port;
    }
  } else if let Some(blazor_dir) = blazor_client_dir.as_ref().filter(|_| dotnet_dir.is_none()) {
    if launch_blazor_client(app, blazor_dir, project_name, port)? {
      runner_started = true;
      primary_wait_port = port;
    }
  } else if let Some((ref maui_dir, ref windows_tfm)) = maui_app_dir {
    let (started, return_early) = launch_maui_desktop(
      app,
      maui_dir,
      windows_tfm,
      project_name,
      target_dir,
      port,
      dotnet_dir.is_some(),
    )?;
    if started {
      runner_started = true;
      if return_early {
        return Ok(true);
      }
    }
  }

  let port = primary_wait_port;
  let is_maui_desktop = maui_app_dir.is_some();
  let is_slow_compile = dotnet_dir.is_some()
    || blazor_client_dir.is_some()
    || maui_app_dir.is_some()
    || root.join("src-tauri").join("Cargo.toml").exists()
    || frontend_dir
      .as_ref()
      .map(|d| {
        d.join("src-tauri").join("Cargo.toml").exists()
          || fs::read_to_string(d.join("package.json"))
            .unwrap_or_default()
            .contains("\"@angular/core\"")
      })
      .unwrap_or(false);
  let max_wait_ticks: u32 = if is_slow_compile { 480 } else { 160 };

  if open_window && runner_started {
    let app_wait = app.clone();
    let name_wait = project_name.to_string();
    let dir_wait = target_dir.to_string();
    std::thread::spawn(move || {
      for i in 0..max_wait_ticks {
        let pct = 70 + (((i * 25) / max_wait_ticks).min(25) as u8);
        if port_is_http_ready(port) {
          // Short settle pause so Vite / ASP.NET finish initial asset warm-up before the iframe loads
          std::thread::sleep(std::time::Duration::from_millis(350));
          let (ready_phase, ready_msg) = if is_maui_desktop {
            (
              "MAUI Desktop gestartet",
              format!("Die native .NET MAUI Desktop-App wurde in einem eigenen Windows-Fenster gestartet (API-Backend: http://localhost:{port})."),
            )
          } else {
            ("Bereit", format!("Anwendung läuft auf http://localhost:{port}"))
          };
          emit_progress(&app_wait, &name_wait, &dir_wait, port, 100, ready_phase, &ready_msg, true, None);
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
        &format!(
          "Server hat innerhalb von {}s nicht auf dem Port geantwortet. Bitte Live-Logs prüfen.",
          max_wait_ticks / 4
        ),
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
