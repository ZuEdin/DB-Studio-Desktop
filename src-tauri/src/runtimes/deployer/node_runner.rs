use super::process_launcher::{emit_runner_log, ensure_port_free};
use std::fs;
use std::path::Path;
use tauri::AppHandle;

pub(super) fn launch_node_backend(
  app: &AppHandle,
  be_dir: &Path,
  project_name: &str,
  port: u16,
  backend_port: u16,
  has_frontend: bool,
) -> (bool, u16) {
  let be_port = if has_frontend { backend_port } else { port };
  ensure_port_free(be_port);
  let be_runner_id = if has_frontend {
    format!("runner_be_{be_port}")
  } else {
    format!("runner_{port}")
  };
  let service_name = format!("{project_name} (Backend)");
  emit_runner_log(
    app,
    &be_runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte Node-Backend in {}: npm run dev (PORT={be_port})", be_dir.display()),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &be_runner_id,
    &service_name,
    be_dir,
    be_port,
    "npm",
    &["run", "dev"],
    Some(("PORT", be_port.to_string())),
  ) {
    Ok(_) => (true, be_port),
    Err(err) => {
      emit_runner_log(app, &be_runner_id, &service_name, "stderr", format!("[Runner] Node-Backend-Start fehlgeschlagen: {err}"));
      (false, be_port)
    }
  }
}

pub(super) fn launch_web_frontend_dev_server(
  app: &AppHandle,
  fe_dir: &Path,
  project_name: &str,
  port: u16,
) -> bool {
  ensure_port_free(port);
  let runner_id = format!("runner_{port}");
  let port_str = port.to_string();
  let pkg_content = fs::read_to_string(fe_dir.join("package.json")).unwrap_or_default();
  let is_vite = pkg_content.contains("\"vite\"");
  let is_angular = pkg_content.contains("\"@angular/cli\"") || pkg_content.contains("\"@angular/core\"");
  let vite_bin_rel = "node_modules/vite/bin/vite.js";
  let has_local_vite_js =
    is_vite && fe_dir.join("node_modules").join("vite").join("bin").join("vite.js").is_file();

  let (fe_program, fe_args): (&str, Vec<&str>) = if has_local_vite_js {
    ("node", vec![vite_bin_rel, "--host", "0.0.0.0", "--port", &port_str])
  } else if is_vite {
    ("npm", vec!["run", "dev", "--", "--host", "0.0.0.0", "--port", &port_str])
  } else if is_angular && !pkg_content.contains("\"dev\"") {
    ("npm", vec!["run", "start", "--", "--port", &port_str])
  } else {
    ("npm", vec!["run", "dev"])
  };

  emit_runner_log(
    app,
    &runner_id,
    project_name,
    "stdout",
    format!("[Runner] Starte Web-Frontend in {}: {} {}", fe_dir.display(), fe_program, fe_args.join(" ")),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &runner_id,
    project_name,
    fe_dir,
    port,
    fe_program,
    &fe_args,
    None,
  ) {
    Ok(_) => true,
    Err(err) => {
      emit_runner_log(app, &runner_id, project_name, "stderr", format!("[Runner] Frontend-Start fehlgeschlagen: {err}"));
      false
    }
  }
}
