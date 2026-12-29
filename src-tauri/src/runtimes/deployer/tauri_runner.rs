use super::super::stacks::resolve_shared_runtimes_dir;
use super::process_launcher::{emit_runner_log, ensure_port_free};
use std::fs;
use std::path::Path;
use tauri::AppHandle;

pub(super) fn is_tauri_project(root: &Path, fe_dir: &Path) -> bool {
  root.join("src-tauri").join("Cargo.toml").exists()
    || fe_dir.join("src-tauri").join("Cargo.toml").exists()
}

pub(super) fn launch_tauri_desktop(
  app: &AppHandle,
  fe_dir: &Path,
  project_name: &str,
  port: u16,
) -> bool {
  ensure_port_free(port);
  // Tauri's `generate_context!()` macro requires `frontendDist` (`../dist`) to exist at compile time.
  let dist_dir = fe_dir.join("dist");
  if !dist_dir.exists() {
    let _ = fs::create_dir_all(&dist_dir);
    let _ = fs::write(
      dist_dir.join("index.html"),
      "<!doctype html><html><body><p>Starting dev server...</p></body></html>",
    );
  }
  let runner_id = format!("runner_{port}");
  let pkg_content = fs::read_to_string(fe_dir.join("package.json")).unwrap_or_default();
  let args: Vec<&str> = if pkg_content.contains("\"tauri\"") {
    vec!["run", "tauri", "--", "dev"]
  } else {
    vec!["run", "dev"]
  };

  let cargo_env = resolve_shared_runtimes_dir(app).ok().map(|d| {
    let ct = d.join("tauri-desktop").join("cargo-target");
    let _ = fs::create_dir_all(&ct);
    ("CARGO_TARGET_DIR", ct.to_string_lossy().to_string())
  });

  let service_name = format!("{project_name} (Tauri Desktop)");
  emit_runner_log(
    app,
    &runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte Tauri Desktop in {}: npm {}", fe_dir.display(), args.join(" ")),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &runner_id,
    &service_name,
    fe_dir,
    port,
    "npm",
    &args,
    cargo_env,
  ) {
    Ok(_) => true,
    Err(err) => {
      emit_runner_log(
        app,
        &runner_id,
        &service_name,
        "stderr",
        format!("[Runner] Tauri-Start fehlgeschlagen: {err}"),
      );
      false
    }
  }
}
