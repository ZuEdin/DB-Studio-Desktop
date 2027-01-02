use super::types::SyncTablePayload;
use crate::projects::paths::{resolve_projects_dir, sanitize_filename, storage_key};
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

pub(crate) fn project_path(dir: &Path, id: &str) -> Result<PathBuf, String> {
  Ok(dir.join("sqlite").join(format!("{}.sqlite", storage_key(id)?)))
}

fn validate_db(path: &Path) -> Result<(), String> {
  let db = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| e.to_string())?;
  let check: String = db
    .query_row("PRAGMA integrity_check", [], |row| row.get(0))
    .map_err(|e| e.to_string())?;
  if check != "ok" {
    return Err(format!("SQLite-Integritätsprüfung: {check}"));
  }
  Ok(())
}

fn reject_journals(path: &Path) -> Result<(), String> {
  for suffix in ["-wal", "-shm", "-journal"] {
    let mut sidecar = path.as_os_str().to_owned();
    sidecar.push(suffix);
    if Path::new(&sidecar).try_exists().map_err(|e| e.to_string())? {
      return Err(format!("SQLite-Begleitdatei vorhanden ({suffix}). Datenbank zuerst schließen."));
    }
  }
  Ok(())
}

fn staged_database(target: &Path) -> Result<tempfile::TempPath, String> {
  let dir = target.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
  fs::create_dir_all(dir).map_err(|e| e.to_string())?;
  tempfile::NamedTempFile::new_in(dir)
    .map(|file| file.into_temp_path())
    .map_err(|e| e.to_string())
}

// A legacy SQLite file contains no owner ID. Only a deliberate sync can
// associate it. Searches never guess ownership or create an empty database.
pub(super) fn sync_project(
  dir: &Path,
  id: &str,
  name: &str,
  copy_legacy: Option<bool>,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  let path = project_path(dir, id)?;
  if path.try_exists().map_err(|e| e.to_string())? {
    return sync_tables_to_sqlite_path(&path, tables);
  }
  let legacy = dir.join(format!("{}.sqlite", sanitize_filename(name, "Datenbank")));
  let stage = staged_database(&path)?;
  if legacy.try_exists().map_err(|e| e.to_string())? {
    match copy_legacy {
      None => return Err(format!("LEGACY_SQLITE:{}", legacy.display())),
      Some(false) => (),
      Some(true) => {
        reject_journals(&legacy)?;
        let source = Connection::open_with_flags(&legacy, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
          .map_err(|e| e.to_string())?;
        let mut dest = Connection::open(&stage).map_err(|e| e.to_string())?;
        let backup = rusqlite::backup::Backup::new(&source, &mut dest).map_err(|e| e.to_string())?;
        if !matches!(backup.step(-1).map_err(|e| e.to_string())?, rusqlite::backup::StepResult::Done) {
          return Err("Alte SQLite-Datei ist belegt".into());
        }
      }
    }
  } else if copy_legacy == Some(true) {
    return Err("Alte SQLite-Datei nicht mehr vorhanden".into());
  }
  sync_tables_to_sqlite_path(&stage, tables)?;
  validate_db(&stage)?;
  stage.persist_noclobber(&path).map_err(|e| e.to_string())?;
  Ok(path.to_string_lossy().into_owned())
}

fn map_to_sqlite_col_type(t: &str) -> &'static str {
  let upper = t.to_uppercase();
  if upper == "INT" {
    "INT"
  } else if upper == "ANY" {
    "ANY"
  } else if upper.ends_with("BLOB") || upper.ends_with("BINARY") || upper == "IMAGE" {
    "BLOB"
  } else if upper.contains("INT") || upper.contains("BOOL") {
    "INTEGER"
  } else if upper.contains("DEC")
    || upper.contains("CURR")
    || upper.contains("MONEY")
    || upper == "NUMERIC"
  {
    // Store fixed-point / currency / decimal values as TEXT in SQLite desktop sync
    // to prevent silent IEEE-754 REAL rounding of large amounts or fractional cents.
    "TEXT"
  } else if upper.contains("REAL") || upper.contains("FLOAT") || upper.contains("DOUBLE") {
    "REAL"
  } else {
    "TEXT"
  }
}

