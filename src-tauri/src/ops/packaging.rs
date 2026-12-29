use super::{run_command_in, LocalCmdResult};
use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildLogEvent {
  pub stream: String,
  pub line: String,
  pub done: bool,
  pub success: Option<bool>,
}

#[tauri::command]
pub fn generate_docker_compose(
  target_dir: String,
  preset: String,
  project_name: String,
  api_port: u16,
  frontend_port: u16,
) -> Result<String, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
  }

  let safe_slug: String = project_name
    .to_lowercase()
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
    .collect();
  let slug = if safe_slug.trim_matches('-').is_empty() {
    "dbstudio-app".to_string()
  } else {
    safe_slug.trim_matches('-').to_string()
  };

  let db_block = match preset.as_str() {
    "postgres-fullstack" => format!(
      "  db:\n    image: postgres:16-alpine\n    container_name: {slug}-postgres\n    environment:\n      POSTGRES_DB: {slug}\n      POSTGRES_USER: dbstudio\n      POSTGRES_PASSWORD: dbstudio_secret\n    ports:\n      - \"5432:5432\"\n    volumes:\n      - pgdata:/var/lib/postgresql/data\n    restart: unless-stopped\n"
    ),
    "mysql-fullstack" => format!(
      "  db:\n    image: mysql:8.4\n    container_name: {slug}-mysql\n    environment:\n      MYSQL_DATABASE: {slug}\n      MYSQL_USER: dbstudio\n      MYSQL_PASSWORD: dbstudio_secret\n      MYSQL_ROOT_PASSWORD: root_secret\n    ports:\n      - \"3306:3306\"\n    volumes:\n      - mysqldata:/var/lib/mysql\n    restart: unless-stopped\n"
    ),
    _ => String::new(),
  };

  let volumes_block = match preset.as_str() {
    "postgres-fullstack" => "\nvolumes:\n  pgdata:\n",
    "mysql-fullstack" => "\nvolumes:\n  mysqldata:\n",
    _ => "",
  };

  let depends_on = if db_block.is_empty() {
    ""
  } else {
    "    depends_on:\n      - db\n"
  };

  let frontend_block = if preset == "api-only" {
    String::new()
  } else {
    format!(
      "\n  frontend:\n    image: node:22-alpine\n    container_name: {slug}-frontend\n    working_dir: /app\n    volumes:\n      - ./:/app\n    command: sh -c \"npm install && npm run dev -- --host 0.0.0.0 --port {frontend_port}\"\n    ports:\n      - \"{frontend_port}:{frontend_port}\"\n    depends_on:\n      - api\n    restart: unless-stopped\n"
    )
  };

  let yaml = format!(
    "# Generiert von DB Studio Pro (Preset: {preset})\nservices:\n{db_block}  api:\n    image: node:22-alpine\n    container_name: {slug}-api\n    working_dir: /app\n    volumes:\n      - ./:/app\n    command: sh -c \"npm install && npm run dev\"\n    ports:\n      - \"{api_port}:{api_port}\"\n{depends_on}    restart: unless-stopped\n{frontend_block}{volumes_block}"
  );

  let compose_path = dir.join("docker-compose.yml");
  fs::write(&compose_path, yaml)
    .map_err(|e| format!("docker-compose.yml konnte nicht geschrieben werden: {e}"))?;
  Ok(compose_path.to_string_lossy().to_string())
}

fn copy_icon_dir_files(src: &Path, dst: &Path) -> Result<usize, String> {
  if !dst.exists() {
    fs::create_dir_all(dst).map_err(|e| format!("Konnte Ziel-Icon-Ordner nicht anlegen: {e}"))?;
  }
  let mut count = 0usize;
  let entries = fs::read_dir(src).map_err(|e| format!("Konnte Quell-Icons nicht lesen: {e}"))?;
  for entry in entries.flatten() {
    let path = entry.path();
    if path.is_file() {
      if let Some(name) = path.file_name() {
        if fs::copy(&path, dst.join(name)).is_ok() {
          count += 1;
        }
      }
    }
  }
  Ok(count)
}

