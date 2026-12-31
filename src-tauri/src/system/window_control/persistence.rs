use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{
  AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Size, WebviewWindow,
};

const WINDOW_STATE_FILE: &str = "window-state.json";
const MIN_WIDTH: u32 = 1024;
const MIN_HEIGHT: u32 = 680;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PersistedMainWindowState {
  pub x: i32,
  pub y: i32,
  pub width: u32,
  pub height: u32,
  pub maximized: bool,
  #[serde(default)]
  pub monitor_name: Option<String>,
}

/// In-memory cache of the last known valid (non-minimized, non-maximized) window geometry.
#[derive(Default)]
pub struct MainWindowStateCache(pub Mutex<Option<PersistedMainWindowState>>);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WorkAreaRect {
  pub x: i32,
  pub y: i32,
  pub width: u32,
  pub height: u32,
}

fn state_file_path(app: &AppHandle) -> Option<PathBuf> {
  app
    .path()
    .app_config_dir()
    .ok()
    .map(|dir| dir.join(WINDOW_STATE_FILE))
}

fn write_state_atomic(path: &PathBuf, state: &PersistedMainWindowState) {
  if let Some(parent) = path.parent() {
    let _ = fs::create_dir_all(parent);
  }
  let Ok(json) = serde_json::to_string_pretty(state) else {
    return;
  };
  let tmp_path = path.with_extension("json.tmp");
  if fs::write(&tmp_path, json).is_ok() {
    if fs::rename(&tmp_path, path).is_err() {
      let _ = fs::remove_file(path);
      let _ = fs::rename(&tmp_path, path);
    }
  }
}

fn read_state_from_disk(app: &AppHandle) -> Option<PersistedMainWindowState> {
  let path = state_file_path(app)?;
  let raw = fs::read_to_string(path).ok()?;
  serde_json::from_str::<PersistedMainWindowState>(&raw).ok()
}

/// Clamps a saved window state to the best matching available monitor work area.
/// Keeps the window on its last monitor if still attached, otherwise falls back
/// to the primary (or first) monitor so the window never opens off-screen.
pub fn resolve_visible_bounds(
  saved: &PersistedMainWindowState,
  monitors: &[(Option<String>, WorkAreaRect)],
  primary_idx: usize,
) -> PersistedMainWindowState {
  if monitors.is_empty() {
    return PersistedMainWindowState {
      x: saved.x.max(0),
      y: saved.y.max(0),
      width: saved.width.max(MIN_WIDTH),
      height: saved.height.max(MIN_HEIGHT),
      maximized: saved.maximized,
      monitor_name: saved.monitor_name.clone(),
    };
  }

  let center_x = saved.x.saturating_add((saved.width / 2) as i32);
  let center_y = saved.y.saturating_add((saved.height / 2) as i32);

  // 1. Prefer monitor containing the saved window center
  let matched_idx = monitors
    .iter()
    .position(|(_, wa)| {
      center_x >= wa.x
        && center_x < wa.x.saturating_add(wa.width as i32)
        && center_y >= wa.y
        && center_y < wa.y.saturating_add(wa.height as i32)
    })
    // 2. Otherwise prefer monitor whose name matches (if monitors were rearranged)
    .or_else(|| {
      saved.monitor_name.as_ref().and_then(|name| {
        monitors
          .iter()
          .position(|(m_name, _)| m_name.as_deref() == Some(name.as_str()))
      })
    })
    // 3. Fallback to primary monitor
    .unwrap_or_else(|| primary_idx.min(monitors.len() - 1));

  let (target_name, wa) = &monitors[matched_idx];

  let clamped_w = saved.width.clamp(MIN_WIDTH.min(wa.width), wa.width.max(1));
  let clamped_h = saved.height.clamp(MIN_HEIGHT.min(wa.height), wa.height.max(1));

  let max_x = wa.x.saturating_add((wa.width as i32 - clamped_w as i32).max(0));
  let max_y = wa.y.saturating_add((wa.height as i32 - clamped_h as i32).max(0));

  // If the saved coordinates are completely outside this monitor, center on target monitor
  let within_target = saved.x >= wa.x - 100
    && saved.x <= wa.x.saturating_add(wa.width as i32)
    && saved.y >= wa.y - 100
    && saved.y <= wa.y.saturating_add(wa.height as i32);

  let (final_x, final_y) = if within_target {
    (saved.x.clamp(wa.x, max_x), saved.y.clamp(wa.y, max_y))
  } else {
    (
      wa.x.saturating_add(((wa.width.saturating_sub(clamped_w)) / 2) as i32),
      wa.y.saturating_add(((wa.height.saturating_sub(clamped_h)) / 2) as i32),
    )
  };

  PersistedMainWindowState {
    x: final_x,
    y: final_y,
    width: clamped_w,
    height: clamped_h,
    maximized: saved.maximized,
    monitor_name: target_name.clone().or_else(|| saved.monitor_name.clone()),
  }
}

