use super::types::{sanitize_ident, StreamingTransferResult};
use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, BufWriter, Write};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

pub(super) fn escape_csv_cell(val: &str, delimiter: char) -> String {
  let needs_quote = val.contains(delimiter) || val.contains('"') || val.contains('\n') || val.contains('\r');
  if !needs_quote {
    return val.to_string();
  }
  let escaped = val.replace('"', "\"\"");
  format!("\"{escaped}\"")
}

pub(super) fn parse_csv_line(line: &str, delimiter: char) -> Vec<String> {
  let mut cols = Vec::new();
  let mut cur = String::new();
  let mut in_quotes = false;
  let mut chars = line.chars().peekable();

  while let Some(c) = chars.next() {
    if in_quotes {
      if c == '"' {
        if chars.peek() == Some(&'"') {
          chars.next();
          cur.push('"');
        } else {
          in_quotes = false;
        }
      } else {
        cur.push(c);
      }
    } else if c == '"' {
      in_quotes = true;
    } else if c == delimiter {
      cols.push(cur.clone());
      cur.clear();
    } else {
      cur.push(c);
    }
  }
  cols.push(cur);
  cols
}

#[tauri::command]
pub fn stream_export_sqlite_csv(
  db_path: String,
  table_name: String,
  target_path: String,
  delimiter: Option<String>,
) -> Result<StreamingTransferResult, String> {
  let delim = delimiter
    .as_deref()
    .and_then(|s| s.chars().next())
    .unwrap_or(';');
  let conn = Connection::open_with_flags(&db_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("SQLite konnte nicht geöffnet werden: {e}"))?;

  let safe_table = sanitize_ident(&table_name);
  let sql = format!("SELECT * FROM \"{safe_table}\"");
  let mut stmt = conn
    .prepare(&sql)
    .map_err(|e| format!("Abfrage fehlgeschlagen: {e}"))?;

  let col_count = stmt.column_count();
  let headers: Vec<String> = (0..col_count)
    .map(|i| stmt.column_name(i).unwrap_or("").to_string())
    .collect();

  let out_path = PathBuf::from(&target_path);
  let tmp_path = out_path.with_extension("csv.tmp");
  let file = File::create(&tmp_path)
    .map_err(|e| format!("Zieldatei konnte nicht erstellt werden: {e}"))?;
  let mut writer = BufWriter::with_capacity(64 * 1024, file);

  let header_line: Vec<String> = headers.iter().map(|h| escape_csv_cell(h, delim)).collect();
  writeln!(writer, "{}", header_line.join(&delim.to_string()))
    .map_err(|e| format!("Schreibfehler: {e}"))?;

  let mut rows = stmt.query([]).map_err(|e| format!("Query-Fehler: {e}"))?;
  let mut count = 0usize;

  while let Some(row) = rows.next().map_err(|e| format!("Lesefehler: {e}"))? {
    let mut cells = Vec::with_capacity(col_count);
    for idx in 0..col_count {
      let cell_str = match row.get_ref(idx).map_err(|e| format!("{e}"))? {
        ValueRef::Null => String::new(),
        ValueRef::Integer(i) => i.to_string(),
        ValueRef::Real(f) => f.to_string(),
        ValueRef::Text(bytes) => String::from_utf8_lossy(bytes).to_string(),
        ValueRef::Blob(bytes) => format!("<BLOB {} bytes>", bytes.len()),
      };
      cells.push(escape_csv_cell(&cell_str, delim));
    }
    writeln!(writer, "{}", cells.join(&delim.to_string()))
      .map_err(|e| format!("Schreibfehler: {e}"))?;
    count += 1;
  }

  writer.flush().map_err(|e| format!("Flush-Fehler: {e}"))?;
  drop(writer);
  fs::rename(&tmp_path, &out_path)
    .map_err(|e| format!("Finalisieren fehlgeschlagen: {e}"))?;

  Ok(StreamingTransferResult {
    success: true,
    rows_processed: count,
    target_path,
    message: format!("{count} Datensätze per Rust-Streaming exportiert."),
  })
}

