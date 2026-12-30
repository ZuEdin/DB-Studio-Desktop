use crate::ops::{run_command_in, LocalCmdResult};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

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
    cmd.creation_flags(0x0800_0000);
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
