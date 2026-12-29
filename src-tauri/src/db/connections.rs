use crate::system::files_secrets::{
  remove_secret_from_vault, store_secret_in_vault, unprotect_secret_dpapi,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbConnectionProfile {
  pub id: String,
  pub name: String,
  pub engine: String, // "postgres" | "mysql" | "mssql"
  pub host: String,
  pub port: u16,
  pub database: String,
  pub username: String,
  pub password: String,
  pub ssl_mode: String, // "disable" | "prefer" | "require"
  pub read_only: bool,
  pub ssh_enabled: bool,
  pub ssh_host: Option<String>,
  pub ssh_port: Option<u16>,
  pub ssh_user: Option<String>,
  pub ssh_key_path: Option<String>,
  pub last_connected_at_ms: Option<u64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlSafetyCheckResult {
  pub allowed: bool,
  pub requires_confirmation: bool,
  pub is_read_only_query: bool,
  pub reason: Option<String>,
}

fn resolve_db_connections_path(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join("db_connections.json"))
}

pub fn load_db_connections_inner(app: &AppHandle) -> Result<Vec<DbConnectionProfile>, String> {
  let path = resolve_db_connections_path(app)?;
  if !path.exists() {
    return Ok(Vec::new());
  }
  let raw = fs::read_to_string(&path)
    .map_err(|e| format!("Verbindungsprofile konnten nicht gelesen werden: {e}"))?;
  let mut list = serde_json::from_str::<Vec<DbConnectionProfile>>(&raw)
    .map_err(|e| format!("Verbindungsprofile-JSON ungültig: {e}"))?;
  for item in &mut list {
    if !item.password.is_empty() {
      if let Ok(plain) = unprotect_secret_dpapi(&item.password) {
        item.password = plain;
      }
    }
  }
  Ok(list)
}

pub fn save_db_connections_inner(
  app: &AppHandle,
  list: &[DbConnectionProfile],
) -> Result<(), String> {
  let path = resolve_db_connections_path(app)?;
  let mut encrypted = list.to_vec();
  for item in &mut encrypted {
    if !item.password.is_empty() {
      let (vault_ref, _backend) =
        store_secret_in_vault(&format!("db_conn:{}", item.id), &item.password)?;
      item.password = vault_ref;
    }
  }
  let json = serde_json::to_string_pretty(&encrypted)
    .map_err(|e| format!("Verbindungsprofile konnten nicht serialisiert werden: {e}"))?;
  fs::write(&path, json)
    .map_err(|e| format!("Verbindungsprofile konnten nicht gespeichert werden: {e}"))
}

#[tauri::command]
pub fn list_db_connections(app: AppHandle) -> Result<Vec<DbConnectionProfile>, String> {
  load_db_connections_inner(&app)
}

#[tauri::command]
pub fn save_db_connection(
  app: AppHandle,
  mut profile: DbConnectionProfile,
) -> Result<Vec<DbConnectionProfile>, String> {
  if profile.host.trim().is_empty() {
    return Err("Bitte einen Hostnamen oder eine IP-Adresse angeben.".to_string());
  }
  if profile.id.trim().is_empty() {
    let ms = SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0);
    profile.id = format!("dbconn_{ms}");
  }
  let mut list = load_db_connections_inner(&app)?;
  if let Some(existing) = list.iter_mut().find(|p| p.id == profile.id) {
    *existing = profile;
  } else {
    list.push(profile);
  }
  save_db_connections_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn delete_db_connection(
  app: AppHandle,
  id: String,
) -> Result<Vec<DbConnectionProfile>, String> {
  remove_secret_from_vault("", Some(&format!("db_conn:{id}")));
  let mut list = load_db_connections_inner(&app)?;
  list.retain(|p| p.id != id);
  save_db_connections_inner(&app, &list)?;
  Ok(list)
}

pub fn evaluate_sql_safety(sql: &str, read_only: bool) -> SqlSafetyCheckResult {
  let trimmed = sql.trim();
  if trimmed.is_empty() {
    return SqlSafetyCheckResult {
      allowed: false,
      requires_confirmation: false,
      is_read_only_query: true,
      reason: Some("Leeres SQL-Statement.".to_string()),
    };
  }

  let upper = trimmed.to_uppercase();
  let write_keywords = [
    "INSERT ", "UPDATE ", "DELETE ", "DROP ", "TRUNCATE ", "ALTER ", "CREATE ", "REPLACE ",
    "GRANT ", "REVOKE ", "EXEC ", "MERGE ",
  ];
  let starts_read = upper.starts_with("SELECT")
    || upper.starts_with("SHOW")
    || upper.starts_with("DESCRIBE")
    || upper.starts_with("DESC ")
    || upper.starts_with("EXPLAIN")
    || upper.starts_with("PRAGMA")
    || upper.starts_with("WITH");

  let contains_write = write_keywords.iter().any(|kw| upper.contains(kw));
  let is_read_only_query = starts_read && !contains_write;

  if read_only && !is_read_only_query {
    return SqlSafetyCheckResult {
      allowed: false,
      requires_confirmation: false,
      is_read_only_query: false,
      reason: Some(
        "Verbindung ist im Read-Only-Modus. Schreibende oder strukturelle SQL-Befehle sind blockiert."
          .to_string(),
      ),
    };
  }

  if upper.contains("DROP ") || upper.contains("TRUNCATE ") || upper.contains("ALTER ") {
    return SqlSafetyCheckResult {
      allowed: true,
      requires_confirmation: true,
      is_read_only_query: false,
      reason: Some(
        "Destruktiver DDL-Befehl erkannt (DROP / TRUNCATE / ALTER). Bitte ausdrücklich bestätigen."
          .to_string(),
      ),
    };
  }

  if (upper.contains("DELETE ") || upper.contains("UPDATE ")) && !upper.contains(" WHERE ") {
    return SqlSafetyCheckResult {
      allowed: true,
      requires_confirmation: true,
      is_read_only_query: false,
      reason: Some(
        "DELETE oder UPDATE ohne WHERE-Bedingung betrifft alle Zeilen. Bitte ausdrücklich bestätigen."
          .to_string(),
      ),
    };
  }

  SqlSafetyCheckResult {
    allowed: true,
    requires_confirmation: false,
    is_read_only_query,
    reason: None,
  }
}

#[tauri::command]
pub fn check_sql_safety(sql: String, read_only: bool) -> SqlSafetyCheckResult {
  evaluate_sql_safety(&sql, read_only)
}
