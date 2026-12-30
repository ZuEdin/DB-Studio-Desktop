use super::connections::{
  evaluate_sql_safety, load_db_connections_inner, save_db_connections_inner, DbConnectionProfile,
};
use serde::Serialize;
use serde_json::{json, Map, Value};
use sqlx::mysql::{MySqlConnectOptions, MySqlPool, MySqlPoolOptions, MySqlRow, MySqlSslMode};
use sqlx::postgres::{PgConnectOptions, PgPool, PgPoolOptions, PgRow, PgSslMode};
use sqlx::{Column, Row, TypeInfo};
use std::collections::HashMap;
use std::net::TcpListener;
use std::process::{Child, Command, Stdio};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};
use tokio::sync::Mutex as AsyncMutex;

#[derive(Default)]
pub struct OnlinePoolRegistry {
  pub pg_pools: AsyncMutex<HashMap<String, PgPool>>,
  pub mysql_pools: AsyncMutex<HashMap<String, MySqlPool>>,
}

impl OnlinePoolRegistry {
  pub async fn get_or_create_pg(
    &self,
    key: &str,
    opts: PgConnectOptions,
  ) -> Result<PgPool, String> {
    let mut guard = self.pg_pools.lock().await;
    if let Some(existing) = guard.get(key) {
      if !existing.is_closed() {
        return Ok(existing.clone());
      }
    }
    let pool = PgPoolOptions::new()
      .max_connections(5)
      .acquire_timeout(std::time::Duration::from_secs(8))
      .connect_with(opts)
      .await
      .map_err(|e| format!("PostgreSQL-Verbindung fehlgeschlagen: {e}"))?;
    guard.insert(key.to_string(), pool.clone());
    Ok(pool)
  }

  pub async fn get_or_create_mysql(
    &self,
    key: &str,
    opts: MySqlConnectOptions,
  ) -> Result<MySqlPool, String> {
    let mut guard = self.mysql_pools.lock().await;
    if let Some(existing) = guard.get(key) {
      if !existing.is_closed() {
        return Ok(existing.clone());
      }
    }
    let pool = MySqlPoolOptions::new()
      .max_connections(5)
      .acquire_timeout(std::time::Duration::from_secs(8))
      .connect_with(opts)
      .await
      .map_err(|e| format!("MySQL-Verbindung fehlgeschlagen: {e}"))?;
    guard.insert(key.to_string(), pool.clone());
    Ok(pool)
  }
}