#[tauri::command]
pub fn sync_tauri_icons_to_project(
  app: AppHandle,
  target_dir: String,
  custom_icon_path: Option<String>,
) -> Result<usize, String> {
  let root = PathBuf::from(&target_dir);
  let target_icons_dir = if root.join("src-tauri").exists() {
    root.join("src-tauri").join("icons")
  } else if root.join("frontend").join("src-tauri").exists() {
    root.join("frontend").join("src-tauri").join("icons")
  } else {
    root.join("src-tauri").join("icons")
  };

  if let Some(custom) = custom_icon_path.filter(|s| !s.trim().is_empty()) {
    let src = PathBuf::from(custom.trim());
    if !src.exists() {
      return Err(format!("Ausgewähltes Icon existiert nicht: {custom}"));
    }
    if src.is_dir() {
      return copy_icon_dir_files(&src, &target_icons_dir);
    }
    if !target_icons_dir.exists() {
      fs::create_dir_all(&target_icons_dir)
        .map_err(|e| format!("Konnte Icon-Ordner nicht anlegen: {e}"))?;
    }
    let ext = src
      .extension()
      .and_then(|e| e.to_str())
      .unwrap_or("png")
      .to_lowercase();
    let dst_name = if ext == "ico" { "icon.ico" } else { "icon.png" };
    fs::copy(&src, target_icons_dir.join(dst_name))
      .map_err(|e| format!("Icon konnte nicht kopiert werden: {e}"))?;
    return Ok(1);
  }

  let mut candidates: Vec<PathBuf> = Vec::new();
  if let Ok(res_dir) = app.path().resource_dir() {
    candidates.push(res_dir.join("icons"));
  }
  candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("icons"));

  for src in candidates {
    if src.exists() && src.is_dir() {
      return copy_icon_dir_files(&src, &target_icons_dir);
    }
  }

  // Fallback: direkt eingebettete Standard-Icons ins Zielverzeichnis schreiben (funktioniert auch im installierten Release-Bundle)
  if !target_icons_dir.exists() {
    fs::create_dir_all(&target_icons_dir)
      .map_err(|e| format!("Konnte Icon-Ordner nicht anlegen: {e}"))?;
  }
  let embedded: [(&str, &[u8]); 5] = [
    ("32x32.png", include_bytes!("../../icons/32x32.png")),
    ("128x128.png", include_bytes!("../../icons/128x128.png")),
    ("128x128@2x.png", include_bytes!("../../icons/128x128@2x.png")),
    ("icon.icns", include_bytes!("../../icons/icon.icns")),
    ("icon.ico", include_bytes!("../../icons/icon.ico")),
  ];
  for (name, bytes) in embedded {
    let dst = target_icons_dir.join(name);
    if !dst.exists() {
      fs::write(&dst, bytes).map_err(|e| format!("Konnte {name} nicht schreiben: {e}"))?;
    }
  }
  Ok(embedded.len())
}

#[tauri::command]
pub fn run_docker_compose(target_dir: String, action: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  let args: Vec<&str> = match action.as_str() {
    "up" => vec!["compose", "up", "-d"],
    "down" => vec!["compose", "down"],
    "ps" => vec!["compose", "ps"],
    _ => return Err(format!("Unbekannte Docker-Aktion: {action}")),
  };
  run_command_in(&dir, "docker", &args)
}

