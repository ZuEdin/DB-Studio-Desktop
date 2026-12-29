use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{
  AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Size, State, WebviewUrl,
  WebviewWindow, WebviewWindowBuilder,
};

#[derive(Default)]
pub struct DetachedBootstrapStore(pub Mutex<HashMap<String, String>>);

#[derive(Default)]
pub struct SavedWindowState {
  pub is_spanning: bool,
  pub was_maximized: bool,
  pub bounds: Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>,
}

#[derive(Default)]
pub struct PreviousWindowBounds(pub Mutex<SavedWindowState>);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MonitorDescriptor {
  pub name: String,
  pub x: i32,
  pub y: i32,
  pub width: u32,
  pub height: u32,
  pub scale_factor: f64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MonitorBounds {
  pub x: i32,
  pub y: i32,
  pub width: u32,
  pub height: u32,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MonitorLayoutInfo {
  pub monitor_count: usize,
  pub is_spanning_all: bool,
  pub is_maximized: bool,
  pub monitors: Vec<MonitorDescriptor>,
  pub combined_bounds: MonitorBounds,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SpanToggleResult {
  pub monitor_count: usize,
  pub is_spanning_all: bool,
  pub is_maximized: bool,
}

fn compute_combined_bounds(monitors: &[tauri::Monitor]) -> MonitorBounds {
  if monitors.is_empty() {
    return MonitorBounds {
      x: 0,
      y: 0,
      width: 1440,
      height: 900,
    };
  }

  let mut min_x = i32::MAX;
  let mut max_right = i32::MIN;
  let mut min_y = i32::MAX;
  let mut max_bottom = i32::MIN;
  let mut overlap_top = i32::MIN;
  let mut overlap_bottom = i32::MAX;

  for m in monitors {
    let wa = m.work_area();
    let x = wa.position.x;
    let y = wa.position.y;
    let right = x + wa.size.width as i32;
    let bottom = y + wa.size.height as i32;

    min_x = min_x.min(x);
    max_right = max_right.max(right);
    min_y = min_y.min(y);
    max_bottom = max_bottom.max(bottom);
    overlap_top = overlap_top.max(y);
    overlap_bottom = overlap_bottom.min(bottom);
  }

  // When monitors are arranged side-by-side, use the shared vertical work-area
  // so the window fits cleanly above the taskbar on every screen.
  let (final_y, final_height) = if overlap_bottom > overlap_top + 200 {
    (overlap_top, (overlap_bottom - overlap_top) as u32)
  } else {
    (min_y, (max_bottom - min_y).max(480) as u32)
  };

  MonitorBounds {
    x: min_x,
    y: final_y,
    width: (max_right - min_x).max(640) as u32,
    height: final_height,
  }
}

fn is_window_spanning(window: &WebviewWindow, bounds: &MonitorBounds, monitor_count: usize) -> bool {
  if monitor_count < 2 {
    return false;
  }
  let Ok(pos) = window.outer_position() else {
    return false;
  };
  let Ok(size) = window.outer_size() else {
    return false;
  };

  let tol = 48;
  (pos.x - bounds.x).abs() <= tol
    && (pos.y - bounds.y).abs() <= tol
    && (size.width as i32 - bounds.width as i32).abs() <= tol * 2
    && (size.height as i32 - bounds.height as i32).abs() <= tol * 2
}

#[tauri::command]
pub fn exit_app(app_handle: AppHandle) {
  crate::ops::process_manager::stop_all_runners(&app_handle);
  crate::network::lan_server::stop_lan_server_internal(&app_handle);
  crate::system::sidecar::stop_sidecar_internal(&app_handle);
  for (_, w) in app_handle.webview_windows() {
    let _ = w.destroy();
  }
  app_handle.exit(0);
}

#[tauri::command]
pub fn get_monitor_info(
  window: WebviewWindow,
  prev_bounds: State<PreviousWindowBounds>,
) -> Result<MonitorLayoutInfo, String> {
  let monitors = window
    .available_monitors()
    .map_err(|e| format!("Monitore konnten nicht ermittelt werden: {e}"))?;

  let combined_bounds = compute_combined_bounds(&monitors);
  let monitor_count = monitors.len();
  let is_maximized = window.is_maximized().unwrap_or(false);
  let state_spanning = prev_bounds
    .0
    .lock()
    .map(|g| g.is_spanning)
    .unwrap_or(false);
  let is_spanning_all =
    monitor_count >= 2 && (state_spanning || is_window_spanning(&window, &combined_bounds, monitor_count));

  let descriptors = monitors
    .iter()
    .enumerate()
    .map(|(idx, m)| {
      let wa = m.work_area();
      MonitorDescriptor {
        name: m
          .name()
          .map(|n| n.to_string())
          .unwrap_or_else(|| format!("Monitor {}", idx + 1)),
        x: wa.position.x,
        y: wa.position.y,
        width: wa.size.width,
        height: wa.size.height,
        scale_factor: m.scale_factor(),
      }
    })
    .collect();

  Ok(MonitorLayoutInfo {
    monitor_count,
    is_spanning_all,
    is_maximized,
    monitors: descriptors,
    combined_bounds,
  })
}

#[tauri::command]
pub fn toggle_span_all_monitors(
  window: WebviewWindow,
  prev_bounds: State<PreviousWindowBounds>,
) -> Result<SpanToggleResult, String> {
  let monitors = window
    .available_monitors()
    .map_err(|e| format!("Monitore konnten nicht ermittelt werden: {e}"))?;

  let monitor_count = monitors.len();

  // Single monitor: standard maximize/unmaximize toggle
  if monitor_count <= 1 {
    let was_maximized = window.is_maximized().unwrap_or(false);
    if was_maximized {
      window
        .unmaximize()
        .map_err(|e| format!("Fenster konnte nicht wiederhergestellt werden: {e}"))?;
    } else {
      window
        .maximize()
        .map_err(|e| format!("Fenster konnte nicht maximiert werden: {e}"))?;
    }
    return Ok(SpanToggleResult {
      monitor_count,
      is_spanning_all: false,
      is_maximized: !was_maximized,
    });
  }

  let combined = compute_combined_bounds(&monitors);
  let state_spanning = prev_bounds
    .0
    .lock()
    .map(|g| g.is_spanning)
    .unwrap_or(false);
  let currently_spanning = state_spanning || is_window_spanning(&window, &combined, monitor_count);

  if currently_spanning {
    let saved = {
      let mut guard = prev_bounds.0.lock().map_err(|e| e.to_string())?;
      let taken = SavedWindowState {
        is_spanning: guard.is_spanning,
        was_maximized: guard.was_maximized,
        bounds: guard.bounds.take(),
      };
      guard.is_spanning = false;
      guard.was_maximized = false;
      taken
    };

    if window.is_maximized().unwrap_or(false) {
      let _ = window.unmaximize();
    }

    // Target single monitor: primary or first monitor work area
    let target_monitor = window
      .primary_monitor()
      .ok()
      .flatten()
      .or_else(|| window.current_monitor().ok().flatten())
      .or_else(|| monitors.into_iter().next());

    if let Some(mon) = target_monitor {
      let wa = mon.work_area();
      if saved.was_maximized {
        let safe_w = (wa.size.width * 3 / 4).max(1024).min(wa.size.width);
        let safe_h = (wa.size.height * 3 / 4).max(680).min(wa.size.height);
        let _ = window.set_size(Size::Physical(PhysicalSize::new(safe_w, safe_h)));
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(
          wa.position.x + ((wa.size.width - safe_w) / 2) as i32,
          wa.position.y + ((wa.size.height - safe_h) / 2) as i32,
        )));
        let _ = window.maximize();
        return Ok(SpanToggleResult {
          monitor_count,
          is_spanning_all: false,
          is_maximized: true,
        });
      }

      if let Some((old_pos, old_size)) = saved.bounds {
        let clamped_w = old_size.width.min(wa.size.width).max(1024);
        let clamped_h = old_size.height.min(wa.size.height).max(680);
        let max_x = wa.position.x + (wa.size.width as i32 - clamped_w as i32).max(0);
        let max_y = wa.position.y + (wa.size.height as i32 - clamped_h as i32).max(0);
        let clamped_x = old_pos.x.clamp(wa.position.x, max_x);
        let clamped_y = old_pos.y.clamp(wa.position.y, max_y);

        let _ = window.set_size(Size::Physical(PhysicalSize::new(clamped_w, clamped_h)));
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(clamped_x, clamped_y)));
        let _ = window.set_size(Size::Physical(PhysicalSize::new(clamped_w, clamped_h)));
      } else {
        let safe_w = (wa.size.width * 4 / 5).max(1024).min(wa.size.width);
        let safe_h = (wa.size.height * 4 / 5).max(680).min(wa.size.height);
        let _ = window.set_size(Size::Physical(PhysicalSize::new(safe_w, safe_h)));
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(
          wa.position.x + ((wa.size.width - safe_w) / 2) as i32,
          wa.position.y + ((wa.size.height - safe_h) / 2) as i32,
        )));
      }
    } else {
      let _ = window.set_size(Size::Logical(tauri::LogicalSize::new(1440.0, 900.0)));
      let _ = window.center();
    }

    Ok(SpanToggleResult {
      monitor_count,
      is_spanning_all: false,
      is_maximized: false,
    })
  } else {
    let was_maximized = window.is_maximized().unwrap_or(false);
    let current_bounds = if !was_maximized {
      match (window.outer_position(), window.outer_size()) {
        (Ok(pos), Ok(size)) => Some((pos, size)),
        _ => None,
      }
    } else {
      None
    };

    if let Ok(mut guard) = prev_bounds.0.lock() {
      guard.is_spanning = true;
      guard.was_maximized = was_maximized;
      guard.bounds = current_bounds;
    }

    if was_maximized {
      let _ = window.unmaximize();
    }

    window
      .set_position(Position::Physical(PhysicalPosition::new(
        combined.x,
        combined.y,
      )))
      .map_err(|e| format!("Fensterposition konnte nicht gesetzt werden: {e}"))?;

    window
      .set_size(Size::Physical(PhysicalSize::new(
        combined.width,
        combined.height,
      )))
      .map_err(|e| format!("Fenstergröße konnte nicht gesetzt werden: {e}"))?;

    // Re-apply position after resize in case Windows adjusted origin across DPI monitors
    let _ = window.set_position(Position::Physical(PhysicalPosition::new(
      combined.x,
      combined.y,
    )));

    Ok(SpanToggleResult {
      monitor_count,
      is_spanning_all: true,
      is_maximized: false,
    })
  }
}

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
