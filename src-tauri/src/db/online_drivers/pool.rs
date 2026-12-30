use crate::db::connections::DbConnectionProfile;
use serde::Serialize;
use serde_json::Value;
use sqlx::mysql::{MySqlConnectOptions, MySqlPool, MySqlPoolOptions};
use sqlx::postgres::{PgConnectOptions, PgPool, PgPoolOptions};
use std::collections::HashMap;
use std::net::TcpListener;
use std::process::{Child, Command, Stdio};
use tauri::State;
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

pub(super) struct SshTunnelGuard {
  child: Child,
}

impl Drop for SshTunnelGuard {
  fn drop(&mut self) {
    let _ = self.child.kill();
    let _ = self.child.wait();
  }
}

pub(super) fn open_ssh_tunnel_if_needed(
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
    cmd.creation_flags(0x0800_0000);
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