#[tauri::command]
pub fn stream_import_csv_to_sqlite(
  csv_path: String,
  db_path: String,
  table_name: String,
  delimiter: Option<String>,
) -> Result<StreamingTransferResult, String> {
  let delim = delimiter
    .as_deref()
    .and_then(|s| s.chars().next())
    .unwrap_or(';');
  let file = File::open(&csv_path)
    .map_err(|e| format!("CSV-Datei konnte nicht geöffnet werden: {e}"))?;
  let mut reader = BufReader::with_capacity(64 * 1024, file);

  let mut header_line = String::new();
  if reader
    .read_line(&mut header_line)
    .map_err(|e| format!("Header konnte nicht gelesen werden: {e}"))?
    == 0
  {
    return Err("CSV-Datei ist leer.".to_string());
  }
  let raw_headers = parse_csv_line(header_line.trim_end_matches(&['\r', '\n'][..]), delim);
  if raw_headers.is_empty() {
    return Err("Keine Spalten im CSV-Header gefunden.".to_string());
  }
  let headers: Vec<String> = raw_headers
    .iter()
    .enumerate()
    .map(|(i, h)| {
      let cleaned = sanitize_ident(h.trim());
      if cleaned.is_empty() {
        format!("col_{}", i + 1)
      } else {
        cleaned
      }
    })
    .collect();

  let mut conn = Connection::open(&db_path)
    .map_err(|e| format!("SQLite-Datenbank konnte nicht geöffnet werden: {e}"))?;
  let safe_table = sanitize_ident(&table_name);
  let col_defs: Vec<String> = headers.iter().map(|h| format!("\"{h}\" TEXT")).collect();
  let create_sql = format!(
    "CREATE TABLE IF NOT EXISTS \"{safe_table}\" ({})",
    col_defs.join(", ")
  );
  conn
    .execute(&create_sql, [])
    .map_err(|e| format!("CREATE TABLE fehlgeschlagen: {e}"))?;

  let placeholders: Vec<String> = (1..=headers.len()).map(|i| format!("?{i}")).collect();
  let col_list: Vec<String> = headers.iter().map(|h| format!("\"{h}\"")).collect();
  let insert_sql = format!(
    "INSERT INTO \"{safe_table}\" ({}) VALUES ({})",
    col_list.join(", "),
    placeholders.join(", ")
  );

  let tx = conn
    .transaction()
    .map_err(|e| format!("Transaktion fehlgeschlagen: {e}"))?;
  let mut count = 0usize;
  {
    let mut stmt = tx
      .prepare(&insert_sql)
      .map_err(|e| format!("INSERT Prepare fehlgeschlagen: {e}"))?;
    let mut line = String::new();
    while reader
      .read_line(&mut line)
      .map_err(|e| format!("Lesefehler: {e}"))?
      > 0
    {
      let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
      if !trimmed.is_empty() {
        let mut parsed = parse_csv_line(trimmed, delim);
        parsed.resize(headers.len(), String::new());
        let params: Vec<&dyn rusqlite::ToSql> =
          parsed.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
        stmt
          .execute(params.as_slice())
          .map_err(|e| format!("INSERT-Fehler in Zeile {}: {e}", count + 2))?;
        count += 1;
      }
      line.clear();
    }
  }
  tx.commit()
    .map_err(|e| format!("Commit fehlgeschlagen: {e}"))?;

  Ok(StreamingTransferResult {
    success: true,
    rows_processed: count,
    target_path: db_path,
    message: format!("{count} Zeilen per Rust-Streaming in „{safe_table}“ importiert."),
  })
}

pub fn stream_export_project_csv_in_dir(
  projects_dir: &Path,
  project_id: &str,
  table_name: &str,
  target_path: &str,
  delimiter: Option<String>,
) -> Result<StreamingTransferResult, String> {
  let db_path = project_path(projects_dir, project_id)?;
  if !db_path.exists() {
    return Err(format!("Projekt-SQLite für „{project_id}“ nicht gefunden."));
  }
  stream_export_sqlite_csv(
    db_path.to_string_lossy().to_string(),
    table_name.to_string(),
    target_path.to_string(),
    delimiter,
  )
}

#[tauri::command(async)]
pub fn stream_export_project_table_csv(
  app: AppHandle,
  project_id: String,
  table_name: String,
  target_path: String,
  delimiter: Option<String>,
) -> Result<StreamingTransferResult, String> {
  let projects_dir = resolve_projects_dir(&app)?;
  stream_export_project_csv_in_dir(&projects_dir, &project_id, &table_name, &target_path, delimiter)
}
