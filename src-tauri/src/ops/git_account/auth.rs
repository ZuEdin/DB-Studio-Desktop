use crate::system::files_secrets::{
  remove_secret_from_vault, store_secret_in_vault, unprotect_secret_dpapi,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const GIT_ACCOUNT_FILE: &str = "git_account.json";

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct StoredGitAccount {
  pub provider: String, // "github" | "gitlab" | "custom"
  pub base_url: String,
  pub username: String,
  pub display_name: String,
  pub email: String,
  pub avatar_url: Option<String>,
  pub encrypted_token: String,
  pub default_repo_url: Option<String>,
  pub default_branch: Option<String>,
  pub connected_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitAccountPublic {
  pub connected: bool,
  pub provider: String,
  pub base_url: String,
  pub username: String,
  pub display_name: String,
  pub email: String,
  pub avatar_url: Option<String>,
  pub default_repo_url: Option<String>,
  pub default_branch: String,
  pub has_token: bool,
  pub token_preview: String,
  pub connected_at_ms: u64,
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn mask_token(plain: &str) -> String {
  let trimmed = plain.trim();
  if trimmed.len() <= 8 {
    return "••••••••".to_string();
  }
  let prefix: String = trimmed.chars().take(4).collect();
  let suffix: String = trimmed.chars().rev().take(4).collect::<String>().chars().rev().collect();
  format!("{prefix}••••{suffix}")
}

fn account_file_path(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Konnte AppData-Verzeichnis nicht auflösen: {e}"))?;
  if !base.exists() {
    fs::create_dir_all(&base).map_err(|e| format!("Konnte AppData-Verzeichnis nicht anlegen: {e}"))?;
  }
  Ok(base.join(GIT_ACCOUNT_FILE))
}

pub(super) fn load_stored_account(app: &AppHandle) -> Result<Option<StoredGitAccount>, String> {
  let path = account_file_path(app)?;
  if !path.is_file() {
    return Ok(None);
  }
  let raw = fs::read_to_string(&path).map_err(|e| format!("Konnte Git-Konto nicht lesen: {e}"))?;
  let parsed: StoredGitAccount =
    serde_json::from_str(&raw).map_err(|e| format!("Ungültiges Git-Konto-Format: {e}"))?;
  Ok(Some(parsed))
}

pub(super) fn save_stored_account(app: &AppHandle, account: &StoredGitAccount) -> Result<(), String> {
  let path = account_file_path(app)?;
  let json_str = serde_json::to_string_pretty(account)
    .map_err(|e| format!("Konnte Git-Konto nicht serialisieren: {e}"))?;
  fs::write(&path, json_str).map_err(|e| format!("Konnte Git-Konto nicht speichern: {e}"))?;
  Ok(())
}

fn to_public_account(stored: &StoredGitAccount) -> GitAccountPublic {
  let plain = unprotect_secret_dpapi(&stored.encrypted_token).unwrap_or_default();
  GitAccountPublic {
    connected: true,
    provider: stored.provider.clone(),
    base_url: stored.base_url.clone(),
    username: stored.username.clone(),
    display_name: stored.display_name.clone(),
    email: stored.email.clone(),
    avatar_url: stored.avatar_url.clone(),
    default_repo_url: stored.default_repo_url.clone(),
    default_branch: stored
      .default_branch
      .clone()
      .filter(|b| !b.trim().is_empty())
      .unwrap_or_else(|| "main".to_string()),
    has_token: !plain.trim().is_empty(),
    token_preview: mask_token(&plain),
    connected_at_ms: stored.connected_at_ms,
  }
}

#[tauri::command]
pub fn get_git_account(app: AppHandle) -> Result<Option<GitAccountPublic>, String> {
  let Some(stored) = load_stored_account(&app)? else {
    return Ok(None);
  };
  Ok(Some(to_public_account(&stored)))
}

#[tauri::command]
pub fn disconnect_git_account(app: AppHandle) -> Result<bool, String> {
  if let Ok(Some(existing)) = load_stored_account(&app) {
    remove_secret_from_vault(&existing.encrypted_token, Some("git_account_token"));
  }
  let path = account_file_path(&app)?;
  if path.is_file() {
    fs::remove_file(&path).map_err(|e| format!("Konnte Git-Konto nicht entfernen: {e}"))?;
  }
  Ok(true)
}

#[tauri::command]
pub async fn connect_git_account(
  app: AppHandle,
  provider: String,
  token: String,
  base_url: Option<String>,
  username_override: Option<String>,
  email_override: Option<String>,
) -> Result<GitAccountPublic, String> {
  let prov = provider.trim().to_ascii_lowercase();
  let tok = token.trim().to_string();
  if tok.is_empty() {
    return Err("Bitte ein gültiges Personal Access Token (PAT) eingeben.".to_string());
  }

  let existing = load_stored_account(&app).ok().flatten();
  let client = reqwest::Client::new();

  let (resolved_base, username, display_name, email, avatar_url) = if prov == "github" {
    let res = client
      .get("https://api.github.com/user")
      .header("Authorization", format!("Bearer {tok}"))
      .header("User-Agent", "DB-Studio-Pro-Desktop")
      .header("Accept", "application/vnd.github+json")
      .send()
      .await
      .map_err(|e| format!("GitHub-Verbindung fehlgeschlagen: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitHub-Antwort konnte nicht gelesen werden: {e}"))?;
    if !status.is_success() {
      let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Ungültiges Token");
      return Err(format!("GitHub Anmeldung fehlgeschlagen ({status}): {msg}"));
    }
    let login = body.get("login").and_then(|v| v.as_str()).unwrap_or_default().to_string();
    let name = body
      .get("name")
      .and_then(|v| v.as_str())
      .filter(|s| !s.trim().is_empty())
      .unwrap_or(&login)
      .to_string();
    let mut mail = email_override
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .map(str::to_string)
      .or_else(|| body.get("email").and_then(|v| v.as_str()).map(str::to_string))
      .unwrap_or_default();
    if mail.is_empty() && !login.is_empty() {
      mail = format!("{login}@users.noreply.github.com");
    }
    let avatar = body.get("avatar_url").and_then(|v| v.as_str()).map(str::to_string);
    ("https://github.com".to_string(), login, name, mail, avatar)
  } else if prov == "gitlab" {
    let base = base_url
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .unwrap_or("https://gitlab.com")
      .trim_end_matches('/')
      .to_string();
    let res = client
      .get(format!("{base}/api/v4/user"))
      .header("PRIVATE-TOKEN", &tok)
      .send()
      .await
      .map_err(|e| format!("GitLab-Verbindung fehlgeschlagen: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitLab-Antwort konnte nicht gelesen werden: {e}"))?;
    if !status.is_success() {
      let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Ungültiges Token");
      return Err(format!("GitLab Anmeldung fehlgeschlagen ({status}): {msg}"));
    }
    let login = body.get("username").and_then(|v| v.as_str()).unwrap_or_default().to_string();
    let name = body
      .get("name")
      .and_then(|v| v.as_str())
      .filter(|s| !s.trim().is_empty())
      .unwrap_or(&login)
      .to_string();
    let mail = email_override
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .map(str::to_string)
      .or_else(|| body.get("email").and_then(|v| v.as_str()).map(str::to_string))
      .unwrap_or_else(|| format!("{login}@users.noreply.gitlab.com"));
    let avatar = body.get("avatar_url").and_then(|v| v.as_str()).map(str::to_string);
    (base, login, name, mail, avatar)
  } else {
    let base = base_url
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .ok_or_else(|| "Bitte die Git-Server-URL angeben (z. B. https://git.firma.de).".to_string())?
      .trim_end_matches('/')
      .to_string();
    let login = username_override
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .ok_or_else(|| "Bitte einen Git-Benutzernamen angeben.".to_string())?
      .to_string();
    let mail = email_override
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .map(str::to_string)
      .unwrap_or_else(|| format!("{login}@local"));
    (base, login.clone(), login, mail, None)
  };

  let (encrypted_token, _vault_backend) = store_secret_in_vault("git_account_token", &tok)?;
  let stored = StoredGitAccount {
    provider: prov,
    base_url: resolved_base,
    username,
    display_name,
    email,
    avatar_url,
    encrypted_token,
    default_repo_url: existing.as_ref().and_then(|e| e.default_repo_url.clone()),
    default_branch: existing
      .as_ref()
      .and_then(|e| e.default_branch.clone())
      .or_else(|| Some("main".to_string())),
    connected_at_ms: now_ms(),
  };
  save_stored_account(&app, &stored)?;
  Ok(to_public_account(&stored))
}
