//! All app IPC passes through this gate before Tauri deserializes command arguments.
use serde_json::Value;
use std::fs;
use std::path::{Component, Path};
use tauri::ipc::{Invoke, InvokeBody};
use tauri_plugin_fs::FsExt;

fn window_allowed(label: &str, command: &str) -> bool {
  if label == "main" { return true; }
  let detached = label.starts_with("detached-") || label.starts_with("detached_");
  match command {
    "get_detached_bootstrap" | "get_monitor_info" => detached,
    "close_current_window" | "health_check" => detached || label == "runner-js-console",
    "get_recent_runner_logs" => label == "runner-js-console",
    _ => false,
  }
}

pub(crate) fn check_local_path(path: &Path) -> Result<(), String> {
  if !path.is_absolute() || path.parent().is_none() {
    return Err("Absoluter lokaler Pfad unterhalb eines Laufwerks erforderlich.".into());
  }
  for component in path.components() {
    match component {
      Component::RootDir => (),
      #[cfg(windows)]
      Component::Prefix(prefix) if matches!(prefix.kind(), std::path::Prefix::Disk(_)) => (),
      Component::Normal(name) => {
        let name = name.to_str().ok_or("Ungültiger Dateiname.")?;
        if name.contains([':', '\\', '\0']) || name.ends_with([' ', '.']) {
          return Err("Ungültiger Pfadbestandteil.".into());
        }
        #[cfg(windows)]
        {
          let stem = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
          if matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$")
            || ["COM", "LPT"].iter().any(|prefix| stem.strip_prefix(prefix)
              .is_some_and(|tail| tail.chars().count() == 1 && "0123456789¹²³".contains(tail))) {
            return Err("Windows-Gerätenamen sind unzulässig.".into());
          }
        }
      }
      _ => return Err("Relative Pfade, Netzwerk- und Gerätepfade sind unzulässig.".into()),
    }
  }
  for part in path.ancestors() {
    match fs::symlink_metadata(part) {
      Ok(meta) => {
        if meta.file_type().is_symlink() {
          return Err("Symbolische Links sind unzulässig.".into());
        }
        #[cfg(windows)]
        {
          use std::os::windows::fs::MetadataExt;
          if meta.file_attributes() & 0x400 != 0 {
            return Err("Windows-Reparse-Points sind unzulässig.".into());
          }
        }
        #[cfg(unix)]
        {
          use std::os::unix::fs::MetadataExt;
          if meta.is_file() && meta.nlink() > 1 {
            return Err("Mehrfach verlinkte Dateien sind unzulässig.".into());
          }
        }
        if !meta.is_file() && !meta.is_dir() {
          return Err("Keine reguläre Datei.".into());
        }
      }
      Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
      Err(e) => return Err(e.to_string()),
    }
  }
  Ok(())
}