#[tauri::command]
pub async fn clear_online_db_pool(
  registry: State<'_, OnlinePoolRegistry>,
  connection_id: String,
) -> Result<(), String> {
  if let Some(pool) = registry.pg_pools.lock().await.remove(&connection_id) {
    pool.close().await;
  }
  if let Some(pool) = registry.mysql_pools.lock().await.remove(&connection_id) {
    pool.close().await;
  }
  Ok(())
}
use tiberius::{AuthMethod, Client, Config, EncryptionLevel};
use tokio::net::TcpStream;
use tokio_util::compat::TokioAsyncWriteCompatExt;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineTestResult {
  pub success: bool,
  pub latency_ms: u128,
  pub server_version: String,
  pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineColumnMeta {
  pub name: String,
  pub col_type: String,
  pub is_primary_key: bool,
  pub allow_null: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineTableMeta {
  pub name: String,
  pub fields: Vec<OnlineColumnMeta>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineQueryResult {
  pub columns: Vec<String>,
  pub rows: Vec<Value>,
  pub rows_affected: u64,
  pub latency_ms: u128,
}

struct SshTunnelGuard {
  child: Child,
}

impl Drop for SshTunnelGuard {
  fn drop(&mut self) {
    let _ = self.child.kill();
    let _ = self.child.wait();
  }
}

fn open_ssh_tunnel_if_needed(
  profile: &DbConnectionProfile,
) -> Result<(String, u16, Option<SshTunnelGuard>), String> {
  let default_port = match profile.engine.as_str() {
    "postgres" => 5432,
    "mysql" => 3306,
    "mssql" => 1433,
    _ => 5432,
  };
  let db_port = if profile.port == 0 { default_port } else { profile.port };
  let db_host = profile.host.trim().to_string();

  if !profile.ssh_enabled {
    return Ok((db_host, db_port, None));
  }

  let ssh_host = profile
    .ssh_host
    .as_deref()
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .ok_or_else(|| "SSH-Tunnel aktiviert, aber kein SSH-Host angegeben.".to_string())?;
  let ssh_user = profile
    .ssh_user
    .as_deref()
    .map(str::trim)
    .filter(|s| !s.is_empty())
    .ok_or_else(|| "SSH-Tunnel aktiviert, aber kein SSH-Benutzer angegeben.".to_string())?;
  let ssh_port = profile.ssh_port.unwrap_or(22);

  let listener = TcpListener::bind("127.0.0.1:0")
    .map_err(|e| format!("Konnte keinen freien lokalen Tunnel-Port reservieren: {e}"))?;
  let local_port = listener
    .local_addr()
    .map_err(|e| format!("Lokaler Port nicht ermittelbar: {e}"))?
    .port();
  drop(listener);

  let forward_spec = format!("{local_port}:{db_host}:{db_port}");
  let target_spec = format!("{ssh_user}@{ssh_host}");
  let ssh_port_str = ssh_port.to_string();

  let mut cmd = Command::new("ssh");
  cmd
    .args([
      "-N",
      "-L",
      &forward_spec,
      "-p",
      &ssh_port_str,
      "-o",
      "BatchMode=yes",
      "-o",
      "StrictHostKeyChecking=no",
      "-o",
      "ConnectTimeout=6",
    ])
    .stdout(Stdio::null())
    .stderr(Stdio::piped());

  if let Some(key_path) = profile.ssh_key_path.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
    cmd.args(["-i", key_path]);
  }
  cmd.arg(&target_spec);

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x08000000);
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("SSH-Tunnel konnte nicht gestartet werden (OpenSSH erforderlich): {e}"))?;

  let local_addr = format!("127.0.0.1:{local_port}");
  for _ in 0..25 {
    if std::net::TcpStream::connect(&local_addr).is_ok() {
      return Ok(("127.0.0.1".to_string(), local_port, Some(SshTunnelGuard { child })));
    }
    if let Ok(Some(_)) = child.try_wait() {
      return Err("SSH-Tunnel wurde sofort beendet (SSH-Key oder Zugangsdaten prüfen).".to_string());
    }
    std::thread::sleep(std::time::Duration::from_millis(200));
  }

  let _ = child.kill();
  Err("SSH-Tunnel Timeout (Port konnte innerhalb von 5s nicht geöffnet werden).".to_string())
}

fn pg_connect_options(profile: &DbConnectionProfile, host: &str, port: u16) -> PgConnectOptions {
  let ssl = match profile.ssl_mode.as_str() {
    "require" => PgSslMode::Require,
    "prefer" => PgSslMode::Prefer,
    _ => PgSslMode::Disable,
  };
  PgConnectOptions::new()
    .host(host)
    .port(port)
    .database(profile.database.trim())
    .username(profile.username.trim())
    .password(&profile.password)
    .ssl_mode(ssl)
}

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

async fn connect_mssql(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
  let mut cfg = Config::new();
  cfg.host(host);
  cfg.port(port);
  cfg.database(profile.database.trim());
  cfg.authentication(AuthMethod::sql_server(profile.username.trim(), &profile.password));
  if profile.ssl_mode == "require" {
    cfg.encryption(EncryptionLevel::Required);
    cfg.trust_cert();
  } else {
    cfg.encryption(EncryptionLevel::NotSupported);
  }

  let tcp = TcpStream::connect(cfg.get_addr())
    .await
    .map_err(|e| format!("MS SQL TCP-Verbindung fehlgeschlagen: {e}"))?;
  tcp.set_nodelay(true).ok();

  Client::connect(cfg, tcp.compat_write())
    .await
    .map_err(|e| format!("MS SQL Login/Handshake fehlgeschlagen: {e}"))
}