#[tauri::command]
pub async fn build_local_tauri_app(app: AppHandle, target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Err(format!("Zielordner existiert nicht: {target_dir}"));
  }

  fn resolve_tauri_project_dir(root: &Path) -> Option<PathBuf> {
    if root.join("src-tauri").join("Cargo.toml").is_file() {
      return Some(root.to_path_buf());
    }
    for sub_name in ["Frontend", "AngularFrontend", "frontend"] {
      let candidate = root.join(sub_name);
      if candidate.join("src-tauri").join("Cargo.toml").is_file() {
        return Some(candidate);
      }
    }
    let backend_dir = root.join("Backend");
    if let Ok(entries) = fs::read_dir(&backend_dir) {
      for entry in entries.flatten() {
        let candidate = entry.path();
        if candidate.is_dir() && candidate.join("src-tauri").join("Cargo.toml").is_file() {
          return Some(candidate);
        }
      }
    }
    None
  }

  let tauri_dir = resolve_tauri_project_dir(&dir)
    .ok_or_else(|| format!("Kein Tauri-Projekt (src-tauri/Cargo.toml) in '{target_dir}' gefunden."))?;
  let pkg_json = fs::read_to_string(tauri_dir.join("package.json")).unwrap_or_default();
  let use_tauri_build_script = pkg_json.contains("\"tauri:build\"");

  // Vorherigen Build ggf. stoppen
  let reg = app.state::<crate::ops::process_manager::ProcessRegistry>();
  let _ = crate::ops::process_manager::stop_local_runner(reg, "tauri_build".to_string());

  let app_clone = app.clone();
  let dir_clone = tauri_dir;

  tauri::async_runtime::spawn_blocking(move || {
    let npm_args: Vec<&str> = if use_tauri_build_script {
      vec!["run", "tauri:build"]
    } else {
      vec!["run", "tauri", "build"]
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
      use std::os::windows::process::CommandExt;
      let mut c = Command::new("cmd");
      c.arg("/C").arg("npm").args(&npm_args).creation_flags(0x08000000);
      c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
      let mut c = Command::new("npm");
      c.args(&npm_args);
      c
    };

    let shared_cargo_target = crate::runtimes::stacks::resolve_shared_runtimes_dir(&app)
      .map(|d| d.join("tauri-desktop").join("cargo-target"))
      .ok();
    if let Some(ref ct) = shared_cargo_target {
      let _ = fs::create_dir_all(ct);
      cmd.env("CARGO_TARGET_DIR", ct);
    }

    cmd
      .current_dir(&dir_clone)
      .stdout(Stdio::piped())
      .stderr(Stdio::piped());

    let mut child = cmd
      .spawn()
      .map_err(|e| format!("Tauri-Build konnte nicht gestartet werden: {e}"))?;
    let pid = child.id();

    {
      let reg = app_clone.state::<crate::ops::process_manager::ProcessRegistry>();
      if let Ok(mut map) = reg.0.lock() {
        map.insert(
          "tauri_build".to_string(),
          crate::ops::process_manager::RunningProcessInfo {
            id: "tauri_build".to_string(),
            pid,
            project_name: "Tauri Build".to_string(),
            target_dir: dir_clone.to_string_lossy().to_string(),
            port: 0,
            command: "npm run tauri build".to_string(),
            started_at_ms: 0,
          },
        );
      }
    }

    if let Some(stdout) = child.stdout.take() {
      let app_out = app_clone.clone();
      std::thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
          let _ = app_out.emit(
            "build-log",
            BuildLogEvent {
              stream: "stdout".to_string(),
              line,
              done: false,
              success: None,
            },
          );
        }
      });
    }

    if let Some(stderr) = child.stderr.take() {
      let app_err = app_clone.clone();
      std::thread::spawn(move || {
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
          let _ = app_err.emit(
            "build-log",
            BuildLogEvent {
              stream: "stderr".to_string(),
              line,
              done: false,
              success: None,
            },
          );
        }
      });
    }

    let status = child
      .wait()
      .map_err(|e| format!("Fehler beim Warten auf Tauri-Build: {e}"))?;

    {
      let reg = app_clone.state::<crate::ops::process_manager::ProcessRegistry>();
      if let Ok(mut map) = reg.0.lock() {
        if map.get("tauri_build").map(|p| p.pid) == Some(pid) {
          map.remove("tauri_build");
        }
      }
    }

    let ok = status.success();
    let msg = if ok {
      "Tauri-Build erfolgreich abgeschlossen.".to_string()
    } else {
      format!("Tauri-Build beendet (Code: {:?}).", status.code())
    };

    let _ = app_clone.emit(
      "build-log",
      BuildLogEvent {
        stream: "stdout".to_string(),
        line: msg.clone(),
        done: true,
        success: Some(ok),
      },
    );

    Ok(LocalCmdResult {
      success: ok,
      is_repo: None,
      stdout: if ok { msg } else { String::new() },
      stderr: if ok { String::new() } else { format!("Exit-Code: {:?}", status.code()) },
    })
  })
  .await
  .map_err(|e| format!("Build-Task-Fehler: {e}"))?
}