fn check_argument(command: &str, key: &str, raw: &str, granted: impl Fn(&Path) -> bool) -> Result<(), String> {
  let path = Path::new(raw);
  if raw.trim() != raw || raw.ends_with(['/', '\\']) && !key.ends_with("Dir") {
    return Err("Ungültiges Pfadformat.".into());
  }
  check_local_path(path)?;
  if !granted(path) {
    return Err(format!("{command}: Pfad zuerst im nativen Dateidialog auswählen."));
  }
  let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
  let db = matches!(ext.as_str(), "sqlite" | "sqlite3" | "db" | "db3" | "s3db");
  let text = matches!(ext.as_str(), "txt" | "sql" | "md" | "json" | "csv" | "tsv" | "xml"
    | "yaml" | "yml" | "dbsp" | "dbstudio" | "html" | "htm" | "log" | "svg");
  let valid = match key {
    "dbPath" | "sqlitePath" => db,
    "dbspPath" => crate::projects::paths::is_project_extension(raw),
    "csvPath" => matches!(ext.as_str(), "csv" | "tsv"),
    "targetDir" | "projectDir" | "baseDir" | "backupDir" | "newDir" => !path.is_file(),
    "certPath" | "keyPath" => matches!(ext.as_str(), "crt" | "pem" | "key" | "cer"),
    "path" => true,
    "customIconPath" => matches!(ext.as_str(), "png" | "ico" | "icns"),
    _ => match command {
      "sqlite_export_to_file" => db,
      "write_text_file" => text,
      "save_native_file_bytes" => text || db || matches!(ext.as_str(),
        "pdf" | "docx" | "xlsx" | "xls" | "ods" | "zip" | "png" | "jpg" | "jpeg" | "webp" | "dbplugin"),
      "read_dropped_file_bytes" => text || db || matches!(ext.as_str(), "accdb" | "mdb" | "xlsx" | "xls" | "xlsm" | "ods"),
      "access_inspect_native_oledb" | "access_export_native_oledb" => matches!(ext.as_str(), "accdb" | "mdb"),
      "excel_inspect_workbook" | "excel_import_sheet_preview" | "excel_import_sheet_to_sqlite" =>
        matches!(ext.as_str(), "xlsx" | "xls" | "xlsm" | "xlsb" | "ods"),
      "excel_export_table_to_xlsx" | "excel_export_sqlite_to_xlsx" | "excel_export_project_table_to_xlsx" => ext == "xlsx",
      "stream_export_sqlite_csv" | "stream_export_project_table_csv" => matches!(ext.as_str(), "csv" | "tsv"),
      "stream_export_project_table_json" => ext == "json",
      "stream_export_sql_dump" => ext == "sql",
      "render_html_to_pdf" | "export_native_vector_pdf" => ext == "pdf",
      "export_native_docx" => ext == "docx",
      "write_zip_bundle" => ext == "zip",
      "codegen_validate_dbsp_file" => crate::projects::paths::is_project_extension(raw),
      _ => false,
    },
  };
  if !valid { return Err(format!("{command}: unzulässiger Dateityp für {key}.")); }
  Ok(())
}

pub(crate) fn guard(
  handler: impl Fn(Invoke<tauri::Wry>) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke<tauri::Wry>) -> bool + Send + Sync + 'static {
  move |invoke| {
    if let Err(message) = authorize(&invoke) {
      invoke.resolver.reject(message);
      return true;
    }
    handler(invoke)
  }
}

