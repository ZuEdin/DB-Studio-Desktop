use super::{run_command_in, LocalCmdResult};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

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

  Err("Keine Quell-Icons im App-Bundle gefunden.".to_string())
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
pub fn build_local_tauri_app(target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  run_command_in(&dir, "npm", &["run", "tauri", "build"])
}

#[tauri::command]
pub fn clean_local_deploy_dir(target_dir: String) -> Result<usize, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Ok(0);
  }
  let mut removed = 0usize;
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

    if name == "node_modules" {
      #[cfg(target_os = "windows")]
      {
        let _ = Command::new("cmd")
          .args(["/C", "rmdir", &path.to_string_lossy()])
          .output();
      }
      #[cfg(not(target_os = "windows"))]
      {
        let _ = fs::remove_file(&path);
      }
      removed += 1;
      continue;
    }

    if path.is_dir() {
      if fs::remove_dir_all(&path).is_ok() {
        removed += 1;
      }
    } else if fs::remove_file(&path).is_ok() {
      removed += 1;
    }
  }

  Ok(removed)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
  let target = PathBuf::from(&path);
  if !target.exists() {
    return Err(format!("Pfad existiert nicht: {path}"));
  }

  #[cfg(target_os = "windows")]
  {
    if target.is_file() {
      Command::new("explorer.exe")
        .arg(format!("/select,{}", target.display()))
        .spawn()
        .map_err(|e| format!("Explorer konnte nicht gestartet werden: {e}"))?;
    } else {
      Command::new("explorer.exe")
        .arg(target)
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
