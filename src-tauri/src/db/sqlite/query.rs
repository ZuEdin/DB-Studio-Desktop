use super::sync::project_path;
use super::types::{sqlite_val_to_json, SqliteColumnMeta, SqliteQueryResult, SqliteTableMeta};
use crate::projects::paths::resolve_projects_dir;
use rusqlite::{params_from_iter, Connection};
use serde_json::{Map, Value};
use std::path::Path;
use tauri::AppHandle;
use rusqlite::hooks::{AuthAction, AuthContext, Authorization};

// SQLite also opens files through ATTACH and VACUUM INTO. Enforce this at
// statement preparation time, including comments, bound paths and triggers.
fn restrict_sql(conn: &mut Connection) -> Result<(), String> {
  use rusqlite::config::DbConfig;
  for flag in [DbConfig::SQLITE_DBCONFIG_ENABLE_ATTACH_CREATE, DbConfig::SQLITE_DBCONFIG_ENABLE_ATTACH_WRITE] {
    conn.set_db_config(flag, false).map_err(|e| e.to_string())?;
  }
  conn.set_db_config(DbConfig::SQLITE_DBCONFIG_DEFENSIVE, true).map_err(|e| e.to_string())?;
  conn.pragma_update(None, "trusted_schema", false).map_err(|e| e.to_string())?;
  conn.authorizer(Some(|ctx: AuthContext<'_>| match ctx.action {
    AuthAction::Unknown { .. } | AuthAction::Attach { .. } | AuthAction::Detach { .. } => Authorization::Deny,
    AuthAction::Pragma { pragma_name, .. } if !matches!(
      pragma_name.to_ascii_lowercase().as_str(),
      "table_info" | "table_xinfo" | "table_list" | "foreign_key_list" | "foreign_key_check"
      | "index_list" | "index_info" | "index_xinfo" | "database_list" | "integrity_check"
      | "quick_check" | "foreign_keys" | "user_version" | "schema_version" | "page_count" | "page_size"
    ) => Authorization::Deny,
    AuthAction::Function { function_name } if matches!(
      function_name.to_ascii_lowercase().as_str(), "load_extension" | "readfile" | "writefile"
    ) => Authorization::Deny,
    _ => Authorization::Allow,
  })).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_inspect_file(db_path: String) -> Result<Vec<SqliteTableMeta>, String> {
  if !Path::new(&db_path).exists() {
    return Err(format!("SQLite-Datei nicht gefunden: {db_path}"));
  }
  let mut conn = Connection::open_with_flags(&db_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Konnte SQLite-Datei nicht öffnen: {e}"))?;

  restrict_sql(&mut conn)?;
  let mut stmt = conn
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .map_err(|e| format!("Fehler beim Lesen der Tabellenliste: {e}"))?;

  let table_names: Vec<String> = stmt
    .query_map([], |row| row.get(0))
    .map_err(|e| format!("Fehler beim Abfragen der Tabellen: {e}"))?
    .filter_map(Result::ok)
    .collect();

  let mut result = Vec::new();
  for table_name in table_names {
    let escaped = table_name.replace('"', "\"\"");
    let count_sql = format!("SELECT COUNT(*) FROM \"{escaped}\"");
    let row_count: i64 = conn.query_row(&count_sql, [], |r| r.get(0)).unwrap_or(0);

    let pragma_sql = format!("PRAGMA table_info(\"{escaped}\")");
    let mut col_stmt = conn
      .prepare(&pragma_sql)
      .map_err(|e| format!("PRAGMA Fehler: {e}"))?;

    let columns: Vec<SqliteColumnMeta> = col_stmt
      .query_map([], |row| {
        let pk: i32 = row.get(5)?;
        let notnull: i32 = row.get(3)?;
        Ok(SqliteColumnMeta {
          name: row.get(1)?,
          col_type: row.get::<_, Option<String>>(2)?.unwrap_or_else(|| "TEXT".to_string()),
          not_null: notnull != 0,
          is_primary_key: pk != 0,
        })
      })
      .map_err(|e| format!("Spalten-Fehler: {e}"))?
      .filter_map(Result::ok)
      .collect();

    result.push(SqliteTableMeta {
      name: table_name,
      row_count,
      columns,
    });
  }

  Ok(result)
}

#[tauri::command]
pub fn sqlite_execute_query(
  db_path: String,
  sql: String,
  params: Option<Vec<Value>>,
) -> Result<SqliteQueryResult, String> {
  let mut conn = Connection::open_with_flags(&db_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE | rusqlite::OpenFlags::SQLITE_OPEN_CREATE)
    .map_err(|e| format!("Konnte SQLite-Datei nicht öffnen: {e}"))?;

  restrict_sql(&mut conn)?;
  let trimmed = sql.trim();
  let upper = trimmed.to_uppercase();
  let is_select = upper.starts_with("SELECT") || upper.starts_with("PRAGMA") || upper.starts_with("WITH");

  let bound_params: Vec<String> = params
    .unwrap_or_default()
    .into_iter()
    .map(|v| match v {
      Value::String(s) => s,
      Value::Null => String::new(),
      other => other.to_string(),
    })
    .collect();

  if is_select {
    let mut stmt = conn
      .prepare(trimmed)
      .map_err(|e| format!("SQL-Fehler: {e}"))?;
    let col_names: Vec<String> = stmt
      .column_names()
      .map(|s| s.to_string())
      .collect();

    let mut rows_iter = stmt
      .query(params_from_iter(bound_params.iter()))
      .map_err(|e| format!("Abfrage-Fehler: {e}"))?;

    let mut rows = Vec::new();
    while let Some(row) = rows_iter.next().map_err(|e| format!("Zeilen-Fehler: {e}"))? {
      let mut obj = Map::new();
      for (idx, col_name) in col_names.iter().enumerate() {
        let val = row.get_ref(idx).map(sqlite_val_to_json).unwrap_or(Value::Null);
        obj.insert(col_name.clone(), val);
      }
      rows.push(Value::Object(obj));
    }

    Ok(SqliteQueryResult {
      columns: col_names,
      rows,
      rows_affected: 0,
    })
  } else {
    let affected = conn
      .execute(trimmed, params_from_iter(bound_params.iter()))
      .map_err(|e| format!("Ausführungs-Fehler: {e}"))?;
    Ok(SqliteQueryResult {
      columns: Vec::new(),
      rows: Vec::new(),
      rows_affected: affected,
    })
  }
}

/// Phase H2: Executes read-only SELECT / WITH / CTE / WINDOW / HAVING SQL natively
/// against the project's local SQLite file via rusqlite (no WASM / JS-RAM overhead).
pub fn execute_project_sql_in_dir(
  dir: &Path,
  project_id: &str,
  sql: &str,
  max_rows: Option<usize>,
) -> Result<SqliteQueryResult, String> {
  let trimmed = sql.trim().trim_end_matches(';').trim();
  if trimmed.is_empty() {
    return Err("Leeres SQL-Statement.".to_string());
  }
  let upper_start = trimmed.to_uppercase();
  if !(upper_start.starts_with("SELECT") || upper_start.starts_with("WITH") || upper_start.starts_with("EXPLAIN")) {
    return Err("Nur lesende SELECT-/WITH-/EXPLAIN-Abfragen sind hier zulässig.".to_string());
  }

  let db_path = project_path(dir, project_id)?;
  if !db_path.exists() {
    return Err(format!("Projekt-SQLite-Datei noch nicht vorhanden: {}", db_path.display()));
  }

  let mut conn = Connection::open_with_flags(&db_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Fehler beim Öffnen der Projekt-SQLite: {e}"))?;

  restrict_sql(&mut conn)?;
  let mut stmt = conn.prepare(trimmed).map_err(|e| format!("SQL-Fehler: {e}"))?;
  let columns: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();
  let cap = max_rows.unwrap_or(10_000).clamp(1, 100_000);

  let mut rows_out: Vec<Value> = Vec::new();
  let mut rows = stmt.query([]).map_err(|e| format!("Abfrage-Fehler: {e}"))?;
  while let Some(row) = rows.next().map_err(|e| format!("Zeilen-Fehler: {e}"))? {
    let mut obj = Map::new();
    for (idx, col_name) in columns.iter().enumerate() {
      let val = row.get_ref(idx).map(sqlite_val_to_json).unwrap_or(Value::Null);
      obj.insert(col_name.clone(), val);
    }
    rows_out.push(Value::Object(obj));
    if rows_out.len() >= cap {
      break;
    }
  }

  Ok(SqliteQueryResult {
    columns,
    rows_affected: rows_out.len(),
    rows: rows_out,
  })
}

#[tauri::command]
pub fn sqlite_execute_project_sql(
  app: AppHandle,
  project_id: String,
  sql: String,
  max_rows: Option<usize>,
) -> Result<SqliteQueryResult, String> {
  let dir = resolve_projects_dir(&app)?;
  execute_project_sql_in_dir(&dir, &project_id, &sql, max_rows)
}
