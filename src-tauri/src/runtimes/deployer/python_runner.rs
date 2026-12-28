use super::emit_progress;
use super::process_launcher::{emit_runner_log, ensure_port_free};
use std::fs;
use std::path::Path;
use tauri::AppHandle;

pub(super) fn find_python_executable(dir: &Path, root: &Path) -> String {
  for base in [dir, root] {
    #[cfg(windows)]
    let venv_py = base.join(".venv").join("Scripts").join("python.exe");
    #[cfg(not(windows))]
    let venv_py = base.join(".venv").join("bin").join("python");
    if venv_py.is_file() {
      return venv_py.to_string_lossy().to_string();
    }
  }
  if cfg!(windows) {
    "python".to_string()
  } else {
    "python3".to_string()
  }
}

/// Prepares a local `.venv` and installs `requirements.txt` on first F5 run for Python backends.
fn bootstrap_python_if_needed(
  app: &AppHandle,
  py_dir: &Path,
  root: &Path,
  project_name: &str,
  target_dir: &str,
  port: u16,
) -> String {
  let req_path = if py_dir.join("requirements.txt").is_file() {
    Some(py_dir.join("requirements.txt"))
  } else if root.join("requirements.txt").is_file() {
    Some(root.join("requirements.txt"))
  } else {
    None
  };

  let existing = find_python_executable(py_dir, root);
  if existing.contains(".venv") || req_path.is_none() {
    return existing;
  }

  let venv_dir = py_dir.join(".venv");
  emit_progress(
    app,
    project_name,
    target_dir,
    port,
    58,
    "Python Setup",
    "Erstelle Python-Umgebung (.venv) & installiere requirements.txt...",
    false,
    None,
  );

  let sys_py = if cfg!(windows) { "python" } else { "python3" };
  let mut venv_cmd = std::process::Command::new(sys_py);
  venv_cmd.args(["-m", "venv"]).arg(&venv_dir).current_dir(py_dir);
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    venv_cmd.creation_flags(0x0800_0000);
  }
  if venv_cmd.output().map(|o| o.status.success()).unwrap_or(false) {
    let venv_py = find_python_executable(py_dir, root);
    if let Some(req) = req_path {
      let mut pip_cmd = std::process::Command::new(&venv_py);
      pip_cmd
        .args(["-m", "pip", "install", "-q", "-r"])
        .arg(&req)
        .current_dir(py_dir);
      #[cfg(target_os = "windows")]
      {
        use std::os::windows::process::CommandExt;
        pip_cmd.creation_flags(0x0800_0000);
      }
      let _ = pip_cmd.output();
    }
    return venv_py;
  }

  existing
}

pub(super) fn launch_python_backend(
  app: &AppHandle,
  py_dir: &Path,
  root: &Path,
  entry_file: &str,
  project_name: &str,
  target_dir: &str,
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

  let py_exe = bootstrap_python_if_needed(app, py_dir, root, project_name, target_dir, port);
  let entry_src = fs::read_to_string(py_dir.join(entry_file)).unwrap_or_default();
  let req_src = fs::read_to_string(py_dir.join("requirements.txt"))
    .or_else(|_| fs::read_to_string(root.join("requirements.txt")))
    .unwrap_or_default();
  let is_uvicorn = entry_src.contains("FastAPI(")
    || entry_src.contains("uvicorn")
    || req_src.contains("uvicorn")
    || req_src.contains("fastapi");
  let be_port_str = be_port.to_string();
  let app_target = if entry_file == "app.py" { "app:app" } else { "main:app" };
  let runserver_bind = format!("127.0.0.1:{be_port}");
  let py_args: Vec<&str> = if is_uvicorn {
    vec!["-m", "uvicorn", app_target, "--host", "127.0.0.1", "--port", &be_port_str, "--reload"]
  } else if entry_file == "manage.py" {
    vec!["manage.py", "runserver", &runserver_bind]
  } else {
    vec![entry_file]
  };

  let service_name = format!("{project_name} (Python)");
  emit_runner_log(
    app,
    &be_runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte Python in {}: {} {}", py_dir.display(), py_exe, py_args.join(" ")),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &be_runner_id,
    &service_name,
    py_dir,
    be_port,
    &py_exe,
    &py_args,
    Some(("PORT", be_port_str.clone())),
  ) {
    Ok(_) => (true, be_port),
    Err(err) => {
      emit_runner_log(app, &be_runner_id, &service_name, "stderr", format!("[Runner] Python-Start fehlgeschlagen: {err}"));
      (false, be_port)
    }
  }
}
