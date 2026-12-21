use crate::projects::paths::sanitize_filename;
use rusqlite::{params_from_iter, types::{Value as SqlValue, ValueRef}, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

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
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncTablePayload {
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

fn resolve_project_sqlite_path(app: &AppHandle, project_name: &str) -> Result<PathBuf, String> {
  let base_dir = app
    .path()
    .document_dir()
    .or_else(|_| app.path().app_data_dir())
    .map_err(|e| format!("Konnte Benutzerverzeichnis nicht auflösen: {e}"))?;
  let dir = base_dir.join("DB Studio Pro").join("Projects");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Fehler: {e}"))?;
  }
  let safe_name = sanitize_filename(project_name, "Datenbank");
  Ok(dir.join(format!("{safe_name}.sqlite")))
}

fn map_to_sqlite_col_type(t: &str) -> &'static str {
  let upper = t.to_uppercase();
  if upper.contains("INT") || upper.contains("BOOL") {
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

  for table in tables {
    if table.fields.is_empty() {
      continue;
    }
    let tbl = table.name.replace('"', "\"\"");
    let col_defs: Vec<String> = table
      .fields
      .iter()
      .map(|f| {
        let col = f.name.replace('"', "\"\"");
        let sql_t = map_to_sqlite_col_type(&f.field_type);
        if f.is_primary_key.unwrap_or(false) {
          format!("\"{col}\" {sql_t} PRIMARY KEY")
        } else {
          format!("\"{col}\" {sql_t}")
        }
      })
      .collect();

    let drop_sql = format!("DROP TABLE IF EXISTS \"{tbl}\"");
    let _ = tx.execute(&drop_sql, []);
    let create_sql = format!("CREATE TABLE \"{tbl}\" ({})", col_defs.join(", "));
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
  project_name: String,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  let sqlite_path = resolve_project_sqlite_path(&app, &project_name)?;
  sync_tables_to_sqlite_path(&sqlite_path, tables)
}

#[tauri::command]
pub fn sqlite_export_to_file(
  target_path: String,
  tables: Vec<SyncTablePayload>,
) -> Result<String, String> {
  let path = PathBuf::from(&target_path);
  if let Some(parent) = path.parent() {
    if !parent.exists() {
      let _ = fs::create_dir_all(parent);
    }
  }
  if path.exists() {
    let _ = fs::remove_file(&path);
  }
  sync_tables_to_sqlite_path(&path, tables)
}

#[tauri::command]
pub fn sqlite_query_project_page(
  app: AppHandle,
  project_name: String,
  table_name: String,
  limit: i64,
  offset: i64,
) -> Result<SqlitePageResult, String> {
  let sqlite_path = resolve_project_sqlite_path(&app, &project_name)?;
  if !sqlite_path.exists() {
    return Err(format!("Keine begleitende SQLite-Datei gefunden: {}", sqlite_path.display()));
  }

  let conn = Connection::open(&sqlite_path)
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
  project_name: String,
  table_name: String,
  search_query: Option<String>,
  sort_column: Option<String>,
  sort_desc: Option<bool>,
  limit: i64,
  offset: i64,
) -> Result<SqlitePageResult, String> {
  let sqlite_path = resolve_project_sqlite_path(&app, &project_name)?;
  if !sqlite_path.exists() {
    return Err(format!("Keine begleitende SQLite-Datei gefunden: {}", sqlite_path.display()));
  }
  let conn = Connection::open(&sqlite_path)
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
  project_name: String,
  query: String,
  limit_per_table: Option<i64>,
) -> Result<Vec<SqliteGlobalHit>, String> {
  let q = query.trim();
  if q.is_empty() {
    return Ok(Vec::new());
  }
  let sqlite_path = resolve_project_sqlite_path(&app, &project_name)?;
  if !sqlite_path.exists() {
    return Ok(Vec::new());
  }
  let conn = Connection::open(&sqlite_path)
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
