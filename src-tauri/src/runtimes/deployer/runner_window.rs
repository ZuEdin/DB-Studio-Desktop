use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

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