fn pg_row_to_json(row: &PgRow) -> (Vec<String>, Value) {
  let mut cols = Vec::new();
  let mut map = Map::new();
  for (idx, col) in row.columns().iter().enumerate() {
    let name = col.name().to_string();
    cols.push(name.clone());
    let type_name = col.type_info().name().to_uppercase();
    let val = if type_name.contains("BOOL") {
      row.try_get::<Option<bool>, _>(idx).ok().flatten().map(Value::Bool).unwrap_or(Value::Null)
    } else if type_name.contains("INT") {
      row
        .try_get::<Option<i64>, _>(idx)
        .ok()
        .flatten()
        .map(|v| json!(v))
        .or_else(|| row.try_get::<Option<i32>, _>(idx).ok().flatten().map(|v| json!(v)))
        .unwrap_or(Value::Null)
    } else if type_name.contains("FLOAT") || type_name.contains("NUMERIC") || type_name.contains("DOUBLE") {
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

fn tiberius_val_to_json(col_data: &tiberius::ColumnData<'_>) -> Value {
  use tiberius::ColumnData;
  match col_data {
    ColumnData::U8(Some(v)) => json!(v),
    ColumnData::I16(Some(v)) => json!(v),
    ColumnData::I32(Some(v)) => json!(v),
    ColumnData::I64(Some(v)) => json!(v),
    ColumnData::F32(Some(v)) => json!(v),
    ColumnData::F64(Some(v)) => json!(v),
    ColumnData::Bit(Some(v)) => Value::Bool(*v),
    ColumnData::String(Some(s)) => Value::String(s.to_string()),
    ColumnData::Guid(Some(g)) => Value::String(g.to_string()),
    _ => Value::Null,
  }
}

#[tauri::command]
pub async fn online_db_test_connection(
  app: AppHandle,
  profile: DbConnectionProfile,
) -> Result<OnlineTestResult, String> {
  let started = Instant::now();
  let (host, port, _tunnel) = open_ssh_tunnel_if_needed(&profile)?;

  let server_version = match profile.engine.as_str() {
    "postgres" => {
      let opts = pg_connect_options(&profile, &host, port);
      let pool = PgPoolOptions::new()
        .max_connections(1)
        .acquire_timeout(std::time::Duration::from_secs(8))
        .connect_with(opts)
        .await
        .map_err(|e| format!("PostgreSQL-Verbindung fehlgeschlagen: {e}"))?;
      let row: (String,) = sqlx::query_as("SELECT version()")
        .fetch_one(&pool)
        .await
        .map_err(|e| format!("PostgreSQL-Abfrage fehlgeschlagen: {e}"))?;
      pool.close().await;
      row.0
    }
    "mysql" => {
      let opts = mysql_connect_options(&profile, &host, port);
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
      format!("MySQL/MariaDB {}", row.0)
    }
    "mssql" => {
      let mut client = connect_mssql(&profile, &host, port).await?;
      let stream = client
        .simple_query("SELECT @@VERSION AS ver")
        .await
        .map_err(|e| format!("MS SQL Abfrage fehlgeschlagen: {e}"))?;
      let row = stream
        .into_row()
        .await
        .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
      row
        .and_then(|r| r.get::<&str, _>(0).map(|s| s.lines().next().unwrap_or(s).to_string()))
        .unwrap_or_else(|| "Microsoft SQL Server".to_string())
    }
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
  let mut tables_map: std::collections::BTreeMap<String, Vec<OnlineColumnMeta>> =
    std::collections::BTreeMap::new();

  match profile.engine.as_str() {
    "postgres" => {
      let opts = pg_connect_options(&profile, &host, port);
      let pool = PgPoolOptions::new()
        .max_connections(1)
        .connect_with(opts)
        .await
        .map_err(|e| format!("PostgreSQL-Verbindung fehlgeschlagen: {e}"))?;
      let rows: Vec<(String, String, String, String)> = sqlx::query_as(
        "SELECT c.table_name, c.column_name, c.data_type, c.is_nullable
         FROM information_schema.columns c
         JOIN information_schema.tables t
           ON c.table_schema = t.table_schema AND c.table_name = t.table_name
         WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
         ORDER BY c.table_name, c.ordinal_position",
      )
      .fetch_all(&pool)
      .await
      .map_err(|e| format!("Schema-Abfrage fehlgeschlagen: {e}"))?;
      for (tname, cname, dtype, nullable) in rows {
        tables_map.entry(tname).or_default().push(OnlineColumnMeta {
          name: cname,
          col_type: dtype.to_uppercase(),
          is_primary_key: false,
          allow_null: nullable.eq_ignore_ascii_case("YES"),
        });
      }
      pool.close().await;
    }
    "mysql" => {
      let opts = mysql_connect_options(&profile, &host, port);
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
    }
    "mssql" => {
      let mut client = connect_mssql(&profile, &host, port).await?;
      let stream = client
        .simple_query(
          "SELECT c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE
           FROM INFORMATION_SCHEMA.COLUMNS c
           JOIN INFORMATION_SCHEMA.TABLES t
             ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
           WHERE t.TABLE_TYPE = 'BASE TABLE'
           ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION",
        )
        .await
        .map_err(|e| format!("MS SQL Schema-Abfrage fehlgeschlagen: {e}"))?;
      let rows = stream
        .into_first_result()
        .await
        .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
      for r in rows {
        let tname = r.get::<&str, _>(0).unwrap_or_default().to_string();
        let cname = r.get::<&str, _>(1).unwrap_or_default().to_string();
        let dtype = r.get::<&str, _>(2).unwrap_or("VARCHAR").to_uppercase();
        let nullable = r.get::<&str, _>(3).unwrap_or("YES");
        tables_map.entry(tname).or_default().push(OnlineColumnMeta {
          name: cname,
          col_type: dtype,
          is_primary_key: false,
          allow_null: nullable.eq_ignore_ascii_case("YES"),
        });
      }
    }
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
  let mut columns = Vec::new();
  let mut json_rows = Vec::new();
  let mut rows_affected = 0u64;

  match profile.engine.as_str() {
    "postgres" => {
      let opts = pg_connect_options(&profile, &host, port);
      let use_persistent_pool = !profile.ssh_enabled && !profile.id.trim().is_empty();
      let pool = if use_persistent_pool {
        pool_registry.get_or_create_pg(&profile.id, opts).await?
      } else {
        PgPoolOptions::new()
          .max_connections(1)
          .connect_with(opts)
          .await
          .map_err(|e| format!("PostgreSQL-Verbindung fehlgeschlagen: {e}"))?
      };
      if safety.is_read_only_query {
        let fetched = sqlx::query(sqlx::AssertSqlSafe(sql.as_str()))
          .fetch_all(&pool)
          .await
          .map_err(|e| format!("PostgreSQL Query-Fehler: {e}"))?;
        for r in &fetched {
          let (c, obj) = pg_row_to_json(r);
          if columns.is_empty() {
            columns = c;
          }
          json_rows.push(obj);
        }
      } else {
        let res = sqlx::query(sqlx::AssertSqlSafe(sql.as_str()))
          .execute(&pool)
          .await
          .map_err(|e| format!("PostgreSQL Execute-Fehler: {e}"))?;
        rows_affected = res.rows_affected();
      }
      if !use_persistent_pool {
        pool.close().await;
      }
    }
    "mysql" => {
      let opts = mysql_connect_options(&profile, &host, port);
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
      if safety.is_read_only_query {
        let fetched = sqlx::query(sqlx::AssertSqlSafe(sql.as_str()))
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
        let res = sqlx::query(sqlx::AssertSqlSafe(sql.as_str()))
          .execute(&pool)
          .await
          .map_err(|e| format!("MySQL Execute-Fehler: {e}"))?;
        rows_affected = res.rows_affected();
      }
      if !use_persistent_pool {
        pool.close().await;
      }
    }
    "mssql" => {
      let mut client = connect_mssql(&profile, &host, port).await?;
      if safety.is_read_only_query {
        let stream = client
          .simple_query(&sql)
          .await
          .map_err(|e| format!("MS SQL Query-Fehler: {e}"))?;
        let rows = stream
          .into_first_result()
          .await
          .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
        for r in rows {
          let row_cols: Vec<String> = r.columns().iter().map(|c| c.name().to_string()).collect();
          if columns.is_empty() {
            columns = row_cols.clone();
          }
          let mut map = Map::new();
          for (name, col_data) in row_cols.into_iter().zip(r.into_iter()) {
            map.insert(name, tiberius_val_to_json(&col_data));
          }
          json_rows.push(Value::Object(map));
        }
      } else {
        let res = client
          .execute(&sql, &[])
          .await
          .map_err(|e| format!("MS SQL Execute-Fehler: {e}"))?;
        rows_affected = res.total();
      }
    }
    other => return Err(format!("Unbekannte Engine: {other}")),
  }

  Ok(OnlineQueryResult {
    columns,
    rows: json_rows,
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
      "id": format!("tbl_{}_{}", t.name.to_lowercase(), SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)),
      "name": t.name,
      "fields": fields_json,
      "data": qres.rows
    }));
  }

  Ok(imported)
}
