use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, PhysicalPosition, PhysicalSize, Position, Size, State, WebviewWindow};

#[derive(Default)]
pub struct PreviousWindowBounds(pub Mutex<Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>>);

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
  let mut min_y = i32::MAX;
  let mut max_right = i32::MIN;
  let mut max_bottom = i32::MIN;

  for m in monitors {
    let pos = m.position();
    let size = m.size();
    min_x = min_x.min(pos.x);
    min_y = min_y.min(pos.y);
    max_right = max_right.max(pos.x + size.width as i32);
    max_bottom = max_bottom.max(pos.y + size.height as i32);
  }

  MonitorBounds {
    x: min_x,
    y: min_y,
    width: (max_right - min_x).max(640) as u32,
    height: (max_bottom - min_y).max(480) as u32,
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

  let tol = 32;
  (pos.x - bounds.x).abs() <= tol
    && (pos.y - bounds.y).abs() <= tol
    && (size.width as i32 - bounds.width as i32).abs() <= tol * 2
    && (size.height as i32 - bounds.height as i32).abs() <= tol * 2
}

#[tauri::command]
pub fn exit_app(app_handle: AppHandle) {
  app_handle.exit(0);
}

#[tauri::command]
pub fn get_monitor_info(window: WebviewWindow) -> Result<MonitorLayoutInfo, String> {
  let monitors = window
    .available_monitors()
    .map_err(|e| format!("Monitore konnten nicht ermittelt werden: {e}"))?;

  let combined_bounds = compute_combined_bounds(&monitors);
  let monitor_count = monitors.len();
  let is_maximized = window.is_maximized().unwrap_or(false);
  let is_spanning_all = is_window_spanning(&window, &combined_bounds, monitor_count);

  let descriptors = monitors
    .iter()
    .enumerate()
    .map(|(idx, m)| MonitorDescriptor {
      name: m
        .name()
        .map(|n| n.to_string())
        .unwrap_or_else(|| format!("Monitor {}", idx + 1)),
      x: m.position().x,
      y: m.position().y,
      width: m.size().width,
      height: m.size().height,
      scale_factor: m.scale_factor(),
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
  let currently_spanning = is_window_spanning(&window, &combined, monitor_count);

  if currently_spanning {
    let restored = {
      let mut guard = prev_bounds.0.lock().map_err(|e| e.to_string())?;
      guard.take()
    };

    if window.is_maximized().unwrap_or(false) {
      let _ = window.unmaximize();
    }

    if let Some((old_pos, old_size)) = restored {
      let _ = window.set_position(Position::Physical(old_pos));
      let _ = window.set_size(Size::Physical(old_size));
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
    // Save current bounds before spanning across all monitors
    if let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) {
      if let Ok(mut guard) = prev_bounds.0.lock() {
        *guard = Some((pos, size));
      }
    }

    if window.is_maximized().unwrap_or(false) {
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

    Ok(SpanToggleResult {
      monitor_count,
      is_spanning_all: true,
      is_maximized: false,
    })
  }
}
