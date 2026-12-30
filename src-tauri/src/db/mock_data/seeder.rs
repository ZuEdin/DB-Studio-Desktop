use super::generator::generate_field_value;
use super::pools::{sanitize_ident, MockFieldSpec, MockSeedResult};
use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use rand::rngs::StdRng;
use rand::SeedableRng;
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
use serde_json::Value;
use std::path::Path;
use tauri::AppHandle;

pub fn seed_mock_rows_in_dir(
  projects_dir: &Path,
  project_id: &str,
  table_name: &str,
  fields: &[MockFieldSpec],
  row_count: usize,
  locale: &str,
  seed: Option<u64>,
) -> Result<MockSeedResult, String> {
  let started = std::time::Instant::now();
  let capped_rows = row_count.clamp(1, 250_000);
  let active_fields: Vec<&MockFieldSpec> = fields
    .iter()
    .filter(|f| !f.is_auto_increment.unwrap_or(false))
    .collect();
  if active_fields.is_empty() {
    return Err("Keine beschreibbaren Felder vorhanden.".to_string());
  }

  let db_path = project_path(projects_dir, project_id)?;
  if let Some(parent) = db_path.parent() {
    std::fs::create_dir_all(parent).map_err(|e| format!("Verzeichnis konnte nicht erstellt werden: {e}"))?;
  }
  let mut conn = Connection::open(&db_path)
    .map_err(|e| format!("Projekt-SQLite konnte nicht geöffnet werden: {e}"))?;

  let safe_table = sanitize_ident(table_name);
  let col_defs = fields
    .iter()
    .map(|f| {
      let col = sanitize_ident(&f.name);
      let sql_type = match f.field_type.to_uppercase().as_str() {
        "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" | "BOOLEAN" | "BOOL" => "INTEGER",
        "DECIMAL" | "DOUBLE" | "FLOAT" | "NUMERIC" | "CURRENCY" | "REAL" => "REAL",
        _ => "TEXT",
      };
      if f.is_auto_increment.unwrap_or(false) {
        format!("\"{col}\" INTEGER PRIMARY KEY AUTOINCREMENT")
      } else {
        format!("\"{col}\" {sql_type}")
      }
    })
    .collect::<Vec<_>>()
    .join(", ");

  conn
    .execute(&format!("CREATE TABLE IF NOT EXISTS \"{safe_table}\" ({col_defs})"), [])
    .map_err(|e| format!("Tabelle konnte nicht vorbereitet werden: {e}"))?;

  let col_names = active_fields
    .iter()
    .map(|f| format!("\"{}\"", sanitize_ident(&f.name)))
    .collect::<Vec<_>>()
    .join(", ");
  let placeholders = vec!["?"; active_fields.len()].join(", ");
  let insert_sql = format!("INSERT INTO \"{safe_table}\" ({col_names}) VALUES ({placeholders})");

  let is_de = !locale.to_lowercase().starts_with("en");
  let mut rng = match seed {
    Some(s) => StdRng::seed_from_u64(s),
    None => StdRng::from_entropy(),
  };

  let tx = conn.transaction().map_err(|e| format!("Transaktion fehlgeschlagen: {e}"))?;
  {
    let mut stmt = tx.prepare(&insert_sql).map_err(|e| format!("Insert-Vorbereitung fehlgeschlagen: {e}"))?;
    for _ in 0..capped_rows {
      let params: Vec<SqlValue> = active_fields
        .iter()
        .map(|f| match generate_field_value(&mut rng, f, is_de) {
          Value::Null => SqlValue::Null,
          Value::Bool(b) => SqlValue::Integer(if b { 1 } else { 0 }),
          Value::Number(n) => {
            if let Some(i) = n.as_i64() {
              SqlValue::Integer(i)
            } else if let Some(fl) = n.as_f64() {
              SqlValue::Real(fl)
            } else {
              SqlValue::Text(n.to_string())
            }
          }
          Value::String(s) => SqlValue::Text(s),
          other => SqlValue::Text(other.to_string()),
        })
        .collect();
      stmt.execute(params_from_iter(params)).map_err(|e| format!("Insert fehlgeschlagen: {e}"))?;
    }
  }
  tx.commit().map_err(|e| format!("Commit fehlgeschlagen: {e}"))?;

  Ok(MockSeedResult {
    success: true,
    rows_inserted: capped_rows,
    duration_ms: started.elapsed().as_millis(),
    sqlite_path: db_path.to_string_lossy().to_string(),
  })
}

#[tauri::command(async)]
pub fn sqlite_seed_mock_rows(
  app: AppHandle,
  project_id: String,
  table_name: String,
  fields: Vec<MockFieldSpec>,
  row_count: usize,
  locale: Option<String>,
) -> Result<MockSeedResult, String> {
  let projects_dir = resolve_projects_dir(&app)?;
  seed_mock_rows_in_dir(
    &projects_dir,
    &project_id,
    &table_name,
    &fields,
    row_count,
    locale.as_deref().unwrap_or("de"),
    None,
  )
}
