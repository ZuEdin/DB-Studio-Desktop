use super::super::stacks::resolve_shared_runtimes_dir;
use super::emit_progress;
use super::process_launcher::{emit_runner_log, ensure_port_free};
use std::fs;
use std::path::Path;
use tauri::AppHandle;

pub(super) fn read_csproj_content(dir: &Path) -> String {
  if let Ok(entries) = fs::read_dir(dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_file() && path.extension().and_then(|e| e.to_str()) == Some("csproj") {
        if let Ok(content) = fs::read_to_string(&path) {
          return content;
        }
      }
    }
  }
  String::new()
}

pub(super) fn extract_maui_windows_tfm(csproj_content: &str) -> String {
  for token in csproj_content.split(|c: char| c == ';' || c == '<' || c == '>' || c.is_whitespace()) {
    let trimmed = token.trim();
    if trimmed.starts_with("net") && trimmed.contains("-windows") {
      return trimmed.to_string();
    }
  }
  "net10.0-windows10.0.19041.0".to_string()
}

fn ensure_nuget_cache(app: &AppHandle) -> Result<String, String> {
  let base_shared = resolve_shared_runtimes_dir(app)?;
  let nuget_cache = base_shared.join("dotnet-ef").join("packages");
  let _ = fs::create_dir_all(&nuget_cache);
  Ok(nuget_cache.to_string_lossy().to_string())
}

pub(super) fn launch_dotnet_backend(
  app: &AppHandle,
  csproj_dir: &Path,
  project_name: &str,
  port: u16,
  backend_port: u16,
  has_separate_frontend: bool,
) -> Result<(bool, u16), String> {
  let be_port = if has_separate_frontend { backend_port } else { port };
  ensure_port_free(be_port);
  let be_runner_id = if has_separate_frontend {
    format!("runner_be_{be_port}")
  } else {
    format!("runner_{port}")
  };
  let nuget_cache = ensure_nuget_cache(app)?;
  let url_arg = format!("http://localhost:{be_port}");
  let service_name = format!("{project_name} (Backend)");
  emit_runner_log(
    app,
    &be_runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte .NET in {}: dotnet run --urls {url_arg}", csproj_dir.display()),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &be_runner_id,
    &service_name,
    csproj_dir,
    be_port,
    "dotnet",
    &["run", "--urls", &url_arg],
    Some(("NUGET_PACKAGES", nuget_cache)),
  ) {
    Ok(_) => Ok((true, be_port)),
    Err(err) => {
      emit_runner_log(app, &be_runner_id, &service_name, "stderr", format!("[Runner] .NET-Start fehlgeschlagen: {err}"));
      Ok((false, be_port))
    }
  }
}

pub(super) fn launch_blazor_client(
  app: &AppHandle,
  blazor_dir: &Path,
  project_name: &str,
  port: u16,
) -> Result<bool, String> {
  ensure_port_free(port);
  let runner_id = format!("runner_{port}");
  let nuget_cache = ensure_nuget_cache(app)?;
  let url_arg = format!("http://localhost:{port}");
  let service_name = format!("{project_name} (Blazor)");
  emit_runner_log(
    app,
    &runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte Blazor in {}: dotnet run --urls {url_arg}", blazor_dir.display()),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &runner_id,
    &service_name,
    blazor_dir,
    port,
    "dotnet",
    &["run", "--urls", &url_arg],
    Some(("NUGET_PACKAGES", nuget_cache)),
  ) {
    Ok(_) => Ok(true),
    Err(err) => {
      emit_runner_log(app, &runner_id, &service_name, "stderr", format!("[Runner] Blazor-Start fehlgeschlagen: {err}"));
      Ok(false)
    }
  }
}

pub(super) fn launch_maui_desktop(
  app: &AppHandle,
  maui_dir: &Path,
  windows_tfm: &str,
  project_name: &str,
  target_dir: &str,
  port: u16,
  has_dotnet_backend: bool,
) -> Result<(bool, bool), String> {
  let runner_id = format!("runner_maui_{port}");
  let nuget_cache = ensure_nuget_cache(app)?;
  let service_name = format!("{project_name} (MAUI Desktop)");
  emit_runner_log(
    app,
    &runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte .NET MAUI in {}: dotnet run -f {windows_tfm}", maui_dir.display()),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &runner_id,
    &service_name,
    maui_dir,
    0,
    "dotnet",
    &["run", "-f", windows_tfm],
    Some(("NUGET_PACKAGES", nuget_cache)),
  ) {
    Ok(_) => {
      if !has_dotnet_backend {
        emit_progress(
          app,
          project_name,
          target_dir,
          port,
          100,
          "MAUI Desktop gestartet",
          "Die native .NET MAUI Desktop-App wurde in einem eigenen Windows-Fenster gestartet.",
          true,
          None,
        );
        return Ok((true, true));
      }
      Ok((true, false))
    }
    Err(err) => {
      emit_runner_log(app, &runner_id, &service_name, "stderr", format!("[Runner] MAUI-Start fehlgeschlagen: {err}"));
      Ok((false, false))
    }
  }
}
