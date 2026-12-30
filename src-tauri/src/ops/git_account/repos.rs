use super::auth::{load_stored_account, save_stored_account};
use crate::system::files_secrets::unprotect_secret_dpapi;
use serde::Serialize;
use serde_json::json;
use tauri::AppHandle;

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
