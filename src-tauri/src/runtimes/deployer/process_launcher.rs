use super::super::stacks::resolve_shared_runtimes_dir;
use super::emit_progress;
use super::fs_helpers::{find_all_csproj_dirs, find_all_dirs_with_file_recursive};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};

fn emit_runner_log(app: &AppHandle, runner_id: &str, service: &str, stream: &str, line: String) {
  let _ = app.emit(
    "runner-log",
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

fn port_is_listening(port: u16) -> bool {
  std::net::TcpStream::connect(("127.0.0.1", port)).is_ok()
    || std::net::TcpStream::connect(("::1", port)).is_ok()
}

fn read_csproj_content(dir: &Path) -> String {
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

fn extract_maui_windows_tfm(csproj_content: &str) -> String {
  for token in csproj_content.split(|c: char| c == ';' || c == '<' || c == '>' || c.is_whitespace()) {
    let trimmed = token.trim();
    if trimmed.starts_with("net") && trimmed.contains("-windows") {
      return trimmed.to_string();
    }
  }
  "net10.0-windows10.0.19041.0".to_string()
}

fn ensure_port_free(port: u16) {
  if crate::ops::process_manager::check_port_in_use(port) {
    let _ = crate::ops::process_manager::kill_port_process(port);
    std::thread::sleep(std::time::Duration::from_millis(250));
  }
}

/// On Windows, local PHP installations often ship `ext/php_pdo_sqlite.dll` with `pdo_sqlite`
/// commented out in `php.ini`. Detect this once and pass `-d` flags so SQLite works out of the box.
fn php_sqlite_extension_args() -> Vec<String> {
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mods_out = std::process::Command::new("php")
      .arg("-m")
      .creation_flags(CREATE_NO_WINDOW)
      .output();
    if let Ok(out) = mods_out {
      let mods = String::from_utf8_lossy(&out.stdout).to_lowercase();
      if mods.contains("pdo_sqlite") {
        return Vec::new();
      }
    }
    if let Ok(where_out) = std::process::Command::new("where")
      .arg("php")
      .creation_flags(CREATE_NO_WINDOW)
      .output()
    {
      if let Some(first_line) = String::from_utf8_lossy(&where_out.stdout).lines().next() {
        let php_path = PathBuf::from(first_line.trim());
        if let Some(php_dir) = php_path.parent() {
          let ext_dir = php_dir.join("ext");
          if ext_dir.join("php_pdo_sqlite.dll").exists() {
            let mut args = vec![
              "-d".to_string(),
              format!("extension_dir={}", ext_dir.display()),
              "-d".to_string(),
              "extension=pdo_sqlite".to_string(),
            ];
            if ext_dir.join("php_sqlite3.dll").exists() {
              args.push("-d".to_string());
              args.push("extension=sqlite3".to_string());
            }
            return args;
          }
        }
      }
    }
  }
  Vec::new()
}

/// Prepares a freshly generated Laravel project on first F5 run:
/// 1) `.env` from `.env.example`, 2) empty `database/database.sqlite` when using SQLite,
/// 3) `composer install` if `vendor/autoload.php` is missing,
/// 4) `artisan key:generate` & `artisan migrate --seed` on a fresh SQLite DB.
fn bootstrap_laravel_if_needed(
  app: &AppHandle,
  laravel_dir: &Path,
  project_name: &str,
  target_dir: &str,
  port: u16,
  php_ext_args: &[String],
) -> Result<(), String> {
  let env_path = laravel_dir.join(".env");
  let env_example = laravel_dir.join(".env.example");
  if !env_path.exists() && env_example.exists() {
    let _ = fs::copy(&env_example, &env_path);
  }

  let env_content = fs::read_to_string(&env_path).unwrap_or_default();
  let uses_sqlite = env_content.contains("DB_CONNECTION=sqlite") || !env_content.contains("DB_CONNECTION=");
  let sqlite_path = laravel_dir.join("database").join("database.sqlite");
  let mut fresh_sqlite = false;
  if uses_sqlite {
    if let Some(parent) = sqlite_path.parent() {
      let _ = fs::create_dir_all(parent);
    }
    if !sqlite_path.exists() || fs::metadata(&sqlite_path).map(|m| m.len() == 0).unwrap_or(true) {
      let _ = fs::write(&sqlite_path, b"");
      fresh_sqlite = true;
    }
  }

  let vendor_autoload = laravel_dir.join("vendor").join("autoload.php");
  if !vendor_autoload.exists() {
    emit_progress(
      app,
      project_name,
      target_dir,
      port,
      58,
      "Laravel Setup",
      "Installiere Laravel-Abhängigkeiten (composer install) – beim ersten Start dauert dies kurz...",
      false,
      None,
    );

    #[cfg(target_os = "windows")]
    let mut composer_cmd = {
      use std::os::windows::process::CommandExt;
      let mut c = std::process::Command::new("cmd");
      c.args([
        "/C",
        "composer",
        "install",
        "--no-interaction",
        "--prefer-dist",
        "--ignore-platform-req=ext-fileinfo",
      ])
      .creation_flags(0x0800_0000);
      c
    };

    #[cfg(not(target_os = "windows"))]
    let mut composer_cmd = {
      let mut c = std::process::Command::new("composer");
      c.args(["install", "--no-interaction", "--prefer-dist"]);
      c
    };

    let output = composer_cmd
      .current_dir(laravel_dir)
      .output()
      .map_err(|e| format!("Composer konnte nicht gestartet werden (ist Composer installiert?): {e}"))?;

    if !output.status.success() {
      let stderr = String::from_utf8_lossy(&output.stderr);
      let stdout = String::from_utf8_lossy(&output.stdout);
      let tail = if !stderr.trim().is_empty() { stderr } else { stdout };
      return Err(format!("Laravel 'composer install' fehlgeschlagen: {}", tail.trim()));
    }
  }

  let run_artisan = |artisan_args: &[&str]| {
    let mut cmd = std::process::Command::new("php");
    cmd.args(php_ext_args).arg("artisan").args(artisan_args).current_dir(laravel_dir);
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::process::CommandExt;
      cmd.creation_flags(0x0800_0000);
    }
    let _ = cmd.output();
  };

  let latest_env = fs::read_to_string(&env_path).unwrap_or_default();
  if latest_env.lines().any(|l| l.trim() == "APP_KEY=") {
    run_artisan(&["key:generate", "--force", "--no-interaction"]);
  }

  if fresh_sqlite {
    emit_progress(
      app,
      project_name,
      target_dir,
      port,
      62,
      "Laravel Migration",
      "Erstelle SQLite-Tabellen & Seed-Daten (php artisan migrate --seed)...",
      false,
      None,
    );
    run_artisan(&["migrate", "--seed", "--force", "--no-interaction"]);
  }

  Ok(())
}

fn find_python_executable(dir: &Path, root: &Path) -> String {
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

pub(super) fn spawn_project_runner_and_wait(
  app: &AppHandle,
  root: &Path,
  target_dir: &str,
  project_name: &str,
  port: u16,
  backend_port: u16,
  open_window: bool,
) -> Result<bool, String> {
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
    if content.contains("<UseMaui>true</UseMaui>") || dir_name.ends_with(".Maui") || dir_name.ends_with(".MauiNative") {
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
    let be_port = if has_separate_frontend { backend_port } else { port };
    ensure_port_free(be_port);
    let be_runner_id = if has_separate_frontend {
      format!("runner_be_{be_port}")
    } else {
      format!("runner_{port}")
    };
    let base_shared = resolve_shared_runtimes_dir(app)?;
    let nuget_cache = base_shared.join("dotnet-ef").join("packages");
    let _ = fs::create_dir_all(&nuget_cache);
    let url_arg = format!("http://localhost:{be_port}");
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &be_runner_id,
      &format!("{project_name} (Backend)"),
      csproj_dir,
      be_port,
      "dotnet",
      &["run", "--urls", &url_arg],
      Some(("NUGET_PACKAGES", nuget_cache.to_string_lossy().to_string())),
    )
    .is_ok()
    {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some(ref be_dir) = node_backend_dir {
    let be_port = if frontend_dir.is_some() { backend_port } else { port };
    ensure_port_free(be_port);
    let be_runner_id = if frontend_dir.is_some() {
      format!("runner_be_{be_port}")
    } else {
      format!("runner_{port}")
    };
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &be_runner_id,
      &format!("{project_name} (Backend)"),
      be_dir,
      be_port,
      "npm",
      &["run", "dev"],
      Some(("PORT", be_port.to_string())),
    )
    .is_ok()
    {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  } else if let Some(laravel_dir) = laravel_dirs.first() {
    let be_port = if frontend_dir.is_some() { backend_port } else { port };
    ensure_port_free(be_port);
    let be_runner_id = if frontend_dir.is_some() {
      format!("runner_be_{be_port}")
    } else {
      format!("runner_{port}")
    };
    let port_flag = format!("--port={be_port}");
    let php_ext_args = php_sqlite_extension_args();
    bootstrap_laravel_if_needed(app, laravel_dir, project_name, target_dir, port, &php_ext_args)?;
    let mut php_args = php_ext_args;
    php_args.extend([
      "artisan".to_string(),
      "serve".to_string(),
      "--host=127.0.0.1".to_string(),
      port_flag,
    ]);
    let php_arg_refs: Vec<&str> = php_args.iter().map(|s| s.as_str()).collect();
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &be_runner_id,
      &format!("{project_name} (Laravel)"),
      laravel_dir,
      be_port,
      "php",
      &php_arg_refs,
      None,
    )
    .is_ok()
    {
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
    let be_port = if frontend_dir.is_some() { backend_port } else { port };
    ensure_port_free(be_port);
    let be_runner_id = if frontend_dir.is_some() {
      format!("runner_be_{be_port}")
    } else {
      format!("runner_{port}")
    };
    let bind_addr = format!("127.0.0.1:{be_port}");
    let mut php_args = php_sqlite_extension_args();
    php_args.extend(["-S".to_string(), bind_addr, "index.php".to_string()]);
    let php_arg_refs: Vec<&str> = php_args.iter().map(|s| s.as_str()).collect();
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &be_runner_id,
      &format!("{project_name} (PHP)"),
      php_dir,
      be_port,
      "php",
      &php_arg_refs,
      None,
    )
    .is_ok()
    {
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
    let be_port = if frontend_dir.is_some() { backend_port } else { port };
    ensure_port_free(be_port);
    let be_runner_id = if frontend_dir.is_some() {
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
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &be_runner_id,
      &format!("{project_name} (Python)"),
      py_dir,
      be_port,
      &py_exe,
      &py_args,
      Some(("PORT", be_port_str.clone())),
    )
    .is_ok()
    {
      runner_started = true;
      if frontend_dir.is_none() {
        primary_wait_port = be_port;
      }
    }
  }

  // 2. Frontend starten (React / Vue / Angular / Vite / Tauri, Blazor WASM oder .NET MAUI Desktop)
  if let Some(ref fe_dir) = frontend_dir {
    ensure_port_free(port);
    let runner_id = format!("runner_{port}");
    let port_str = port.to_string();
    let pkg_content = fs::read_to_string(fe_dir.join("package.json")).unwrap_or_default();
    let is_tauri_proj = root.join("src-tauri").join("Cargo.toml").exists()
      || fe_dir.join("src-tauri").join("Cargo.toml").exists();
    let is_vite = pkg_content.contains("\"vite\"");
    let is_angular = pkg_content.contains("\"@angular/cli\"") || pkg_content.contains("\"@angular/core\"");
    let vite_bin_rel = "node_modules/vite/bin/vite.js";
    let has_local_vite_js =
      !is_tauri_proj && is_vite && fe_dir.join("node_modules").join("vite").join("bin").join("vite.js").is_file();
    let (fe_program, fe_args): (&str, Vec<&str>) = if is_tauri_proj && pkg_content.contains("\"tauri\"") {
      ("npm", vec!["run", "tauri", "--", "dev"])
    } else if has_local_vite_js {
      ("node", vec![vite_bin_rel, "--host", "127.0.0.1", "--port", &port_str])
    } else if is_vite {
      ("npm", vec!["run", "dev", "--", "--host", "127.0.0.1", "--port", &port_str])
    } else if is_angular && !pkg_content.contains("\"dev\"") {
      ("npm", vec!["run", "start", "--", "--port", &port_str])
    } else {
      ("npm", vec!["run", "dev"])
    };
    let cargo_env = if is_tauri_proj {
      resolve_shared_runtimes_dir(app).ok().map(|d| {
        let ct = d.join("tauri-desktop").join("cargo-target");
        let _ = fs::create_dir_all(&ct);
        ("CARGO_TARGET_DIR", ct.to_string_lossy().to_string())
      })
    } else {
      None
    };
    emit_runner_log(
      app,
      &runner_id,
      project_name,
      "stdout",
      format!("[Runner] Starte Frontend in {}: {} {}", fe_dir.display(), fe_program, fe_args.join(" ")),
    );
    match crate::ops::process_manager::spawn_managed_process(
      app,
      &runner_id,
      project_name,
      fe_dir,
      port,
      fe_program,
      &fe_args,
      cargo_env,
    ) {
      Ok(_) => {
        runner_started = true;
        primary_wait_port = port;
      }
      Err(err) => {
        emit_runner_log(app, &runner_id, project_name, "stderr", format!("[Runner] Frontend-Start fehlgeschlagen: {err}"));
      }
    }
  } else if let Some(blazor_dir) = blazor_client_dir.as_ref().filter(|_| dotnet_dir.is_none()) {
    ensure_port_free(port);
    let runner_id = format!("runner_{port}");
    let base_shared = resolve_shared_runtimes_dir(app)?;
    let nuget_cache = base_shared.join("dotnet-ef").join("packages");
    let _ = fs::create_dir_all(&nuget_cache);
    let url_arg = format!("http://localhost:{port}");
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &runner_id,
      &format!("{project_name} (Blazor)"),
      blazor_dir,
      port,
      "dotnet",
      &["run", "--urls", &url_arg],
      Some(("NUGET_PACKAGES", nuget_cache.to_string_lossy().to_string())),
    )
    .is_ok()
    {
      runner_started = true;
      primary_wait_port = port;
    }
  } else if let Some((ref maui_dir, ref windows_tfm)) = maui_app_dir {
    let runner_id = format!("runner_maui_{port}");
    let base_shared = resolve_shared_runtimes_dir(app)?;
    let nuget_cache = base_shared.join("dotnet-ef").join("packages");
    let _ = fs::create_dir_all(&nuget_cache);
    if crate::ops::process_manager::spawn_managed_process(
      app,
      &runner_id,
      &format!("{project_name} (MAUI Desktop)"),
      maui_dir,
      0,
      "dotnet",
      &["run", "-f", windows_tfm],
      Some(("NUGET_PACKAGES", nuget_cache.to_string_lossy().to_string())),
    )
    .is_ok()
    {
      runner_started = true;
      if dotnet_dir.is_none() {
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
  let max_wait_ticks: u32 = if is_slow_compile { 480 } else { 160 }; // 120s for compiled stacks, 40s for fast dev servers

  if open_window && runner_started {
    let app_wait = app.clone();
    let name_wait = project_name.to_string();
    let dir_wait = target_dir.to_string();
    std::thread::spawn(move || {
      for i in 0..max_wait_ticks {
        let pct = 70 + (((i * 25) / max_wait_ticks).min(25) as u8);
        if port_is_listening(port) {
          let (ready_phase, ready_msg) = if is_maui_desktop {
            (
              "MAUI Desktop gestartet",
              format!("Die native .NET MAUI Desktop-App wurde in einem eigenen Windows-Fenster gestartet (API-Backend: http://localhost:{port})."),
            )
          } else {
            ("Bereit", format!("Anwendung läuft auf http://localhost:{port}"))
          };
          emit_progress(
            &app_wait,
            &name_wait,
            &dir_wait,
            port,
            100,
            ready_phase,
            &ready_msg,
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
        &format!("Server hat innerhalb von {}s nicht auf dem Port geantwortet. Bitte Live-Logs prüfen.", max_wait_ticks / 4),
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
