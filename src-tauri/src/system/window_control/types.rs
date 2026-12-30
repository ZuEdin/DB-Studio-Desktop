use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{PhysicalPosition, PhysicalSize};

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
