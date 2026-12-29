use crate::projects::paths::{resolve_projects_dir, sanitize_filename, storage_key};
use rusqlite::{params_from_iter, types::{Value as SqlValue, ValueRef}, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteColumnMeta {
  pub name: String,
  pub col_type: String,
  pub not_null: bool,
  pub is_primary_key: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteTableMeta {
  pub name: String,
  pub row_count: i64,
  pub columns: Vec<SqliteColumnMeta>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteQueryResult {
  pub columns: Vec<String>,
  pub rows: Vec<Value>,
  pub rows_affected: usize,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncFieldDef {
  pub name: String,
  #[serde(rename = "type")]
  pub field_type: String,
  pub is_primary_key: Option<bool>,
  pub is_auto_increment: Option<bool>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncTablePayload {
  pub sqlite_strict: Option<bool>,
  pub name: String,
  pub fields: Vec<SyncFieldDef>,
  pub data: Option<Vec<Value>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlitePageResult {
  pub columns: Vec<String>,
  pub rows: Vec<Value>,
  pub total_count: i64,
  pub sqlite_path: String,
}

fn sqlite_val_to_json(val: ValueRef<'_>) -> Value {
  match val {
    ValueRef::Null => Value::Null,
    ValueRef::Integer(i) => json!(i),
    ValueRef::Real(f) => json!(f),
    ValueRef::Text(bytes) => json!(String::from_utf8_lossy(bytes).to_string()),
    ValueRef::Blob(bytes) => json!(format!("<BLOB {} bytes>", bytes.len())),
  }
}

pub(crate) fn project_path(dir: &Path, id: &str) -> Result<PathBuf, String> {
  Ok(dir.join("sqlite").join(format!("{}.sqlite", storage_key(id)?)))
}

fn validate_db(path: &Path) -> Result<(), String> {
  let db = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| e.to_string())?;
  let check: String = db.query_row("PRAGMA integrity_check", [], |row| row.get(0))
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
  tempfile::NamedTempFile::new_in(dir).map(|file| file.into_temp_path()).map_err(|e| e.to_string())
}

// A legacy SQLite file contains no owner ID. Only a deliberate sync can
// associate it. Searches never guess ownership or create an empty database.
fn sync_project(dir: &Path, id: &str, name: &str, copy_legacy: Option<bool>, tables: Vec<SyncTablePayload>) -> Result<String, String> {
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
  if upper == "INT" { "INT" }
  else if upper == "ANY" { "ANY" }
  else if upper == "NUMERIC" { "NUMERIC" }
  else if upper.ends_with("BLOB") || upper.ends_with("BINARY") || upper == "IMAGE" { "BLOB" }
  else if upper.contains("INT") || upper.contains("BOOL") {
    "INTEGER"
  } else if upper.contains("REAL") || upper.contains("FLOAT") || upper.contains("DOUBLE") || upper.contains("DEC") || upper.contains("CURR") {
    "REAL"
  } else {
    "TEXT"
  }
}

#[tauri::command]
pub fn sqlite_inspect_file(db_path: String) -> Result<Vec<SqliteTableMeta>, String> {
  if !Path::new(&db_path).exists() {
    return Err(format!("SQLite-Datei nicht gefunden: {db_path}"));
  }
  let conn = Connection::open(&db_path)
    .map_err(|e| format!("Konnte SQLite-Datei nicht öffnen: {e}"))?;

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
  let conn = Connection::open(&db_path)
    .map_err(|e| format!("Konnte SQLite-Datei nicht öffnen: {e}"))?;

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
      .iter()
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
    if strict && table.fields.iter().any(|f| !matches!(f.field_type.as_str(), "INTEGER" | "INT" | "REAL" | "TEXT" | "BLOB" | "ANY")) {
      return Err(format!("Ungültiger STRICT-Typ in {tbl}"));
    }
    let col_defs: Vec<String> = table
      .fields
      .iter()
      .map(|f| {
        let col = f.name.replace('"', "\"\"");
        let sql_t = map_to_sqlite_col_type(&f.field_type);
        if f.is_primary_key.unwrap_or(false) {
          let auto = if sql_t == "INTEGER" && f.is_auto_increment == Some(true) { " AUTOINCREMENT" } else { "" };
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
            Some(Value::Array(bytes)) if f.field_type == "BLOB" && bytes.iter().all(|b| b.as_u64().is_some_and(|v| v < 256)) =>
              SqlValue::Blob(bytes.iter().map(|b| b.as_u64().unwrap() as u8).collect()),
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

#[tauri::command]
pub fn sqlite_query_project_page(
  app: AppHandle,
  project_id: String,
  table_name: String,
  limit: i64,
  offset: i64,
) -> Result<SqlitePageResult, String> {
  let sqlite_path = project_path(&resolve_projects_dir(&app)?, &project_id)?;
  if !sqlite_path.exists() {
    return Err(format!("Keine begleitende SQLite-Datei gefunden: {}", sqlite_path.display()));
  }

  let conn = Connection::open_with_flags(&sqlite_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Konnte Projekt-SQLite nicht öffnen: {e}"))?;

  let tbl = table_name.replace('"', "\"\"");
  let total_count: i64 = conn
    .query_row(&format!("SELECT COUNT(*) FROM \"{tbl}\""), [], |r| r.get(0))
    .unwrap_or(0);

  let page_sql = format!("SELECT * FROM \"{tbl}\" LIMIT ?1 OFFSET ?2");
  let mut stmt = conn.prepare(&page_sql).map_err(|e| format!("SQL Fehler: {e}"))?;
  let columns: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();

  let mut rows_iter = stmt
    .query([limit.max(1), offset.max(0)])
    .map_err(|e| format!("Query Fehler: {e}"))?;

  let mut rows = Vec::new();
  while let Some(row) = rows_iter.next().map_err(|e| format!("Row Fehler: {e}"))? {
    let mut obj = Map::new();
    for (idx, col_name) in columns.iter().enumerate() {
      let val = row.get_ref(idx).map(sqlite_val_to_json).unwrap_or(Value::Null);
      obj.insert(col_name.clone(), val);
    }
    rows.push(Value::Object(obj));
  }

  Ok(SqlitePageResult {
    columns,
    rows,
    total_count,
    sqlite_path: sqlite_path.to_string_lossy().to_string(),
  })
}

#[tauri::command]
pub fn sqlite_search_project_page(
  app: AppHandle,
  project_id: String,
  table_name: String,
  search_query: Option<String>,
  sort_column: Option<String>,
  sort_desc: Option<bool>,
  limit: i64,
  offset: i64,
) -> Result<SqlitePageResult, String> {
  let sqlite_path = project_path(&resolve_projects_dir(&app)?, &project_id)?;
  if !sqlite_path.exists() {
    return Err(format!("Keine begleitende SQLite-Datei gefunden: {}", sqlite_path.display()));
  }
  let conn = Connection::open_with_flags(&sqlite_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Konnte Projekt-SQLite nicht öffnen: {e}"))?;
  let tbl = table_name.replace('"', "\"\"");

  let pragma_sql = format!("PRAGMA table_info(\"{tbl}\")");
  let mut col_stmt = conn.prepare(&pragma_sql).map_err(|e| format!("{e}"))?;
  let col_names: Vec<String> = col_stmt
    .query_map([], |r| r.get::<_, String>(1))
    .map_err(|e| format!("{e}"))?
    .filter_map(Result::ok)
    .collect();

  let search = search_query.unwrap_or_default().trim().to_string();
  let mut where_clause = String::new();
  let mut bind_params: Vec<SqlValue> = Vec::new();

  if !search.is_empty() && !col_names.is_empty() {
    let like_pattern = format!("%{search}%");
    let preds: Vec<String> = col_names
      .iter()
      .map(|c| {
        let sc = c.replace('"', "\"\"");
        bind_params.push(SqlValue::Text(like_pattern.clone()));
        format!("CAST(\"{sc}\" AS TEXT) LIKE ?")
      })
      .collect();
    where_clause = format!(" WHERE ({})", preds.join(" OR "));
  }

  let count_sql = format!("SELECT COUNT(*) FROM \"{tbl}\"{where_clause}");
  let total_count: i64 = conn
    .query_row(&count_sql, params_from_iter(bind_params.clone()), |r| r.get(0))
    .unwrap_or(0);

  let order_clause = match sort_column {
    Some(sc) if col_names.iter().any(|c| c == &sc) => {
      let dir = if sort_desc.unwrap_or(false) { "DESC" } else { "ASC" };
      format!(" ORDER BY \"{}\" {dir}", sc.replace('"', "\"\""))
    }
    _ => String::new(),
  };

  let mut page_params = bind_params;
  page_params.push(SqlValue::Integer(limit.max(1)));
  page_params.push(SqlValue::Integer(offset.max(0)));

  let page_sql = format!("SELECT * FROM \"{tbl}\"{where_clause}{order_clause} LIMIT ? OFFSET ?");
  let mut stmt = conn.prepare(&page_sql).map_err(|e| format!("SQL Fehler: {e}"))?;
  let columns: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();

  let mut rows_iter = stmt
    .query(params_from_iter(page_params))
    .map_err(|e| format!("Query Fehler: {e}"))?;

  let mut rows = Vec::new();
  while let Some(row) = rows_iter.next().map_err(|e| format!("Row Fehler: {e}"))? {
    let mut obj = Map::new();
    for (idx, col_name) in columns.iter().enumerate() {
      let val = row.get_ref(idx).map(sqlite_val_to_json).unwrap_or(Value::Null);
      obj.insert(col_name.clone(), val);
    }
    rows.push(Value::Object(obj));
  }

  Ok(SqlitePageResult {
    columns,
    rows,
    total_count,
    sqlite_path: sqlite_path.to_string_lossy().to_string(),
  })
}


#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteGlobalHit {
  pub table_name: String,
  pub matched_column: String,
  pub preview: String,
}

#[tauri::command]
pub fn sqlite_global_search(
  app: AppHandle,
  project_id: String,
  query: String,
  limit_per_table: Option<i64>,
) -> Result<Vec<SqliteGlobalHit>, String> {
  let q = query.trim();
  if q.is_empty() {
    return Ok(Vec::new());
  }
  let sqlite_path = project_path(&resolve_projects_dir(&app)?, &project_id)?;
  if !sqlite_path.exists() {
    return Ok(Vec::new());
  }
  let conn = Connection::open_with_flags(&sqlite_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Konnte Projekt-SQLite nicht öffnen: {e}"))?;

  let mut tbl_stmt = conn
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .map_err(|e| format!("{e}"))?;
  let table_names: Vec<String> = tbl_stmt
    .query_map([], |r| r.get::<_, String>(0))
    .map_err(|e| format!("{e}"))?
    .filter_map(Result::ok)
    .collect();

  let limit = limit_per_table.unwrap_or(5).clamp(1, 20);
  let pattern = format!("%{q}%");
  let mut hits = Vec::new();

  for tbl_raw in table_names {
    let tbl = tbl_raw.replace('"', "\"\"");
    let mut col_stmt = match conn.prepare(&format!("PRAGMA table_info(\"{tbl}\")")) {
      Ok(s) => s,
      Err(_) => continue,
    };
    let cols: Vec<String> = col_stmt
      .query_map([], |r| r.get::<_, String>(1))
      .ok()
      .map(|it| it.filter_map(Result::ok).collect())
      .unwrap_or_default();
    if cols.is_empty() {
      continue;
    }

    let mut params: Vec<SqlValue> = Vec::with_capacity(cols.len() + 1);
    let preds: Vec<String> = cols
      .iter()
      .map(|c| {
        params.push(SqlValue::Text(pattern.clone()));
        format!("CAST(\"{}\" AS TEXT) LIKE ?", c.replace('"', "\"\""))
      })
      .collect();
    params.push(SqlValue::Integer(limit));

    let sql = format!(
      "SELECT * FROM \"{tbl}\" WHERE ({}) LIMIT ?",
      preds.join(" OR ")
    );
    let mut stmt = match conn.prepare(&sql) {
      Ok(s) => s,
      Err(_) => continue,
    };
    let mut rows = match stmt.query(params_from_iter(params)) {
      Ok(r) => r,
      Err(_) => continue,
    };

    let q_lower = q.to_lowercase();
    while let Ok(Some(row)) = rows.next() {
      let mut matched_col = cols[0].clone();
      let mut preview_parts = Vec::new();
      for (idx, c_name) in cols.iter().enumerate() {
        let val_str = match row.get_ref(idx) {
          Ok(ValueRef::Text(b)) => String::from_utf8_lossy(b).to_string(),
          Ok(ValueRef::Integer(i)) => i.to_string(),
          Ok(ValueRef::Real(f)) => f.to_string(),
          _ => String::new(),
        };
        if !val_str.is_empty() {
          if val_str.to_lowercase().contains(&q_lower) {
            matched_col = c_name.clone();
          }
          if preview_parts.len() < 3 {
            preview_parts.push(format!("{c_name}: {val_str}"));
          }
        }
      }
      hits.push(SqliteGlobalHit {
        table_name: tbl_raw.clone(),
        matched_column: matched_col,
        preview: preview_parts.join(" · "),
      });
      if hits.len() >= 30 {
        return Ok(hits);
      }
    }
  }

  Ok(hits)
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

  let conn = Connection::open_with_flags(&db_path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("Fehler beim Öffnen der Projekt-SQLite: {e}"))?;

  let mut stmt = conn.prepare(trimmed).map_err(|e| format!("SQL-Fehler: {e}"))?;
  let columns: Vec<String> = stmt.column_names().into_iter().map(|s| s.to_string()).collect();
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

#[cfg(test)]
mod integrity_tests {
  use super::*;

  fn tables(ids: &[i64]) -> Vec<SyncTablePayload> {
    serde_json::from_value(json!([{
      "name": "customers",
      "fields": [{"name": "id", "type": "INT", "isPrimaryKey": true}],
      "data": ids.iter().map(|id| json!({"id": id})).collect::<Vec<_>>()
    }])).unwrap()
  }

  fn first(path: &Path) -> i64 {
    Connection::open(path).unwrap().query_row("SELECT id FROM customers", [], |r| r.get(0)).unwrap()
  }

  #[test]
  fn strict_export_preserves_blob_and_any() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("typed.db");
    let input = serde_json::from_value(json!([{
      "name":"typed", "sqliteStrict":true,
      "fields":[{"name":"id","type":"INTEGER","isPrimaryKey":true,"isAutoIncrement":true},
                {"name":"raw","type":"BLOB"},{"name":"code","type":"ANY"}],
      "data":[{"id":1,"raw":[0,128,255],"code":"0007"}]
    }])).unwrap();
    sqlite_export_to_file(path.to_string_lossy().into_owned(), input).unwrap();
    let db = Connection::open(path).unwrap();
    let row: (String, String) = db.query_row("SELECT hex(raw),code FROM typed", [], |r| Ok((r.get(0)?,r.get(1)?))).unwrap();
    assert_eq!(row, ("0080FF".into(),"0007".into()));
    assert!(db.execute("INSERT INTO typed(raw) VALUES ('text')", []).is_err());
  }

  #[test]
  fn export_preserves_old_file_on_errors_locks_and_journals() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("export.db");
    let export = |ids: &[i64]| sqlite_export_to_file(path.to_string_lossy().into_owned(), tables(ids));
    export(&[3]).unwrap();
    let original = fs::read(&path).unwrap();
    assert!(export(&[7, 7]).is_err());
    assert_eq!(fs::read(&path).unwrap(), original);
    let lock = Connection::open(&path).unwrap();
    lock.execute_batch("BEGIN EXCLUSIVE").unwrap();
    assert!(export(&[4]).is_err());
    drop(lock);
    for suffix in ["-wal", "-shm", "-journal"] {
      let sidecar = dir.path().join(format!("export.db{suffix}"));
      fs::write(&sidecar, b"sentinel").unwrap();
      assert!(export(&[4]).is_err());
      assert_eq!(fs::read(&sidecar).unwrap(), b"sentinel");
      fs::remove_file(sidecar).unwrap();
    }
    assert_eq!(fs::read(&path).unwrap(), original);
    assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    export(&[5]).unwrap();
    assert_eq!(first(&path), 5);
  }

  #[test]
  fn same_name_and_rename_keep_separate_databases() {
    let dir = tempfile::tempdir().unwrap();
    let sync = |id, name, n| sync_project(dir.path(), id, name, None, tables(&[n])).unwrap();
    let a = sync("A", "Firma", 1);
    let b = sync("a", "Firma", 2);
    assert_eq!(a, sync("A", "Renamed", 3));
    assert_eq!(first(Path::new(&a)), 3);
    assert_eq!(first(Path::new(&b)), 2);
    assert!(project_path(dir.path(), " ").is_err());
  }

  #[test]
  fn legacy_copy_needs_decision_and_retries_without_mutating_source() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let old = root.join("Firma.sqlite");
    Connection::open(&old).unwrap().execute_batch("CREATE TABLE extra(v); INSERT INTO extra VALUES (42)").unwrap();
    let original = fs::read(&old).unwrap();
    let sync = |choice, ids: &[i64]| sync_project(root, "A", "Firma", choice, tables(ids));
    assert!(sync(None, &[1]).unwrap_err().starts_with("LEGACY_SQLITE:"));
    assert!(sync(Some(true), &[1, 1]).is_err());
    assert!(!project_path(root, "A").unwrap().exists());
    let path = sync(Some(true), &[2]).unwrap();
    assert_eq!(path, sync(None, &[3]).unwrap());
    let conn = Connection::open(path).unwrap();
    assert_eq!(conn.query_row("SELECT v FROM extra", [], |r| r.get::<_, i64>(0)).unwrap(), 42);
    let other = sync_project(root, "B", "Firma", Some(false), tables(&[4])).unwrap();
    assert!(Connection::open(other).unwrap().prepare("SELECT * FROM extra").is_err());
    assert_eq!(fs::read(old).unwrap(), original);
  }

  #[test]
  fn execute_project_sql_runs_cte_having_and_limit_on_10k_rows() {
    let dir = tempfile::tempdir().unwrap();
    let rows: Vec<Value> = (1..=10_000)
      .map(|i| json!({ "id": i, "gruppe": format!("G{}", i % 10), "betrag": (i % 100) as i64 }))
      .collect();
    let payload: Vec<SyncTablePayload> = serde_json::from_value(json!([{
      "name": "umsatz",
      "fields": [
        { "name": "id", "type": "INTEGER", "isPrimaryKey": true },
        { "name": "gruppe", "type": "VARCHAR" },
        { "name": "betrag", "type": "INTEGER" }
      ],
      "data": rows
    }])).unwrap();

    sync_project(dir.path(), "perf_proj", "Perf", Some(false), payload).unwrap();

    let res = execute_project_sql_in_dir(
      dir.path(),
      "perf_proj",
      "WITH basis AS (SELECT gruppe, betrag FROM \"umsatz\" WHERE betrag >= 50) \
       SELECT gruppe, COUNT(*) AS cnt, SUM(betrag) AS total FROM basis GROUP BY gruppe HAVING SUM(betrag) > 0 ORDER BY total DESC LIMIT 3",
      Some(100),
    ).unwrap();

    assert_eq!(res.rows.len(), 3);
    assert_eq!(res.columns, vec!["gruppe", "cnt", "total"]);
    assert!(execute_project_sql_in_dir(dir.path(), "perf_proj", "DELETE FROM \"umsatz\"", None).is_err());
  }
}
