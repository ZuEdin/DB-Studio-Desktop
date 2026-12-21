use crate::ops::process_manager::stop_all_runners;
use tauri::{
  menu::{Menu, MenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  App, Manager,
};

pub fn setup_system_tray(app: &mut App) -> tauri::Result<()> {
  let show_item = MenuItem::with_id(app, "tray_show", "DB Studio Pro öffnen", true, None::<&str>)?;
  let hide_item = MenuItem::with_id(app, "tray_hide", "In Tray minimieren", true, None::<&str>)?;
  let quit_item = MenuItem::with_id(app, "tray_quit", "Beenden", true, None::<&str>)?;
  let tray_menu = Menu::with_items(app, &[&show_item, &hide_item, &quit_item])?;

  let mut tray_builder = TrayIconBuilder::new()
    .menu(&tray_menu)
    .tooltip("DB Studio Pro")
    .on_menu_event(|app, event| match event.id.as_ref() {
      "tray_show" => {
        if let Some(win) = app.get_webview_window("main") {
          let _ = win.show();
          let _ = win.unminimize();
          let _ = win.set_focus();
        }
      }
      "tray_hide" => {
        if let Some(win) = app.get_webview_window("main") {
          let _ = win.hide();
        }
      }
      "tray_quit" => {
        stop_all_runners(app);
        crate::network::lan_server::stop_lan_server_internal(app);
        crate::system::sidecar::stop_sidecar_internal(app);
        for (_, w) in app.webview_windows() {
          let _ = w.destroy();
        }
        app.exit(0);
      }
      _ => {}
    })
    .on_tray_icon_event(|tray, event| {
      if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
      } = event
      {
        let app = tray.app_handle();
        if let Some(win) = app.get_webview_window("main") {
          let _ = win.show();
          let _ = win.unminimize();
          let _ = win.set_focus();
        }
      }
    });

  if let Some(icon) = app.default_window_icon() {
    tray_builder = tray_builder.icon(icon.clone());
  }
  let _ = tray_builder.build(app);

  Ok(())
}

#[tauri::command]
pub fn minimize_to_tray(app: tauri::AppHandle) -> Result<(), String> {
  if let Some(win) = app.get_webview_window("main") {
    win.hide().map_err(|e| format!("Tray-Minimieren fehlgeschlagen: {e}"))?;
  }
  Ok(())
}
