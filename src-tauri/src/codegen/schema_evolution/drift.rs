use super::types::{SchemaDriftItem, SchemaDriftReport, SqlDialect};
use crate::codegen::dbsp_schema::DbspProject;
use crate::codegen::money;
use crate::codegen::templates::to_clean_snake;
use rusqlite::Connection;
use std::collections::{HashMap, HashSet};
use std::path::Path;

/// Generic model-vs-live-schema comparison reusable across SQLite, PostgreSQL, MySQL and MSSQL.
pub fn compare_model_against_live_schema(
  project: &DbspProject,
  source_label: &str,
  live_tables: &HashMap<String, HashSet<String>>,
) -> SchemaDriftReport {
  let mut items = Vec::new();
  let mut model_table_names = HashSet::new();

  for tbl in &project.data.tables {
    let tname = to_clean_snake(&tbl.name, "tbl");
    model_table_names.insert(tname.clone());
    match live_tables.get(&tname) {
      None => items.push(SchemaDriftItem {
        kind: "missing_table".into(),
        table_name: tname.clone(),
        column_name: None,
        detail: format!("Tabelle „{tname}“ existiert im .dbsp-Modell, fehlt aber in der Zieldatenbank."),
      }),
      Some(live_cols) => {
        let mut model_cols = HashSet::new();
        for f in &tbl.fields {
          let cname = to_clean_snake(&f.name, "col");
          model_cols.insert(cname.clone());
          if !live_cols.contains(&cname) {
            items.push(SchemaDriftItem {
              kind: "missing_column".into(),
              table_name: tname.clone(),
              column_name: Some(cname.clone()),
              detail: format!("Spalte „{tname}.{cname}“ fehlt in der Live-Tabelle."),
            });
          }
        }
        for lc in live_cols {
          if !model_cols.contains(lc) {
            items.push(SchemaDriftItem {
              kind: "extra_column".into(),
              table_name: tname.clone(),
              column_name: Some(lc.clone()),
              detail: format!("Unerwartete Spalte „{tname}.{lc}“ existiert in der Live-Datenbank, aber nicht im .dbsp-Modell."),
            });
          }
        }
      }
    }
  }

  for lt in live_tables.keys() {
    if !model_table_names.contains(lt) {
      items.push(SchemaDriftItem {
        kind: "extra_table".into(),
        table_name: lt.clone(),
        column_name: None,
        detail: format!("Unerwartete Tabelle „{lt}“ existiert in der Live-Datenbank, aber nicht im .dbsp-Modell."),
      });
    }
  }

  SchemaDriftReport {
    in_sync: items.is_empty(),
    sqlite_path: source_label.to_string(),
    items,
  }
}

/// Builds the dialect-specific `information_schema.columns` introspection query for PostgreSQL, MySQL and MSSQL.
pub fn build_information_schema_drift_query(dialect: SqlDialect, schema_name: &str) -> String {
  let safe_schema = schema_name.replace('\'', "''");
  match dialect {
    SqlDialect::Postgres => format!(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = '{safe_schema}' AND table_name NOT LIKE '_dbstudio_%' ORDER BY table_name, ordinal_position;"
    ),
    SqlDialect::Mysql => format!(
      "SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME NOT LIKE '_dbstudio_%' ORDER BY TABLE_NAME, ORDINAL_POSITION;"
    ),
    SqlDialect::Mssql => format!(
      "SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME NOT LIKE '_dbstudio_%' ORDER BY TABLE_NAME, ORDINAL_POSITION;"
    ),
    SqlDialect::Sqlite => "SELECT m.name AS table_name, p.name AS column_name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_dbstudio_%';".to_string(),
  }
}

/// Computes a SchemaDriftReport from `(table_name, column_name)` pairs fetched from `information_schema.columns`.
pub fn detect_drift_from_information_schema_rows(
  project: &DbspProject,
  dialect: SqlDialect,
  rows: &[(String, String)],
) -> SchemaDriftReport {
  let mut live_tables: HashMap<String, HashSet<String>> = HashMap::new();
  for (tbl, col) in rows {
    let t = tbl.trim().to_lowercase();
    let c = col.trim().to_lowercase();
    if t.is_empty() || t.starts_with("_dbstudio_") {
      continue;
    }
    live_tables.entry(t).or_default().insert(c);
  }
  compare_model_against_live_schema(project, &format!("live:{:?}", dialect).to_lowercase(), &live_tables)
}

/// Detects schema drift between a .dbsp project model and a live SQLite database file.
pub fn detect_sqlite_schema_drift(
  project: &DbspProject,
  sqlite_path: &Path,
) -> Result<SchemaDriftReport, String> {
  let conn = Connection::open(sqlite_path)
    .map_err(|e| format!("Konnte SQLite-Datenbank nicht öffnen ({}): {e}", sqlite_path.display()))?;

  let mut live_tables: HashMap<String, HashSet<String>> = HashMap::new();
  {
    let mut stmt = conn
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_dbstudio_%'")
      .map_err(|e| e.to_string())?;
    let names: Vec<String> = stmt
      .query_map([], |row| row.get::<_, String>(0))
      .map_err(|e| e.to_string())?
      .filter_map(Result::ok)
      .collect();

    for name in names {
      let mut cols = HashSet::new();
      let pragma = format!("PRAGMA table_info(\"{}\")", name.replace('"', "\"\""));
      let mut p_stmt = conn.prepare(&pragma).map_err(|e| e.to_string())?;
      let col_names = p_stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?;
      for c in col_names.flatten() {
        cols.insert(c.to_lowercase());
      }
      live_tables.insert(name.to_lowercase(), cols);
    }
  }

  let mut report = compare_model_against_live_schema(project, &sqlite_path.display().to_string(), &live_tables);
  // Identical column names can hide legacy NUMERIC amounts or a different unit.
  for table in &project.data.tables {
    let name = to_clean_snake(&table.name, "tbl");
    let Some(cols) = live_tables.get(&name) else { continue };
    if !table.fields.iter().any(|f| money::scale(f).is_some()) {
      continue;
    }
    let ddl: String = conn
      .query_row(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name=?1 COLLATE NOCASE",
        [&name],
        |row| row.get(0),
      )
      .map_err(|e| e.to_string())?;
    for field in &table.fields {
      let Some(scale) = money::scale(field) else { continue };
      let col = to_clean_snake(&field.name, "col");
      let marker = money::declaration(&format!(r#""{col}""#), scale);
      if cols.contains(&col) && !ddl.contains(&marker) {
        report.items.push(SchemaDriftItem {
          kind: "money_scale".into(),
          table_name: name.clone(),
          column_name: Some(col.clone()),
          detail: format!("„{name}.{col}“: INTEGER mit Skala {scale} nicht bestätigt. Bestehende Beträge vor Verwendung prüfen und umrechnen."),
        });
      }
    }
  }
  report.in_sync = report.items.is_empty();
  Ok(report)
}
