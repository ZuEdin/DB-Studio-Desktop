use super::types::DetachedBootstrapStore;
use std::path::PathBuf;
use tauri::{
  AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Size, State, WebviewUrl,
  WebviewWindow, WebviewWindowBuilder,
};

#[tauri::command]
pub async fn close_current_window(window: WebviewWindow) {
  let _ = window.close();
}

#[tauri::command]
pub fn get_detached_bootstrap(
  token: String,
  store: State<DetachedBootstrapStore>,
) -> Option<String> {
  store
    .0
    .lock()
    .ok()
    .and_then(|map| map.get(&token).cloned())
}

#[tauri::command]
pub async fn open_detached_window(
  app_handle: AppHandle,
  window: WebviewWindow,
  bootstrap_store: State<'_, DetachedBootstrapStore>,
  window_label: String,
  title: String,
  url_hash: String,
  bootstrap_token: Option<String>,
  bootstrap_json: Option<String>,
) -> Result<(), String> {
  if let (Some(tok), Some(json)) = (bootstrap_token, bootstrap_json) {
    if let Ok(mut map) = bootstrap_store.0.lock() {
      map.insert(tok, json);
    }
  }

  // Sanitize label to Tauri-allowed characters [a-zA-Z0-9_-]
  let safe_label: String = window_label
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
    .collect();

  if let Some(existing) = app_handle.get_webview_window(&safe_label) {
    let _ = existing.unminimize();
    let _ = existing.set_focus();
    return Ok(());
  }

  let normalized_hash = if url_hash.starts_with('#') {
    url_hash
  } else {
    format!("#{url_hash}")
  };

  // Load index.html cleanly without '#' in PathBuf, and set hash via initialization_script
  let webview_url = WebviewUrl::App(PathBuf::from("index.html"));
  let hash_json = serde_json::to_string(&normalized_hash).unwrap_or_else(|_| "\"#/detached\"".to_string());
  let init_script = format!(
    "if (!window.location.hash || !window.location.hash.startsWith('#/detached')) {{ window.location.hash = {hash_json}; }}"
  );

  let monitors = window.available_monitors().unwrap_or_default();
  let current_pos = window
    .current_monitor()
    .ok()
    .flatten()
    .map(|m| (m.position().x, m.position().y));

  // If 2+ monitors exist, prefer opening on the OTHER monitor
  let secondary_monitor = if monitors.len() >= 2 {
    monitors.iter().find(|m| {
      let mp = (m.position().x, m.position().y);
      Some(mp) != current_pos
    })
  } else {
    None
  };

  let new_win = WebviewWindowBuilder::new(&app_handle, &safe_label, webview_url)
    .title(&title)
    .initialization_script(&init_script)
    .inner_size(1240.0, 820.0)
    .min_inner_size(760.0, 520.0)
    .resizable(true)
    .build()
    .map_err(|e| format!("Eigenes Fenster konnte nicht geöffnet werden: {e}"))?;

  if let Some(mon) = secondary_monitor {
    let wa = mon.work_area();
    let _ = new_win.set_position(Position::Physical(PhysicalPosition::new(
      wa.position.x,
      wa.position.y,
    )));
    let _ = new_win.set_size(Size::Physical(PhysicalSize::new(
      wa.size.width.min(1400).max(900),
      wa.size.height.min(960).max(640),
    )));
    let _ = new_win.maximize();
  } else {
    let _ = new_win.center();
  }

  let _ = new_win.set_focus();
  Ok(())
}

#[tauri::command]
pub fn toggle_current_window_devtools(window: WebviewWindow) -> bool {
  if window.is_devtools_open() {
    window.close_devtools();
    false
  } else {
    window.open_devtools();
    true
  }
}

#[tauri::command]
pub async fn open_js_console_window(
  app_handle: AppHandle,
  title: String,
  hash_route: String,
) -> Result<(), String> {
  let label = "runner-js-console";
  if let Some(existing) = app_handle.get_webview_window(label) {
    let _ = existing.unminimize();
    let _ = existing.show();
    let _ = existing.set_focus();
    return Ok(());
  }

  let normalized_hash = if hash_route.starts_with('#') {
    hash_route
  } else {
    format!("#{hash_route}")
  };
  // Load index.html cleanly without '#' or '?' in PathBuf (Windows WebView2 encodes them otherwise)
  let webview_url = WebviewUrl::App(PathBuf::from("index.html"));
  let hash_json = serde_json::to_string(&normalized_hash)
    .unwrap_or_else(|_| "\"#/runner-console\"".to_string());
  let init_script = format!(
    "if (!window.location.hash || !window.location.hash.startsWith('#/runner-console')) {{ window.location.hash = {hash_json}; }}"
  );

  let new_win = WebviewWindowBuilder::new(&app_handle, label, webview_url)
    .title(&title)
    .initialization_script(&init_script)
    .inner_size(920.0, 560.0)
    .min_inner_size(640.0, 360.0)
    .resizable(true)
    .build()
    .map_err(|e| format!("JS-Fehlerkonsole konnte nicht geöffnet werden: {e}"))?;

  let _ = new_win.center();
  let _ = new_win.set_focus();
  Ok(())
}