#[tauri::command]
pub fn render_html_to_pdf(html: String, output_path: String) -> Result<String, String> {
  let out = PathBuf::from(&output_path);
  if let Some(parent) = out.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent)
        .map_err(|e| format!("Zielordner konnte nicht angelegt werden: {e}"))?;
    }
  }

  let tmp_html = std::env::temp_dir().join(format!(
    "dbsp_report_{}.html",
    std::time::SystemTime::now()
      .duration_since(std::time::UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0)
  ));
  fs::write(&tmp_html, html)
    .map_err(|e| format!("Temporäre HTML-Datei konnte nicht geschrieben werden: {e}"))?;

  let browser_candidates = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
  ];

  let browser = browser_candidates
    .iter()
    .find(|p| Path::new(p).exists())
    .copied()
    .ok_or_else(|| {
      let _ = fs::remove_file(&tmp_html);
      "Kein Headless-Browser (Microsoft Edge oder Google Chrome) für PDF-Export gefunden."
        .to_string()
    })?;

  let file_url = format!("file:///{}", tmp_html.to_string_lossy().replace('\\', "/"));
  let pdf_arg = format!("--print-to-pdf={}", out.to_string_lossy());

  let mut cmd = Command::new(browser);
  cmd.args([
    "--headless",
    "--disable-gpu",
    "--no-sandbox",
    "--print-to-pdf-no-header",
    &pdf_arg,
    &file_url,
  ]);
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x08000000);
  }

  let res = cmd.output();
  let _ = fs::remove_file(&tmp_html);

  let output = res.map_err(|e| format!("Headless-PDF-Aufruf fehlgeschlagen: {e}"))?;
  if !output.status.success() || !out.exists() {
    let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
    return Err(if err.is_empty() {
      "PDF-Datei konnte nicht erzeugt werden.".to_string()
    } else {
      err
    });
  }

  Ok(output_path)
}

fn is_junction_or_symlink(path: &Path) -> bool {
  if let Ok(meta) = fs::symlink_metadata(path) {
    if meta.file_type().is_symlink() {
      return true;
    }
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::fs::MetadataExt;
      const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
      if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
        return true;
      }
    }
  }
  false
}

fn clear_readonly(path: &Path) {
  if let Ok(meta) = fs::symlink_metadata(path) {
    let mut perms = meta.permissions();
    if perms.readonly() {
      perms.set_readonly(false);
      let _ = fs::set_permissions(path, perms);
    }
  }
}

fn remove_path_once(path: &Path) -> Result<(), String> {
  if !path.exists() && fs::symlink_metadata(path).is_err() {
    return Ok(());
  }

  // Junctions & Symlinks (z. B. node_modules / vendor / .venv) niemals rekursiv löschen,
  // damit der zentrale Shared-Runtime-Cache unberührt bleibt.
  if is_junction_or_symlink(path) {
    #[cfg(target_os = "windows")]
    {
      if fs::remove_dir(path).is_ok() || fs::remove_file(path).is_ok() {
        return Ok(());
      }
      let _ = Command::new("cmd")
        .args(["/C", "rmdir", &path.to_string_lossy()])
        .output();
      if !path.exists() && fs::symlink_metadata(path).is_err() {
        return Ok(());
      }
    }
    #[cfg(not(target_os = "windows"))]
    {
      if fs::remove_file(path).is_ok() || fs::remove_dir(path).is_ok() {
        return Ok(());
      }
    }
    return Err(format!("Symlink/Junction konnte nicht entfernt werden: {}", path.display()));
  }

  if path.is_dir() {
    let entries = fs::read_dir(path)
      .map_err(|e| format!("Ordner nicht lesbar ({}): {e}", path.display()))?;
    for entry in entries.flatten() {
      remove_path_once(&entry.path())?;
    }
    clear_readonly(path);
    fs::remove_dir(path)
      .map_err(|e| format!("Ordner konnte nicht gelöscht werden ({}): {e}", path.display()))?;
  } else {
    clear_readonly(path);
    fs::remove_file(path)
      .map_err(|e| format!("Datei konnte nicht gelöscht werden ({}): {e}", path.display()))?;
  }
  Ok(())
}

