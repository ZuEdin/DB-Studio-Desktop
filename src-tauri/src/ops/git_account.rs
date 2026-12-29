use crate::system::files_secrets::{
  remove_secret_from_vault, store_secret_in_vault, unprotect_secret_dpapi,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const GIT_ACCOUNT_FILE: &str = "git_account.json";

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredGitAccount {
  provider: String, // "github" | "gitlab" | "custom"
  base_url: String,
  username: String,
  display_name: String,
  email: String,
  avatar_url: Option<String>,
  encrypted_token: String,
  default_repo_url: Option<String>,
  default_branch: Option<String>,
  connected_at_ms: u64,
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

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitRemoteRepoInfo {
  pub name: String,
  pub full_name: String,
  pub clone_url: String,
  pub html_url: String,
  pub default_branch: String,
  pub is_private: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitPublishFileEntry {
  pub path: String,
  pub content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitPublishResult {
  pub success: bool,
  pub target_dir: String,
  pub files_written: usize,
  pub branch: String,
  pub remote_url: String,
  pub message: String,
  pub stdout: String,
  pub stderr: String,
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn b64_encode(bytes: &[u8]) -> String {
  const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
  for chunk in bytes.chunks(3) {
    let b0 = chunk[0] as u32;
    let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
    let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
    let n = (b0 << 16) | (b1 << 8) | b2;
    out.push(TABLE[((n >> 18) & 63) as usize] as char);
    out.push(TABLE[((n >> 12) & 63) as usize] as char);
    out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
    out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
  }
  out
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

fn load_stored_account(app: &AppHandle) -> Result<Option<StoredGitAccount>, String> {
  let path = account_file_path(app)?;
  if !path.is_file() {
    return Ok(None);
  }
  let raw = fs::read_to_string(&path).map_err(|e| format!("Konnte Git-Konto nicht lesen: {e}"))?;
  let parsed: StoredGitAccount =
    serde_json::from_str(&raw).map_err(|e| format!("Ungültiges Git-Konto-Format: {e}"))?;
  Ok(Some(parsed))
}

fn save_stored_account(app: &AppHandle, account: &StoredGitAccount) -> Result<(), String> {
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

fn run_git_direct(dir: &Path, args: &[&str], extra_header: Option<&str>) -> Result<(bool, String, String), String> {
  let mut cmd = Command::new("git");
  if let Some(hdr) = extra_header {
    cmd.arg("-c").arg(format!("http.extraheader={hdr}"));
  }
  cmd
    .args(args)
    .current_dir(dir)
    .env("GIT_TERMINAL_PROMPT", "0");

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0800_0000);
  }

  let output = cmd
    .output()
    .map_err(|e| format!("Git konnte nicht ausgeführt werden (ist Git installiert?): {e}"))?;
  Ok((
    output.status.success(),
    String::from_utf8_lossy(&output.stdout).trim().to_string(),
    String::from_utf8_lossy(&output.stderr).trim().to_string(),
  ))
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

#[tauri::command]
pub async fn list_git_remote_repos(app: AppHandle) -> Result<Vec<GitRemoteRepoInfo>, String> {
  let stored = load_stored_account(&app)?
    .ok_or_else(|| "Kein Git-Konto verbunden. Bitte zuerst unter Datei → Konten → Git anmelden.".to_string())?;
  let tok = unprotect_secret_dpapi(&stored.encrypted_token)?;
  if tok.trim().is_empty() {
    return Err("Gespeichertes Git-Token ist leer. Bitte erneut anmelden.".to_string());
  }

  let client = reqwest::Client::new();
  if stored.provider == "github" {
    let res = client
      .get("https://api.github.com/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator")
      .header("Authorization", format!("Bearer {tok}"))
      .header("User-Agent", "DB-Studio-Pro-Desktop")
      .header("Accept", "application/vnd.github+json")
      .send()
      .await
      .map_err(|e| format!("GitHub-Repos konnten nicht geladen werden: {e}"))?;
    let status = res.status();
    let arr: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitHub-Antwort ungültig: {e}"))?;
    if !status.is_success() {
      return Err(format!("GitHub Fehler ({status}) beim Laden der Repositories."));
    }
    let repos = arr
      .as_array()
      .cloned()
      .unwrap_or_default()
      .into_iter()
      .map(|item| GitRemoteRepoInfo {
        name: item.get("name").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        full_name: item.get("full_name").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        clone_url: item.get("clone_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        html_url: item.get("html_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        default_branch: item
          .get("default_branch")
          .and_then(|v| v.as_str())
          .unwrap_or("main")
          .to_string(),
        is_private: item.get("private").and_then(|v| v.as_bool()).unwrap_or(true),
      })
      .collect();
    Ok(repos)
  } else if stored.provider == "gitlab" {
    let base = stored.base_url.trim_end_matches('/');
    let res = client
      .get(format!("{base}/api/v4/projects?membership=true&order_by=updated_at&per_page=50"))
      .header("PRIVATE-TOKEN", &tok)
      .send()
      .await
      .map_err(|e| format!("GitLab-Projekte konnten nicht geladen werden: {e}"))?;
    let status = res.status();
    let arr: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitLab-Antwort ungültig: {e}"))?;
    if !status.is_success() {
      return Err(format!("GitLab Fehler ({status}) beim Laden der Projekte."));
    }
    let repos = arr
      .as_array()
      .cloned()
      .unwrap_or_default()
      .into_iter()
      .map(|item| GitRemoteRepoInfo {
        name: item.get("name").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        full_name: item
          .get("path_with_namespace")
          .and_then(|v| v.as_str())
          .unwrap_or_default()
          .to_string(),
        clone_url: item
          .get("http_url_to_repo")
          .and_then(|v| v.as_str())
          .unwrap_or_default()
          .to_string(),
        html_url: item.get("web_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
        default_branch: item
          .get("default_branch")
          .and_then(|v| v.as_str())
          .unwrap_or("main")
          .to_string(),
        is_private: item.get("visibility").and_then(|v| v.as_str()).unwrap_or("private") != "public",
      })
      .collect();
    Ok(repos)
  } else {
    Ok(Vec::new())
  }
}

#[tauri::command]
pub async fn create_git_repo_with_account(
  app: AppHandle,
  repo_name: String,
  is_private: bool,
) -> Result<GitRemoteRepoInfo, String> {
  let mut stored = load_stored_account(&app)?
    .ok_or_else(|| "Kein Git-Konto verbunden. Bitte zuerst anmelden.".to_string())?;
  let tok = unprotect_secret_dpapi(&stored.encrypted_token)?;
  let name = repo_name.trim();
  if name.is_empty() {
    return Err("Bitte einen Repository-Namen eingeben.".to_string());
  }

  let client = reqwest::Client::new();
  let created = if stored.provider == "gitlab" {
    let base = stored.base_url.trim_end_matches('/');
    let res = client
      .post(format!("{base}/api/v4/projects"))
      .header("PRIVATE-TOKEN", &tok)
      .json(&json!({
        "name": name,
        "visibility": if is_private { "private" } else { "public" }
      }))
      .send()
      .await
      .map_err(|e| format!("GitLab-API Fehler: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
      return Err(format!("GitLab Fehler ({status}): {body}"));
    }
    GitRemoteRepoInfo {
      name: body.get("name").and_then(|v| v.as_str()).unwrap_or(name).to_string(),
      full_name: body
        .get("path_with_namespace")
        .and_then(|v| v.as_str())
        .unwrap_or(name)
        .to_string(),
      clone_url: body
        .get("http_url_to_repo")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string(),
      html_url: body.get("web_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
      default_branch: body
        .get("default_branch")
        .and_then(|v| v.as_str())
        .unwrap_or("main")
        .to_string(),
      is_private,
    }
  } else if stored.provider == "github" {
    let res = client
      .post("https://api.github.com/user/repos")
      .header("Authorization", format!("Bearer {tok}"))
      .header("User-Agent", "DB-Studio-Pro-Desktop")
      .header("Accept", "application/vnd.github+json")
      .json(&json!({
        "name": name,
        "private": is_private,
        "auto_init": false
      }))
      .send()
      .await
      .map_err(|e| format!("GitHub-API Fehler: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
      let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Unbekannter Fehler");
      return Err(format!("GitHub Fehler ({status}): {msg}"));
    }
    GitRemoteRepoInfo {
      name: body.get("name").and_then(|v| v.as_str()).unwrap_or(name).to_string(),
      full_name: body.get("full_name").and_then(|v| v.as_str()).unwrap_or(name).to_string(),
      clone_url: body.get("clone_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
      html_url: body.get("html_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
      default_branch: body
        .get("default_branch")
        .and_then(|v| v.as_str())
        .unwrap_or("main")
        .to_string(),
      is_private,
    }
  } else {
    return Err("Automatisches Erstellen von Repositories wird für GitHub und GitLab unterstützt. Bei eigenen Servern bitte die Repository-URL direkt eingeben.".to_string());
  };

  if !created.clone_url.is_empty() {
    stored.default_repo_url = Some(created.clone_url.clone());
    let _ = save_stored_account(&app, &stored);
  }

  Ok(created)
}

#[tauri::command]
pub fn git_publish_project_files(
  app: AppHandle,
  project_name: String,
  target_dir: Option<String>,
  remote_url: String,
  branch: String,
  commit_message: String,
  files: Vec<GitPublishFileEntry>,
) -> Result<GitPublishResult, String> {
  let mut stored = load_stored_account(&app)?
    .ok_or_else(|| "Kein Git-Konto verbunden. Bitte zuerst unter Datei → Konten → Git anmelden.".to_string())?;
  let tok = unprotect_secret_dpapi(&stored.encrypted_token)?;
  if tok.trim().is_empty() {
    return Err("Gespeichertes Git-Token fehlt. Bitte erneut anmelden.".to_string());
  }

  let clean_remote = remote_url.trim().to_string();
  if clean_remote.is_empty() {
    return Err("Bitte eine Git-Repository-URL auswählen oder eingeben.".to_string());
  }
  let clean_branch = if branch.trim().is_empty() {
    "main".to_string()
  } else {
    branch.trim().to_string()
  };

  // Zielordner bestimmen: entweder übergebener Projektordner oder eigener Git-Workspace im AppData
  let root = match target_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
    Some(dir) => PathBuf::from(dir),
    None => {
      let slug: String = project_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
      let safe_slug = if slug.trim_matches('_').is_empty() {
        "db_studio_project".to_string()
      } else {
        slug
      };
      app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Konnte AppData-Verzeichnis nicht auflösen: {e}"))?
        .join("git_workspaces")
        .join(safe_slug)
    }
  };

  if !root.exists() {
    fs::create_dir_all(&root).map_err(|e| format!("Konnte Git-Ordner nicht anlegen: {e}"))?;
  }

  // .git initialisieren falls noch nicht vorhanden
  if !root.join(".git").exists() {
    let (ok, _out, err) = run_git_direct(&root, &["init", "-b", &clean_branch], None)?;
    if !ok {
      // Fallback für ältere Git-Versionen ohne -b
      let (ok2, _out2, err2) = run_git_direct(&root, &["init"], None)?;
      if !ok2 {
        return Err(format!("git init fehlgeschlagen: {err} {err2}"));
      }
    }
  }

  // Standard-.gitignore anlegen (ohne sensible/große Build-Ordner)
  let gitignore_path = root.join(".gitignore");
  if !gitignore_path.exists() {
    let _ = fs::write(
      &gitignore_path,
      "node_modules/\nvendor/\n.venv/\nbin/\nobj/\ntarget/\ndist/\n.env\n*.log\n*.db-wal\n*.db-shm\n",
    );
  }

  // Dateien schreiben (sicher gegen Path Traversal)
  let mut files_written = 0usize;
  for file in &files {
    let normalized = file.path.replace('\\', "/");
    let rel = PathBuf::from(normalized.trim_start_matches('/'));
    if rel.is_absolute()
      || rel
        .components()
        .any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_)))
    {
      continue;
    }
    let full_path = root.join(&rel);
    if let Some(parent) = full_path.parent() {
      let _ = fs::create_dir_all(parent);
    }
    fs::write(&full_path, &file.content)
      .map_err(|e| format!("Fehler beim Schreiben von {}: {e}", full_path.display()))?;
    files_written += 1;
  }

  // Git-Identität im lokalen Repo setzen (aus dauerhaftem Konto)
  if !stored.display_name.trim().is_empty() {
    let _ = run_git_direct(&root, &["config", "user.name", &stored.display_name], None);
  }
  if !stored.email.trim().is_empty() {
    let _ = run_git_direct(&root, &["config", "user.email", &stored.email], None);
  }

  // Branch sicherstellen
  let _ = run_git_direct(&root, &["checkout", "-B", &clean_branch], None);

  // Remote 'origin' ohne Token setzen
  let (has_origin, _, _) = run_git_direct(&root, &["remote", "get-url", "origin"], None)?;
  if has_origin {
    let _ = run_git_direct(&root, &["remote", "set-url", "origin", &clean_remote], None)?;
  } else {
    let _ = run_git_direct(&root, &["remote", "add", "origin", &clean_remote], None)?;
  }

  // Stage & Commit
  let (add_ok, _add_out, add_err) = run_git_direct(&root, &["add", "-A"], None)?;
  if !add_ok {
    return Err(format!("git add fehlgeschlagen: {add_err}"));
  }

  let msg = if commit_message.trim().is_empty() {
    "DB Studio Pro Sync (Schema, Frontend, Backend)"
  } else {
    commit_message.trim()
  };
  let (commit_ok, commit_out, commit_err) = run_git_direct(&root, &["commit", "-m", msg], None)?;
  let nothing_to_commit = commit_out.contains("nothing to commit")
    || commit_err.contains("nothing to commit")
    || commit_out.contains("nichts zu committen");
  if !commit_ok && !nothing_to_commit {
    return Err(format!("git commit fehlgeschlagen: {commit_err} {commit_out}"));
  }

  // Authentifizierter Push über temporären HTTP-Authorization-Header (Token wird NICHT in .git/config gespeichert!)
  let auth_user = if stored.provider == "gitlab" {
    "oauth2"
  } else if !stored.username.trim().is_empty() {
    stored.username.as_str()
  } else {
    "x-access-token"
  };
  let basic_b64 = b64_encode(format!("{auth_user}:{tok}").as_bytes());
  let auth_header = format!("Authorization: Basic {basic_b64}");

  let (push_ok, push_out, push_err) =
    run_git_direct(&root, &["push", "-u", "origin", &clean_branch], Some(&auth_header))?;

  // Zuletzt genutztes Repo & Branch merken
  stored.default_repo_url = Some(clean_remote.clone());
  stored.default_branch = Some(clean_branch.clone());
  let _ = save_stored_account(&app, &stored);

  let message = if push_ok {
    format!(
      "{files_written} Dateien erfolgreich auf '{clean_branch}' gepusht."
    )
  } else {
    format!(
      "Push fehlgeschlagen (lokaler Commit wurde gespeichert): {}",
      if !push_err.is_empty() { &push_err } else { &push_out }
    )
  };

  Ok(GitPublishResult {
    success: push_ok,
    target_dir: root.to_string_lossy().to_string(),
    files_written,
    branch: clean_branch,
    remote_url: clean_remote,
    message,
    stdout: [commit_out, push_out].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n"),
    stderr: push_err,
  })
}