fn capture_window_state(
  window: &WebviewWindow,
  cached: Option<&PersistedMainWindowState>,
) -> Option<PersistedMainWindowState> {
  if window.is_minimized().unwrap_or(false) {
    return cached.cloned();
  }

  let maximized = window.is_maximized().unwrap_or(false);
  let monitor_name = window
    .current_monitor()
    .ok()
    .flatten()
    .and_then(|m| m.name().map(|n| n.to_string()));

  if maximized {
    // Keep last normal width/height so unmaximizing restores a sensible size,
    // while recording the current monitor's origin so it re-opens maximized on the same screen.
    let (norm_w, norm_h) = cached
      .map(|c| (c.width, c.height))
      .unwrap_or((1440, 900));
    let (mon_x, mon_y) = window
      .current_monitor()
      .ok()
      .flatten()
      .map(|m| {
        let wa = m.work_area();
        (wa.position.x, wa.position.y)
      })
      .or_else(|| cached.map(|c| (c.x, c.y)))
      .unwrap_or((0, 0));

    return Some(PersistedMainWindowState {
      x: mon_x,
      y: mon_y,
      width: norm_w.max(MIN_WIDTH),
      height: norm_h.max(MIN_HEIGHT),
      maximized: true,
      monitor_name,
    });
  }

  let pos = window.outer_position().ok()?;
  let size = window.inner_size().ok()?;
  if size.width < 200 || size.height < 200 {
    return cached.cloned();
  }

  Some(PersistedMainWindowState {
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
    maximized: false,
    monitor_name,
  })
}

/// Updates the in-memory cache whenever the main window moves or resizes.
pub fn record_main_window_bounds(window: &WebviewWindow) {
  let Some(cache) = window.try_state::<MainWindowStateCache>() else {
    return;
  };
  let Ok(mut guard) = cache.0.lock() else {
    return;
  };
  if let Some(next) = capture_window_state(window, guard.as_ref()) {
    *guard = Some(next);
  }
}

/// Persists the current main window bounds & monitor to `app_config_dir/window-state.json`.
pub fn save_main_window_state(app: &AppHandle) {
  let Some(path) = state_file_path(app) else {
    return;
  };
  let cached = app
    .try_state::<MainWindowStateCache>()
    .and_then(|c| c.0.lock().ok().and_then(|g| g.clone()));

  let final_state = app
    .get_webview_window("main")
    .and_then(|w| capture_window_state(&w, cached.as_ref()))
    .or(cached);

  if let Some(state) = final_state {
    write_state_atomic(&path, &state);
  }
}

/// Restores the main window's last size, monitor position and maximized state on startup.
pub fn restore_main_window_state(app: &AppHandle) {
  let Some(saved) = read_state_from_disk(app) else {
    return;
  };
  let Some(window) = app.get_webview_window("main") else {
    return;
  };

  let raw_monitors = window.available_monitors().unwrap_or_default();
  let primary_pos = window
    .primary_monitor()
    .ok()
    .flatten()
    .map(|m| (m.position().x, m.position().y));

  let mut primary_idx = 0usize;
  let monitors: Vec<(Option<String>, WorkAreaRect)> = raw_monitors
    .iter()
    .enumerate()
    .map(|(idx, m)| {
      if primary_pos == Some((m.position().x, m.position().y)) {
        primary_idx = idx;
      }
      let wa = m.work_area();
      (
        m.name().map(|n| n.to_string()),
        WorkAreaRect {
          x: wa.position.x,
          y: wa.position.y,
          width: wa.size.width,
          height: wa.size.height,
        },
      )
    })
    .collect();

  let target = resolve_visible_bounds(&saved, &monitors, primary_idx);

  let _ = window.set_position(Position::Physical(PhysicalPosition::new(target.x, target.y)));
  let _ = window.set_size(Size::Physical(PhysicalSize::new(target.width, target.height)));
  // Re-apply position after resize in case Windows shifted origin across different DPI scales
  let _ = window.set_position(Position::Physical(PhysicalPosition::new(target.x, target.y)));

  if target.maximized {
    let _ = window.maximize();
  }

  if let Some(cache) = app.try_state::<MainWindowStateCache>() {
    if let Ok(mut guard) = cache.0.lock() {
      *guard = Some(target);
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn keeps_window_on_secondary_monitor_when_still_connected() {
    let monitors = vec![
      (
        Some("DISPLAY1".to_string()),
        WorkAreaRect { x: 0, y: 0, width: 1920, height: 1040 },
      ),
      (
        Some("DISPLAY2".to_string()),
        WorkAreaRect { x: 1920, y: 0, width: 2560, height: 1400 },
      ),
    ];
    let saved = PersistedMainWindowState {
      x: 2100,
      y: 120,
      width: 1600,
      height: 950,
      maximized: false,
      monitor_name: Some("DISPLAY2".to_string()),
    };

    let resolved = resolve_visible_bounds(&saved, &monitors, 0);
    assert_eq!(resolved.x, 2100);
    assert_eq!(resolved.y, 120);
    assert_eq!(resolved.width, 1600);
    assert_eq!(resolved.height, 950);
    assert_eq!(resolved.monitor_name.as_deref(), Some("DISPLAY2"));
  }

  #[test]
  fn falls_back_to_primary_monitor_when_secondary_monitor_was_disconnected() {
    let monitors = vec![(
      Some("DISPLAY1".to_string()),
      WorkAreaRect { x: 0, y: 0, width: 1920, height: 1040 },
    )];
    let saved = PersistedMainWindowState {
      x: 2200,
      y: 100,
      width: 2400,
      height: 1300,
      maximized: true,
      monitor_name: Some("DISPLAY2".to_string()),
    };

    let resolved = resolve_visible_bounds(&saved, &monitors, 0);
    assert_eq!(resolved.x, 0);
    assert_eq!(resolved.y, 0);
    assert_eq!(resolved.width, 1920);
    assert_eq!(resolved.height, 1040);
    assert!(resolved.maximized);
    assert_eq!(resolved.monitor_name.as_deref(), Some("DISPLAY1"));
  }
}
