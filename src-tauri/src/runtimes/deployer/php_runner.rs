use super::emit_progress;
use super::process_launcher::{emit_runner_log, ensure_port_free};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

/// On Windows, local PHP installations often ship `ext/php_pdo_sqlite.dll` with `pdo_sqlite`
/// commented out in `php.ini`. Detect this once and pass `-d` flags so SQLite works out of the box.
pub(super) fn php_sqlite_extension_args() -> Vec<String> {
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
    if let Ok(out) = cmd.output() {
      if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let stdout = String::from_utf8_lossy(&out.stdout);
        let msg = if !stderr.trim().is_empty() { stderr.trim() } else { stdout.trim() };
        emit_runner_log(
          app,
          "laravel_bootstrap",
          &format!("{project_name} (Laravel)"),
          "stderr",
          format!("[Runner] artisan {} Warnung: {msg}", artisan_args.join(" ")),
        );
      }
    }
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

pub(super) fn launch_laravel_backend(
  app: &AppHandle,
  laravel_dir: &Path,
  project_name: &str,
  target_dir: &str,
  port: u16,
  backend_port: u16,
  has_frontend: bool,
) -> Result<(bool, u16), String> {
  let be_port = if has_frontend { backend_port } else { port };
  ensure_port_free(be_port);
  let be_runner_id = if has_frontend {
    format!("runner_be_{be_port}")
  } else {
    format!("runner_{port}")
  };

  let php_ext_args = php_sqlite_extension_args();
  bootstrap_laravel_if_needed(app, laravel_dir, project_name, target_dir, port, &php_ext_args)?;

  let bind_addr = format!("127.0.0.1:{be_port}");
  let public_dir = laravel_dir.join("public");
  let run_dir = if public_dir.is_dir() {
    public_dir.clone()
  } else {
    laravel_dir.to_path_buf()
  };

  let laravel_router = laravel_dir
    .join("vendor")
    .join("laravel")
    .join("framework")
    .join("src")
    .join("Illuminate")
    .join("Foundation")
    .join("resources")
    .join("server.php");
  let router_arg = if laravel_router.is_file() {
    laravel_router.to_string_lossy().to_string()
  } else if public_dir.join("index.php").is_file() {
    public_dir.join("index.php").to_string_lossy().to_string()
  } else {
    "index.php".to_string()
  };

  // Run `php -S` directly from `public/` (matching `php artisan serve`, because Laravel 12's
  // `server.php` uses `getcwd() . '/index.php'`) so `-d extension=pdo_sqlite` flags are preserved.
  let mut php_args = php_ext_args;
  php_args.extend([
    "-S".to_string(),
    bind_addr,
    "-t".to_string(),
    run_dir.to_string_lossy().to_string(),
    router_arg,
  ]);
  let php_arg_refs: Vec<&str> = php_args.iter().map(|s| s.as_str()).collect();
  let service_name = format!("{project_name} (Laravel)");
  emit_runner_log(
    app,
    &be_runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte Laravel in {}: php {}", run_dir.display(), php_args.join(" ")),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &be_runner_id,
    &service_name,
    &run_dir,
    be_port,
    "php",
    &php_arg_refs,
    None,
  ) {
    Ok(_) => Ok((true, be_port)),
    Err(err) => {
      emit_runner_log(app, &be_runner_id, &service_name, "stderr", format!("[Runner] Laravel-Start fehlgeschlagen: {err}"));
      Ok((false, be_port))
    }
  }
}

pub(super) fn launch_php_backend(
  app: &AppHandle,
  php_dir: &Path,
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

  let bind_addr = format!("127.0.0.1:{be_port}");
  let mut php_args = php_sqlite_extension_args();
  php_args.extend(["-S".to_string(), bind_addr, "index.php".to_string()]);
  let php_arg_refs: Vec<&str> = php_args.iter().map(|s| s.as_str()).collect();
  let service_name = format!("{project_name} (PHP)");
  emit_runner_log(
    app,
    &be_runner_id,
    &service_name,
    "stdout",
    format!("[Runner] Starte PHP in {}: php {}", php_dir.display(), php_args.join(" ")),
  );
  match crate::ops::process_manager::spawn_managed_process(
    app,
    &be_runner_id,
    &service_name,
    php_dir,
    be_port,
    "php",
    &php_arg_refs,
    None,
  ) {
    Ok(_) => (true, be_port),
    Err(err) => {
      emit_runner_log(app, &be_runner_id, &service_name, "stderr", format!("[Runner] PHP-Start fehlgeschlagen: {err}"));
      (false, be_port)
    }
  }
}