fn authorize(invoke: &Invoke<tauri::Wry>) -> Result<(), String> {
  let message = &invoke.message;
  let webview = message.webview_ref();
  let command = message.command();
  if !window_allowed(webview.label(), command) {
    return Err("IPC-Befehl für dieses Fenster nicht freigegeben.".into());
  }
  let InvokeBody::Json(payload) = message.payload() else {
    return Err("Nur JSON-Argumente zugelassen.".into());
  };
  // No static app-data allowlist. Tauri grants paths on native dialog selection or drop.
  for key in ["certPath", "keyPath", "backupDir", "newDir", "targetPath", "filePath", "dbPath", "sqlitePath", "csvPath", "dbspPath",
              "outputPath", "targetDir", "projectDir", "baseDir", "path", "customIconPath"] {
    if let Some(raw) = payload.get(key).and_then(Value::as_str) {
      if matches!(key, "customIconPath" | "backupDir" | "certPath" | "keyPath") && raw.is_empty() { continue; }
      check_argument(command, key, raw, |p| webview.fs_scope().is_allowed(p))?;
    }
  }
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn secondary_windows_have_no_privileged_commands() {
    for label in ["detached-test", "runner-js-console", "dbstudio_local_runner", "unknown"] {
      for cmd in ["write_text_file", "sqlite_execute_query", "execute_plugin_cli_command", "load_secure_secret"] {
        assert!(!window_allowed(label, cmd));
        assert!(window_allowed("main", cmd));
      }
    }
    assert!(window_allowed("detached-test", "get_detached_bootstrap"));
    assert!(!window_allowed("dbstudio_local_runner", "get_detached_bootstrap"));
  }

  #[test]
  fn ipc_file_paths_require_grant_and_matching_type() {
    let dir = tempfile::tempdir().unwrap();
    let check = |cmd, key, path: &Path| check_argument(cmd, key, path.to_str().unwrap(), |p| p.starts_with(dir.path()));
    let file = |name| dir.path().join(name);
    assert!(check("write_text_file", "targetPath", &file("demo.sql")).is_ok());
    assert!(check("sqlite_execute_query", "dbPath", &file("demo.sqlite")).is_ok());
    assert!(check("sqlite_execute_query", "dbPath", &file("demo.txt")).is_err());
    assert!(check("write_text_file", "targetPath", &file("demo.exe")).is_err());
    assert!(check("write_text_file", "targetPath", &file("../demo.sql")).is_err());
    assert!(check("write_text_file", "targetPath", &file("notes.txt:stream.txt")).is_err());
    assert!(check("write_text_file", "targetPath", &dir.path().parent().unwrap().join("outside.txt")).is_err());
    assert!(check("sqlite_execute_query", "dbPath", Path::new("file:demo.sqlite")).is_err());
    assert!(check("save_native_file_bytes", "filePath", &file("demo.cmd")).is_err());
    assert!(check("stream_export_sqlite_csv", "targetPath", &file("demo.exe")).is_err());
  }

  #[test]
  fn capabilities_are_scoped_to_editor_windows() {
    let main: Value = serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
    let aux: Value = serde_json::from_str(include_str!("../capabilities/auxiliary.json")).unwrap();
    assert_eq!(main["windows"], serde_json::json!(["main"]));
    assert_eq!(aux["windows"], serde_json::json!(["detached-*", "detached_*", "runner-js-console"]));
    assert_eq!(aux["permissions"], serde_json::json!(["core:event:default", "core:window:allow-close"]));
  }

  #[cfg(windows)]
  #[test]
  fn windows_device_and_network_paths_are_rejected() {
    for name in [r"C:\CON.txt", r"C:\aux.sql", r"C:\LPT1.db", r"\\server\share\a.db", r"\\?\C:\a.db"] {
      assert!(check_local_path(Path::new(name)).is_err(), "{name}");
    }
  }

  #[cfg(unix)]
  #[test]
  fn symlink_in_parent_path_is_rejected() {
    let dir = tempfile::tempdir().unwrap();
    std::os::unix::fs::symlink(dir.path(), dir.path().join("link")).unwrap();
    assert!(check_local_path(&dir.path().join("link/demo.txt")).is_err());
  }

  #[test]
  fn t18_property_ipc_guard_rejects_fuzzed_paths_and_secondary_privileged_commands() {
    let mut state: u64 = 0x2027_0102_u64;
    let mut next_u64 = || -> u64 {
      state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
      state
    };

    let bad_segments = ["..", "CON", "PRN", "AUX", "NUL", "COM1", "LPT9", "bad:stream", "trail.", "trail "];
    for i in 0..250 {
      let seg = bad_segments[(next_u64() as usize) % bad_segments.len()];
      let candidate = if i % 4 == 0 {
        format!(r"\\host{i}\share\{seg}.db")
      } else if i % 4 == 1 {
        format!("relative/{seg}/file_{i}.sql")
      } else {
        format!(r"C:\tmp_{i}\{seg}")
      };
      assert!(check_local_path(Path::new(&candidate)).is_err(), "must reject: {candidate}");
    }

    let privileged = ["save_local_project", "sqlite_execute_query", "write_text_file", "run_plugin_command"];
    for i in 0..150 {
      let label = match i % 3 {
        0 => format!("detached-{i}"),
        1 => format!("runner-js-console-{i}"),
        _ => format!("popup_{i}"),
      };
      for cmd in privileged {
        assert!(!window_allowed(&label, cmd), "window={label} must not execute {cmd}");
      }
    }
  }
}
