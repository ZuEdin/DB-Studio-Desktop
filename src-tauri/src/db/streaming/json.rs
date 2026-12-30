use super::types::{sanitize_ident, StreamingTransferResult};
use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

pub fn stream_export_project_json_in_dir(
  projects_dir: &Path,
  project_id: &str,
  table_name: &str,
  target_path: &str,
) -> Result<StreamingTransferResult, String> {
  let db_path = project_path(projects_dir, project_id)?;
  if !db_path.exists() {
    return Err(format!("Projekt-SQLite für „{project_id}“ nicht gefunden."));
  }
  let conn = Connection::open_with_flags(&db_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("SQLite konnte nicht geöffnet werden: {e}"))?;
  let safe_table = sanitize_ident(table_name);
  let mut stmt = conn
    .prepare(&format!("SELECT * FROM \"{safe_table}\""))
    .map_err(|e| format!("Abfrage fehlgeschlagen: {e}"))?;
  let col_count = stmt.column_count();
  let headers: Vec<String> = (0..col_count)
    .map(|i| stmt.column_name(i).unwrap_or("").to_string())
    .collect();

  let out_path = PathBuf::from(target_path);
  if let Some(parent) = out_path.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
    }
  }
  let tmp_path = out_path.with_extension("json.tmp");
  let file = File::create(&tmp_path)
    .map_err(|e| format!("Zieldatei konnte nicht erstellt werden: {e}"))?;
  let mut writer = BufWriter::with_capacity(64 * 1024, file);

  writer.write_all(b"[\n").map_err(|e| format!("{e}"))?;
  let mut rows = stmt.query([]).map_err(|e| format!("{e}"))?;
  let mut count = 0usize;
  while let Some(row) = rows.next().map_err(|e| format!("{e}"))? {
    if count > 0 {
      writer.write_all(b",\n").map_err(|e| format!("{e}"))?;
    }
    let mut obj = serde_json::Map::with_capacity(col_count);
    for idx in 0..col_count {
      let val = match row.get_ref(idx).map_err(|e| format!("{e}"))? {
        ValueRef::Null => serde_json::Value::Null,
        ValueRef::Integer(i) => serde_json::json!(i),
        ValueRef::Real(f) => serde_json::json!(f),
        ValueRef::Text(bytes) => serde_json::json!(String::from_utf8_lossy(bytes).to_string()),
        ValueRef::Blob(bytes) => serde_json::json!(format!("<BLOB {} bytes>", bytes.len())),
      };
      obj.insert(headers[idx].clone(), val);
    }
    serde_json::to_writer(&mut writer, &obj).map_err(|e| format!("{e}"))?;
    count += 1;
  }
  writer.write_all(b"\n]\n").map_err(|e| format!("{e}"))?;
  writer.flush().map_err(|e| format!("{e}"))?;
  drop(writer);
  fs::rename(&tmp_path, &out_path).map_err(|e| format!("{e}"))?;

  Ok(StreamingTransferResult {
    success: true,
    rows_processed: count,
    target_path: target_path.to_string(),
    message: format!("{count} Datensätze per Rust-Streaming als JSON exportiert."),
  })
}

#[tauri::command(async)]
pub fn stream_export_project_table_json(
  app: AppHandle,
  project_id: String,
  table_name: String,
  target_path: String,
) -> Result<StreamingTransferResult, String> {
  let projects_dir = resolve_projects_dir(&app)?;
  stream_export_project_json_in_dir(&projects_dir, &project_id, &table_name, &target_path)
}
