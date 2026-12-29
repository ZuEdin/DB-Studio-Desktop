use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployDirInspection {
  pub exists: bool,
  pub is_empty: bool,
  pub detected_stack: Option<String>,
}

pub fn focus_runner_window_if_open_impl(app: &AppHandle) -> bool {
  if let Some(existing) = app.get_webview_window("dbstudio_local_runner") {
    let _ = existing.unminimize();
    let _ = existing.show();
    let _ = existing.set_focus();
    return true;
  }
  false
}

fn detect_existing_stack_shallow(root: &Path) -> Option<String> {
  if root.join("src-tauri").join("Cargo.toml").exists()
    || root.join("TauriApp").join("src-tauri").join("Cargo.toml").exists()
  {
    return Some("tauri".to_string());
  }
  if let Ok(entries) = fs::read_dir(root) {
    for entry in entries.flatten() {
      let path = entry.path();
      if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
        if name.ends_with(".sln") || name.ends_with(".csproj") {
          return Some("dotnet".to_string());
        }
        if name == "artisan" {
          return Some("laravel".to_string());
        }
        if name == "index.php" {
          return Some("php".to_string());
        }
        if name == "main.py" || name == "app.py" || name == "manage.py" {
          return Some("python".to_string());
        }
      }
      if path.is_dir() {
        let dir_name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        if dir_name.ends_with(".Server") || dir_name.ends_with(".Client") || dir_name.ends_with(".Maui") {
          return Some("dotnet".to_string());
        }
        if path.join("artisan").exists() {
          return Some("laravel".to_string());
        }
        if dir_name.eq_ignore_ascii_case("Backend") {
          if let Ok(sub) = fs::read_dir(&path) {
            for s in sub.flatten() {
              let sp = s.path();
              if sp.join("artisan").exists() {
                return Some("laravel".to_string());
              }
              if sp.join("index.php").exists() || sp.join("public").join("index.php").exists() {
                return Some("php".to_string());
              }
              if sp.join("main.py").exists() || sp.join("app.py").exists() {
                return Some("python".to_string());
              }
              if sp.join("package.json").exists() {
                return Some("nodejs".to_string());
              }
            }
          }
        }
      }
    }
  }
  None
}

pub fn inspect_deploy_dir_state_impl(target_dir: &str) -> DeployDirInspection {
  let path = PathBuf::from(target_dir.trim());
  if !path.is_dir() {
    return DeployDirInspection {
      exists: false,
      is_empty: true,
      detected_stack: None,
    };
  }
  let mut has_entries = false;
  if let Ok(mut rd) = fs::read_dir(&path) {
    if rd.next().is_some() {
      has_entries = true;
    }
  }
  DeployDirInspection {
    exists: true,
    is_empty: !has_entries,
    detected_stack: if has_entries {
      detect_existing_stack_shallow(&path)
    } else {
      None
    },
  }
}

pub(super) fn url_encode_basic(s: &str) -> String {
  s.replace('%', "%25")
    .replace(' ', "%20")
    .replace('#', "%23")
    .replace('&', "%26")
    .replace('=', "%3D")
    .replace('?', "%3F")
    .replace('\\', "%5C")
    .replace(':', "%3A")
}

pub(super) fn open_runner_window_impl(app: AppHandle, title: String, url: String) -> Result<(), String> {
  let label = "dbstudio_local_runner";
  if let Some(existing) = app.get_webview_window(label) {
    let _ = existing.set_title(&title);
    let _ = existing.unminimize();
    let _ = existing.set_focus();
    if url.starts_with("http://") || url.starts_with("https://") {
      let parsed_url: tauri::Url = url
        .parse()
        .map_err(|e| format!("Ungültige URL ({url}): {e}"))?;
      let _ = existing.navigate(parsed_url);
    }
    return Ok(());
  }

  let webview_url = if url.starts_with("http://") || url.starts_with("https://") {
    let parsed_url: tauri::Url = url
      .parse()
      .map_err(|e| format!("Ungültige URL ({url}): {e}"))?;
    WebviewUrl::External(parsed_url)
  } else {
    WebviewUrl::App(PathBuf::from(url))
  };

  WebviewWindowBuilder::new(&app, label, webview_url)
    .title(&title)
    .inner_size(1320.0, 860.0)
    .min_inner_size(800.0, 560.0)
    .resizable(true)
    .build()
    .map_err(|e| format!("Konnte Runner-Fenster nicht öffnen: {e}"))?;

  Ok(())
}
