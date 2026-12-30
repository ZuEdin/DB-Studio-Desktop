use super::sync::project_path;
use super::types::{sqlite_val_to_json, SqliteGlobalHit, SqlitePageResult};
use crate::projects::paths::resolve_projects_dir;
use rusqlite::{params_from_iter, types::{Value as SqlValue, ValueRef}, Connection};
use serde_json::{Map, Value};
use tauri::AppHandle;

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
  let columns: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();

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
  let columns: Vec<String> = stmt.column_names().map(|s| s.to_string()).collect();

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