fn sync_tables_to_sqlite_path(
  sqlite_path: &Path,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  let mut conn = Connection::open(sqlite_path)
    .map_err(|e| format!("Konnte SQLite-Datei nicht öffnen: {e}"))?;

  let tx = conn.transaction().map_err(|e| format!("Transaktionsfehler: {e}"))?;

  let mut seen = std::collections::HashSet::new();
  for table in tables {
    if table.fields.is_empty() || table.name.trim().is_empty() || !seen.insert(table.name.to_ascii_lowercase()) {
      return Err(format!("Ungültige oder doppelte Tabelle: {}", table.name));
    }
    let tbl = table.name.replace('"', "\"\"");
    let strict = table.sqlite_strict.unwrap_or(false);
    if strict
      && table
        .fields
        .iter()
        .any(|f| !matches!(f.field_type.as_str(), "INTEGER" | "INT" | "REAL" | "TEXT" | "BLOB" | "ANY"))
    {
      return Err(format!("Ungültiger STRICT-Typ in {tbl}"));
    }
    let col_defs: Vec<String> = table
      .fields
      .iter()
      .map(|f| {
        let col = f.name.replace('"', "\"\"");
        let sql_t = map_to_sqlite_col_type(&f.field_type);
        if f.is_primary_key.unwrap_or(false) {
          let auto = if sql_t == "INTEGER" && f.is_auto_increment == Some(true) {
            " AUTOINCREMENT"
          } else {
            ""
          };
          format!("\"{col}\" {sql_t} PRIMARY KEY{auto}")
        } else {
          format!("\"{col}\" {sql_t}")
        }
      })
      .collect();

    let drop_sql = format!("DROP TABLE IF EXISTS \"{tbl}\"");
    tx.execute(&drop_sql, []).map_err(|e| e.to_string())?;
    let suffix = if strict { " STRICT" } else { "" };
    let create_sql = format!("CREATE TABLE \"{tbl}\" ({}){suffix}", col_defs.join(", "));
    tx.execute(&create_sql, [])
      .map_err(|e| format!("CREATE TABLE Fehler ({tbl}): {e}"))?;

    if let Some(rows) = table.data {
      let col_names: Vec<String> = table.fields.iter().map(|f| f.name.replace('"', "\"\"")).collect();
      let placeholders: Vec<&str> = col_names.iter().map(|_| "?").collect();
      let quoted_cols: Vec<String> = col_names.iter().map(|c| format!("\"{c}\"")).collect();
      let insert_sql = format!(
        "INSERT INTO \"{tbl}\" ({}) VALUES ({})",
        quoted_cols.join(", "),
        placeholders.join(", ")
      );

      let mut stmt = tx
        .prepare(&insert_sql)
        .map_err(|e| format!("INSERT Prepare Fehler ({tbl}): {e}"))?;

      for row in rows {
        let vals: Vec<SqlValue> = table
          .fields
          .iter()
          .map(|f| match row.get(&f.name) {
            Some(Value::Null) | None => SqlValue::Null,
            Some(Value::Bool(b)) => SqlValue::Integer(if *b { 1 } else { 0 }),
            Some(Value::Number(n)) => {
              if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
              } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
              } else {
                SqlValue::Text(n.to_string())
              }
            }
            Some(Value::Array(bytes))
              if f.field_type == "BLOB" && bytes.iter().all(|b| b.as_u64().is_some_and(|v| v < 256)) =>
            {
              SqlValue::Blob(bytes.iter().map(|b| b.as_u64().unwrap() as u8).collect())
            }
            Some(Value::String(s)) => SqlValue::Text(s.clone()),
            Some(other) => SqlValue::Text(other.to_string()),
          })
          .collect();
        stmt
          .execute(params_from_iter(vals.iter()))
          .map_err(|e| format!("INSERT Fehler ({tbl}): {e}"))?;
      }
    }
  }

  tx.commit().map_err(|e| format!("Commit Fehler: {e}"))?;
  Ok(sqlite_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn sqlite_sync_project_tables(
  app: AppHandle,
  project_id: String,
  project_name: String,
  copy_legacy: Option<bool>,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  sync_project(&resolve_projects_dir(&app)?, &project_id, &project_name, copy_legacy, tables)
}

#[tauri::command]
pub fn sqlite_export_to_file(
  target_path: String,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  let path = PathBuf::from(&target_path);
  if tables.is_empty() {
    return Err("Keine Tabellen für den Export".into());
  }
  reject_journals(&path)?;
  let stage = staged_database(&path)?;
  sync_tables_to_sqlite_path(&stage, tables)?;
  validate_db(&stage)?;
  reject_journals(&stage)?;
  reject_journals(&path)?;
  if path.try_exists().map_err(|e| e.to_string())? {
    let guard = Connection::open_with_flags(&path, rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE)
      .map_err(|e| e.to_string())?;
    guard.execute_batch("PRAGMA busy_timeout=0; BEGIN EXCLUSIVE").map_err(|e| e.to_string())?;
    // Windows refuses replacement while our own SQLite handle is open.
    #[cfg(windows)]
    drop(guard);
    reject_journals(&path)?;
    stage.persist(&path).map_err(|e| format!("SQLite-Datei nicht ersetzt: {e}"))?;
  } else {
    stage.persist_noclobber(&path).map_err(|e| e.to_string())?;
  }
  Ok(target_path)
}