fn remove_path_resilient(path: &Path) -> Result<(), String> {
  let mut last_err = String::new();
  for attempt in 0..5 {
    match remove_path_once(path) {
      Ok(()) => return Ok(()),
      Err(err) => {
        last_err = err;
        if attempt < 4 {
          std::thread::sleep(std::time::Duration::from_millis(200));
        }
      }
    }
  }
  Err(last_err)
}

#[tauri::command]
pub fn clean_local_deploy_dir(target_dir: String) -> Result<usize, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Ok(0);
  }
  let mut removed = 0usize;
  let mut failures: Vec<String> = Vec::new();
  let entries = fs::read_dir(&dir)
    .map_err(|e| format!("Fehler beim Lesen des Zielordners: {e}"))?;

  for entry in entries.flatten() {
    let path = entry.path();
    let name = path
      .file_name()
      .and_then(|n| n.to_str())
      .unwrap_or_default();

    if name == ".git" || name.starts_with(".env") {
      continue;
    }

    match remove_path_resilient(&path) {
      Ok(()) => removed += 1,
      Err(err) => failures.push(format!("{name}: {err}")),
    }
  }

  if !failures.is_empty() {
    return Err(format!(
      "Einige Ordner/Dateien konnten nicht gelöscht werden (möglicherweise noch durch einen Prozess gesperrt): {}",
      failures.join(" | ")
    ));
  }

  Ok(removed)
}

#[cfg(test)]
mod clean_dir_tests {
  use super::*;
  use tempfile::tempdir;

  #[test]
  fn clean_local_deploy_dir_removes_both_frontend_and_backend_and_keeps_env_and_git() {
    let dir = tempdir().unwrap();
    let root = dir.path();

    fs::create_dir_all(root.join(".git")).unwrap();
    fs::write(root.join(".git").join("HEAD"), "ref: refs/heads/main").unwrap();
    fs::write(root.join(".env"), "PORT=5000").unwrap();

    fs::create_dir_all(root.join("Frontend").join("src")).unwrap();
    fs::write(root.join("Frontend").join("src").join("App.tsx"), "export {}").unwrap();

    fs::create_dir_all(root.join("TestApp.Server").join("bin").join("Debug")).unwrap();
    let readonly_file = root.join("TestApp.Server").join("bin").join("Debug").join("app.dll");
    fs::write(&readonly_file, b"binary").unwrap();
    let mut perms = fs::metadata(&readonly_file).unwrap().permissions();
    perms.set_readonly(true);
    fs::set_permissions(&readonly_file, perms).unwrap();

    let removed = clean_local_deploy_dir(root.to_string_lossy().to_string()).unwrap();
    assert_eq!(removed, 2);
    assert!(!root.join("Frontend").exists());
    assert!(!root.join("TestApp.Server").exists());
    assert!(root.join(".git").exists());
    assert!(root.join(".env").exists());
  }
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
  let target = PathBuf::from(&path);
  if !target.exists() {
    return Err(format!("Pfad existiert nicht: {path}"));
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;

    let raw = target.to_string_lossy().replace('/', "\\");
    let win_path = raw.strip_prefix(r"\\?\").unwrap_or(&raw);

    if target.is_file() {
      Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{win_path}\""))
        .spawn()
        .map_err(|e| format!("Explorer konnte nicht gestartet werden: {e}"))?;
    } else {
      Command::new("explorer.exe")
        .arg(win_path)
        .spawn()
        .map_err(|e| format!("Explorer konnte nicht gestartet werden: {e}"))?;
    }
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = open::that(&target);
  }

  Ok(())
}
