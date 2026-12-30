mod mssql;
mod mysql;
mod pool;
mod postgres;

pub use pool::*;

use super::connections::{
  evaluate_sql_safety, load_db_connections_inner, save_db_connections_inner, DbConnectionProfile,
};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn online_db_test_connection(
  app: AppHandle,
  profile: DbConnectionProfile,
) -> Result<OnlineTestResult, String> {
  let started = Instant::now();
  let (host, port, _tunnel) = open_ssh_tunnel_if_needed(&profile)?;

  let server_version = match profile.engine.as_str() {
    "postgres" => postgres::test_connection(&profile, &host, port).await?,
    "mysql" => mysql::test_connection(&profile, &host, port).await?,
    "mssql" => mssql::test_connection(&profile, &host, port).await?,
    other => return Err(format!("Unbekannte Engine: {other}")),
  };

  let latency_ms = started.elapsed().as_millis();
  if !profile.id.is_empty() {
    if let Ok(mut list) = load_db_connections_inner(&app) {
      if let Some(item) = list.iter_mut().find(|x| x.id == profile.id) {
        item.last_connected_at_ms = Some(
          SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0),
        );
        let _ = save_db_connections_inner(&app, &list);
      }
    }
  }

  Ok(OnlineTestResult {
    success: true,
    latency_ms,
    server_version: server_version.clone(),
    message: format!("Verbunden ({latency_ms} ms): {server_version}"),
  })
}

#[tauri::command]
pub async fn online_db_inspect_schema(
  profile: DbConnectionProfile,
) -> Result<Vec<OnlineTableMeta>, String> {
  let (host, port, _tunnel) = open_ssh_tunnel_if_needed(&profile)?;
  let mut tables_map: BTreeMap<String, Vec<OnlineColumnMeta>> = BTreeMap::new();

  match profile.engine.as_str() {
    "postgres" => postgres::inspect_schema(&profile, &host, port, &mut tables_map).await?,
    "mysql" => mysql::inspect_schema(&profile, &host, port, &mut tables_map).await?,
    "mssql" => mssql::inspect_schema(&profile, &host, port, &mut tables_map).await?,
    other => return Err(format!("Unbekannte Engine: {other}")),
  }

  Ok(
    tables_map
      .into_iter()
      .map(|(name, fields)| OnlineTableMeta { name, fields })
      .collect(),
  )
}

pub async fn online_db_query_inner(
  pool_registry: &OnlinePoolRegistry,
  profile: DbConnectionProfile,
  sql: String,
  allow_destructive: bool,
) -> Result<OnlineQueryResult, String> {
  // The SQL editor supplies the entire statement. Never interpolate application data here.
  let safety = evaluate_sql_safety(&sql, profile.read_only);
  if !safety.allowed {
    return Err(safety.reason.unwrap_or_else(|| "SQL-Befehl blockiert.".to_string()));
  }
  if safety.requires_confirmation && !allow_destructive {
    return Err(format!(
      "CONFIRM_REQUIRED:{}",
      safety.reason.unwrap_or_else(|| "Destruktiver Befehl erfordert Bestätigung.".to_string())
    ));
  }

  let started = Instant::now();
  let (host, port, _tunnel) = open_ssh_tunnel_if_needed(&profile)?;

  let (columns, rows, rows_affected) = match profile.engine.as_str() {
    "postgres" => {
      postgres::execute_query(pool_registry, &profile, &host, port, &sql, safety.is_read_only_query).await?
    }
    "mysql" => {
      mysql::execute_query(pool_registry, &profile, &host, port, &sql, safety.is_read_only_query).await?
    }
    "mssql" => {
      mssql::execute_query(&profile, &host, port, &sql, safety.is_read_only_query).await?
    }
    other => return Err(format!("Unbekannte Engine: {other}")),
  };

  Ok(OnlineQueryResult {
    columns,
    rows,
    rows_affected,
    latency_ms: started.elapsed().as_millis(),
  })
}

#[tauri::command]
pub async fn online_db_query(
  pool_registry: State<'_, OnlinePoolRegistry>,
  profile: DbConnectionProfile,
  sql: String,
  allow_destructive: bool,
) -> Result<OnlineQueryResult, String> {
  online_db_query_inner(&pool_registry, profile, sql, allow_destructive).await
}

#[tauri::command]
pub async fn online_db_import_tables(
  pool_registry: State<'_, OnlinePoolRegistry>,
  profile: DbConnectionProfile,
  table_names: Vec<String>,
  limit_per_table: Option<u32>,
) -> Result<Vec<Value>, String> {
  let schema = online_db_inspect_schema(profile.clone()).await?;
  let limit = limit_per_table.unwrap_or(500).min(5000);
  let mut imported = Vec::new();

  for t in schema {
    if !table_names.is_empty() && !table_names.iter().any(|n| n == &t.name) {
      continue;
    }
    let select_sql = match profile.engine.as_str() {
      "mssql" => format!("SELECT TOP {limit} * FROM [{}]", t.name.replace(']', "]]")),
      "mysql" => format!("SELECT * FROM `{}` LIMIT {limit}", t.name.replace('`', "``")),
      _ => format!("SELECT * FROM \"{}\" LIMIT {limit}", t.name.replace('"', "\"\"")),
    };
    let qres = online_db_query_inner(&pool_registry, profile.clone(), select_sql, false).await?;
    let fields_json: Vec<Value> = t
      .fields
      .iter()
      .enumerate()
      .map(|(i, f)| {
        json!({
          "id": format!("f_{}_{}", t.name, i),
          "name": f.name,
          "type": f.col_type,
          "isPrimaryKey": f.is_primary_key,
          "allowNull": f.allow_null
        })
      })
      .collect();
    imported.push(json!({
      "id": format!(
        "tbl_{}_{}",
        t.name.to_lowercase(),
        SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
      ),
      "name": t.name,
      "fields": fields_json,
      "data": qres.rows
    }));
  }

  Ok(imported)
}
