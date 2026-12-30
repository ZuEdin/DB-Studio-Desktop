use super::pool::{OnlineColumnMeta, OnlinePoolRegistry};
use crate::db::connections::DbConnectionProfile;
use serde_json::{json, Map, Value};
use sqlx::mysql::{MySqlConnectOptions, MySqlPoolOptions, MySqlRow, MySqlSslMode};
use sqlx::{Column, Row, TypeInfo};
use std::collections::BTreeMap;

fn mysql_connect_options(profile: &DbConnectionProfile, host: &str, port: u16) -> MySqlConnectOptions {
  let ssl = match profile.ssl_mode.as_str() {
    "require" => MySqlSslMode::Required,
    "prefer" => MySqlSslMode::Preferred,
    _ => MySqlSslMode::Disabled,
  };
  MySqlConnectOptions::new()
    .host(host)
    .port(port)
    .database(profile.database.trim())
    .username(profile.username.trim())
    .password(&profile.password)
    .ssl_mode(ssl)
}

fn mysql_row_to_json(row: &MySqlRow) -> (Vec<String>, Value) {
  let mut cols = Vec::new();
  let mut map = Map::new();
  for (idx, col) in row.columns().iter().enumerate() {
    let name = col.name().to_string();
    cols.push(name.clone());
    let type_name = col.type_info().name().to_uppercase();
    let val = if type_name.contains("BOOL") || type_name == "TINYINT(1)" {
      row.try_get::<Option<bool>, _>(idx).ok().flatten().map(Value::Bool).unwrap_or(Value::Null)
    } else if type_name.contains("INT") {
      row
        .try_get::<Option<i64>, _>(idx)
        .ok()
        .flatten()
        .map(|v| json!(v))
        .or_else(|| row.try_get::<Option<u64>, _>(idx).ok().flatten().map(|v| json!(v)))
        .unwrap_or(Value::Null)
    } else if type_name.contains("FLOAT") || type_name.contains("DOUBLE") || type_name.contains("DECIMAL") {
      row
        .try_get::<Option<f64>, _>(idx)
        .ok()
        .flatten()
        .map(|v| json!(v))
        .or_else(|| row.try_get::<Option<String>, _>(idx).ok().flatten().map(Value::String))
        .unwrap_or(Value::Null)
    } else {
      row
        .try_get::<Option<String>, _>(idx)
        .ok()
        .flatten()
        .map(Value::String)
        .unwrap_or(Value::Null)
    };
    map.insert(name, val);
  }
  (cols, Value::Object(map))
}

pub(super) async fn test_connection(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
) -> Result<String, String> {
  let opts = mysql_connect_options(profile, host, port);
  let pool = MySqlPoolOptions::new()
    .max_connections(1)
    .acquire_timeout(std::time::Duration::from_secs(8))
    .connect_with(opts)
    .await
    .map_err(|e| format!("MySQL-Verbindung fehlgeschlagen: {e}"))?;
  let row: (String,) = sqlx::query_as("SELECT VERSION()")
    .fetch_one(&pool)
    .await
    .map_err(|e| format!("MySQL-Abfrage fehlgeschlagen: {e}"))?;
  pool.close().await;
  Ok(format!("MySQL/MariaDB {}", row.0))
}

pub(super) async fn inspect_schema(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
  tables_map: &mut BTreeMap<String, Vec<OnlineColumnMeta>>,
) -> Result<(), String> {
  let opts = mysql_connect_options(profile, host, port);
  let pool = MySqlPoolOptions::new()
    .max_connections(1)
    .connect_with(opts)
    .await
    .map_err(|e| format!("MySQL-Verbindung fehlgeschlagen: {e}"))?;
  let rows: Vec<(String, String, String, String, String)> = sqlx::query_as(
    "SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
     ORDER BY TABLE_NAME, ORDINAL_POSITION",
  )
  .fetch_all(&pool)
  .await
  .map_err(|e| format!("Schema-Abfrage fehlgeschlagen: {e}"))?;
  for (tname, cname, dtype, nullable, ckey) in rows {
    tables_map.entry(tname).or_default().push(OnlineColumnMeta {
      name: cname,
      col_type: dtype.to_uppercase(),
      is_primary_key: ckey.eq_ignore_ascii_case("PRI"),
      allow_null: nullable.eq_ignore_ascii_case("YES"),
    });
  }
  pool.close().await;
  Ok(())
}

pub(super) async fn execute_query(
  pool_registry: &OnlinePoolRegistry,
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
  sql: &str,
  is_read_only_query: bool,
) -> Result<(Vec<String>, Vec<Value>, u64), String> {
  let opts = mysql_connect_options(profile, host, port);
  let use_persistent_pool = !profile.ssh_enabled && !profile.id.trim().is_empty();
  let pool = if use_persistent_pool {
    pool_registry.get_or_create_mysql(&profile.id, opts).await?
  } else {
    MySqlPoolOptions::new()
      .max_connections(1)
      .connect_with(opts)
      .await
      .map_err(|e| format!("MySQL-Verbindung fehlgeschlagen: {e}"))?
  };

  let mut columns = Vec::new();
  let mut json_rows = Vec::new();
  let mut rows_affected = 0u64;

  if is_read_only_query {
    let fetched = sqlx::query(sqlx::AssertSqlSafe(sql))
      .fetch_all(&pool)
      .await
      .map_err(|e| format!("MySQL Query-Fehler: {e}"))?;
    for r in &fetched {
      let (c, obj) = mysql_row_to_json(r);
      if columns.is_empty() {
        columns = c;
      }
      json_rows.push(obj);
    }
  } else {
    let res = sqlx::query(sqlx::AssertSqlSafe(sql))
      .execute(&pool)
      .await
      .map_err(|e| format!("MySQL Execute-Fehler: {e}"))?;
    rows_affected = res.rows_affected();
  }

  if !use_persistent_pool {
    pool.close().await;
  }
  Ok((columns, json_rows, rows_affected))
}
