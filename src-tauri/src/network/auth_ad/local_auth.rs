use super::crypto::{hash_password, needs_rehash, now_ms, verify_password};
use crate::system::files_secrets::protect_secret_dpapi;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalUserAccount {
  pub id: String,
  pub username: String,
  pub email: String,
  pub display_name: String,
  pub role: String, // "admin" | "editor" | "viewer"
  pub password_hash: String,
  pub created_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicUserInfo {
  pub id: String,
  pub username: String,
  pub email: String,
  pub display_name: String,
  pub role: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatusResult {
  pub has_admin: bool,
  pub user_count: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthLoginResult {
  pub success: bool,
  pub user: PublicUserInfo,
  pub token: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamProjectShare {
  pub project_id: String,
  pub member_emails: Vec<String>,
}

fn resolve_data_file(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join(filename))
}

fn load_users(app: &AppHandle) -> Vec<LocalUserAccount> {
  let Ok(path) = resolve_data_file(app, "users.json") else {
    return Vec::new();
  };
  if !path.exists() {
    return Vec::new();
  }
  fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default()
}

fn save_users(app: &AppHandle, list: &[LocalUserAccount]) -> Result<(), String> {
  let path = resolve_data_file(app, "users.json")?;
  let json = serde_json::to_string_pretty(list).map_err(|e| format!("Serialisierungsfehler: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Benutzer konnten nicht gespeichert werden: {e}"))
}

fn to_public(u: &LocalUserAccount) -> PublicUserInfo {
  PublicUserInfo {
    id: u.id.clone(),
    username: u.username.clone(),
    email: u.email.clone(),
    display_name: u.display_name.clone(),
    role: u.role.clone(),
  }
}

#[tauri::command]
pub fn auth_get_status(app: AppHandle) -> AuthStatusResult {
  let users = load_users(&app);
  AuthStatusResult {
    has_admin: users.iter().any(|u| u.role == "admin"),
    user_count: users.len(),
  }
}

#[tauri::command]
pub fn auth_setup_admin(
  app: AppHandle,
  username: String,
  email: String,
  password: String,
) -> Result<AuthLoginResult, String> {
  let mut users = load_users(&app);
  if users.iter().any(|u| u.role == "admin") {
    return Err("Ein Administrator existiert bereits.".to_string());
  }
  let ms = now_ms();
  let user = LocalUserAccount {
    id: format!("usr_{ms}"),
    username: username.trim().to_string(),
    email: email.trim().to_lowercase(),
    display_name: username.trim().to_string(),
    role: "admin".to_string(),
    password_hash: hash_password(&password)?,
    created_at_ms: ms,
  };
  let pub_info = to_public(&user);
  users.push(user);
  save_users(&app, &users)?;
  let token = protect_secret_dpapi(&format!("{}:{}", pub_info.id, ms))?;
  Ok(AuthLoginResult {
    success: true,
    user: pub_info,
    token,
  })
}

#[tauri::command]
pub fn auth_register_user(
  app: AppHandle,
  username: String,
  email: String,
  password: String,
  role: Option<String>,
) -> Result<PublicUserInfo, String> {
  let mut users = load_users(&app);
  let mail = email.trim().to_lowercase();
  if users.iter().any(|u| u.email == mail) {
    return Err("Diese E-Mail-Adresse ist bereits registriert.".to_string());
  }
  let ms = now_ms();
  let user = LocalUserAccount {
    id: format!("usr_{ms}"),
    username: username.trim().to_string(),
    email: mail,
    display_name: username.trim().to_string(),
    role: role.unwrap_or_else(|| "editor".to_string()),
    password_hash: hash_password(&password)?,
    created_at_ms: ms,
  };
  let pub_info = to_public(&user);
  users.push(user);
  save_users(&app, &users)?;
  Ok(pub_info)
}

#[tauri::command]
pub fn auth_login(
  app: AppHandle,
  email_or_username: String,
  password: String,
) -> Result<AuthLoginResult, String> {
  let mut users = load_users(&app);
  let key = email_or_username.trim().to_lowercase();
  let idx = users
    .iter()
    .position(|u| u.email == key || u.username.to_lowercase() == key)
    .ok_or_else(|| "Benutzer nicht gefunden.".to_string())?;
  let stored = users[idx].password_hash.clone();
  verify_and_upgrade(&password, &stored, |hash| {
    users[idx].password_hash = hash;
    save_users(&app, &users)
  })?;
  let user = &users[idx];
  let token = protect_secret_dpapi(&format!("{}:{}", user.id, now_ms()))?;
  Ok(AuthLoginResult {
    success: true,
    user: to_public(user),
    token,
  })
}

#[tauri::command]
pub fn list_team_members(app: AppHandle) -> Vec<PublicUserInfo> {
  load_users(&app).iter().map(to_public).collect()
}

#[tauri::command]
pub fn delete_team_member(app: AppHandle, email: String) -> Result<Vec<PublicUserInfo>, String> {
  let mut users = load_users(&app);
  let mail = email.trim().to_lowercase();
  users.retain(|u| u.email != mail);
  save_users(&app, &users)?;
  Ok(users.iter().map(to_public).collect())
}

#[tauri::command]
pub fn list_team_project_shares(app: AppHandle) -> Vec<TeamProjectShare> {
  let Ok(path) = resolve_data_file(&app, "team_shares.json") else {
    return Vec::new();
  };
  if !path.exists() {
    return Vec::new();
  }
  fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default()
}

#[tauri::command]
pub fn assign_team_project_member(
  app: AppHandle,
  project_id: String,
  email: String,
) -> Result<Vec<TeamProjectShare>, String> {
  let mut shares = list_team_project_shares(app.clone());
  let mail = email.trim().to_lowercase();
  if let Some(entry) = shares.iter_mut().find(|s| s.project_id == project_id) {
    if !entry.member_emails.contains(&mail) {
      entry.member_emails.push(mail);
    }
  } else {
    shares.push(TeamProjectShare {
      project_id,
      member_emails: vec![mail],
    });
  }
  let path = resolve_data_file(&app, "team_shares.json")?;
  let json = serde_json::to_string_pretty(&shares).map_err(|e| format!("Fehler: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
  Ok(shares)
}

fn verify_and_upgrade(
  password: &str,
  stored: &str,
  save: impl FnOnce(String) -> Result<(), String>,
) -> Result<(), String> {
  if !verify_password(password, stored) {
    return Err("Ungültiges Passwort.".into());
  }
  if needs_rehash(stored) && hash_password(password).and_then(save).is_err() {
    // Keep an otherwise valid login usable and retry the upgrade on the next login.
    log::warn!("Lokaler Passwort-Hash konnte nicht aktualisiert werden.");
  }
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;
  use sha2::{Digest, Sha256};

  #[test]
  fn legacy_login_upgrades_only_after_verification_and_persists_once() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.hash");
    let legacy = format!("s123:{:x}", Sha256::digest(b"s123:demo"));
    fs::write(&path, &legacy).unwrap();
    let save = |hash: String| fs::write(&path, hash).map_err(|e| e.to_string());
    assert!(verify_and_upgrade("wrong", &legacy, save).is_err());
    assert_eq!(fs::read_to_string(&path).unwrap(), legacy);
    verify_and_upgrade("demo", &legacy, |_| Err("write failed".into())).unwrap();
    assert_eq!(fs::read_to_string(&path).unwrap(), legacy);
    verify_and_upgrade("demo", &legacy, save).unwrap();
    let upgraded = fs::read_to_string(&path).unwrap();
    assert!(upgraded.starts_with("$argon2id$"));
    verify_and_upgrade("demo", &upgraded, |_| panic!("unexpected second upgrade")).unwrap();
  }
}
