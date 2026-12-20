use super::{run_command_in, LocalCmdResult};
use serde::Serialize;
use serde_json::json;
use std::fs;
use std::path::PathBuf;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRemoteRepoResult {
  pub success: bool,
  pub clone_url: String,
  pub html_url: String,
  pub message: String,
}

#[tauri::command]
pub fn local_git_status(target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.join(".git").exists() {
    return Ok(LocalCmdResult {
      success: true,
      is_repo: Some(false),
      stdout: "Kein Git-Repository initialisiert.".to_string(),
      stderr: String::new(),
    });
  }
  let mut res = run_command_in(&dir, "git", &["status", "--porcelain", "-b"])?;
  res.is_repo = Some(true);
  Ok(res)
}

#[tauri::command]
pub fn local_git_init(target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Fehler beim Anlegen des Ordners: {e}"))?;
  }
  let gitignore = dir.join(".gitignore");
  if !gitignore.exists() {
    let _ = fs::write(&gitignore, "node_modules/\ndist/\ntarget/\n.env\n*.log\n");
  }
  let mut res = run_command_in(&dir, "git", &["init"])?;
  res.is_repo = Some(res.success);
  Ok(res)
}

#[tauri::command]
pub fn local_git_commit(target_dir: String, message: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  let add_res = run_command_in(&dir, "git", &["add", "-A"])?;
  if !add_res.success {
    return Ok(add_res);
  }
  let msg = if message.trim().is_empty() {
    "DB Studio Pro Update"
  } else {
    message.trim()
  };
  run_command_in(&dir, "git", &["commit", "-m", msg])
}

#[tauri::command]
pub fn local_git_branches(target_dir: String) -> Result<LocalCmdResult, String> {
  run_command_in(&PathBuf::from(&target_dir), "git", &["branch", "-a"])
}

#[tauri::command]
pub fn local_git_pull(target_dir: String) -> Result<LocalCmdResult, String> {
  run_command_in(&PathBuf::from(&target_dir), "git", &["pull"])
}

#[tauri::command]
pub fn local_git_push(target_dir: String) -> Result<LocalCmdResult, String> {
  run_command_in(&PathBuf::from(&target_dir), "git", &["push"])
}

#[tauri::command]
pub fn local_git_clone(repo_url: String, target_dir: String) -> Result<LocalCmdResult, String> {
  let url = repo_url.trim();
  if url.is_empty() {
    return Err("Bitte eine gültige Git-Repository-URL angeben.".to_string());
  }
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Fehler beim Anlegen des Ordners: {e}"))?;
  }
  let mut res = run_command_in(&dir, "git", &["clone", url, "."])?;
  res.is_repo = Some(res.success);
  Ok(res)
}

#[tauri::command]
pub fn local_git_set_remote(target_dir: String, remote_url: String) -> Result<LocalCmdResult, String> {
  let url = remote_url.trim();
  if url.is_empty() {
    return Err("Bitte eine gültige Remote-URL (z. B. https://github.com/user/repo.git) angeben.".to_string());
  }
  let dir = PathBuf::from(&target_dir);
  let has_origin = run_command_in(&dir, "git", &["remote", "get-url", "origin"])
    .map(|r| r.success)
    .unwrap_or(false);
  let mut res = if has_origin {
    run_command_in(&dir, "git", &["remote", "set-url", "origin", url])?
  } else {
    run_command_in(&dir, "git", &["remote", "add", "origin", url])?
  };
  res.is_repo = Some(true);
  if res.success && res.stdout.trim().is_empty() {
    res.stdout = format!(
      "Remote 'origin' {} auf {url}",
      if has_origin { "aktualisiert" } else { "hinzugefügt" }
    );
  }
  Ok(res)
}

#[tauri::command]
pub fn generate_cicd_pipeline(
  target_dir: String,
  provider: String,
  stack: String,
) -> Result<String, String> {
  let root = PathBuf::from(&target_dir);
  if !root.exists() {
    fs::create_dir_all(&root).map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
  }

  let (rel_path, content) = if provider.eq_ignore_ascii_case("gitlab") {
    let script = match stack.as_str() {
      "dotnet" => "image: mcr.microsoft.com/dotnet/sdk:8.0\n\nstages:\n  - build\n\nbuild_dotnet:\n  stage: build\n  script:\n    - dotnet restore\n    - dotnet build --configuration Release\n",
      "tauri" => "image: rust:latest\n\nstages:\n  - build\n\nbuild_tauri:\n  stage: build\n  script:\n    - npm ci\n    - npm run build\n    - cargo check --manifest-path src-tauri/Cargo.toml\n",
      _ => "image: node:22-alpine\n\nstages:\n  - build\n\nbuild_node_react:\n  stage: build\n  script:\n    - npm ci\n    - npm run build\n",
    };
    (".gitlab-ci.yml", script.to_string())
  } else {
    let steps = match stack.as_str() {
      "dotnet" => "      - uses: actions/setup-dotnet@v4\n        with:\n          dotnet-version: '8.0.x'\n      - run: dotnet restore\n      - run: dotnet build --configuration Release\n",
      "tauri" => "      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - uses: dtolnay/rust-toolchain@stable\n      - run: npm ci\n      - run: npm run build\n      - run: cargo check --manifest-path src-tauri/Cargo.toml\n",
      _ => "      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - run: npm ci\n      - run: npm run build\n",
    };
    let yml = format!(
      "name: DB Studio Pro CI/CD\n\non:\n  push:\n    branches: [ main, master ]\n  pull_request:\n    branches: [ main, master ]\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n{steps}"
    );
    (".github/workflows/ci-cd.yml", yml)
  };

  let out_path = root.join(rel_path);
  if let Some(parent) = out_path.parent() {
    fs::create_dir_all(parent).map_err(|e| format!("Konnte Pipeline-Ordner nicht anlegen: {e}"))?;
  }
  fs::write(&out_path, content)
    .map_err(|e| format!("Pipeline-Datei konnte nicht geschrieben werden: {e}"))?;
  Ok(out_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn create_remote_git_repo(
  provider: String,
  token: String,
  repo_name: String,
  is_private: bool,
  target_dir: Option<String>,
  gitlab_base_url: Option<String>,
) -> Result<CreateRemoteRepoResult, String> {
  let tok = token.trim();
  let name = repo_name.trim();
  if tok.is_empty() {
    return Err("Bitte ein gültiges Personal Access Token (PAT) eingeben.".to_string());
  }
  if name.is_empty() {
    return Err("Bitte einen Repository-Namen eingeben.".to_string());
  }

  let client = reqwest::Client::new();
  let (clone_url, html_url) = if provider.eq_ignore_ascii_case("gitlab") {
    let base = gitlab_base_url
      .as_deref()
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .unwrap_or("https://gitlab.com")
      .trim_end_matches('/');
    let api_url = format!("{base}/api/v4/projects");
    let res = client
      .post(&api_url)
      .header("PRIVATE-TOKEN", tok)
      .json(&json!({
        "name": name,
        "visibility": if is_private { "private" } else { "public" }
      }))
      .send()
      .await
      .map_err(|e| format!("GitLab-API-Anfrage fehlgeschlagen: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitLab-Antwort konnte nicht gelesen werden: {e}"))?;
    if !status.is_success() {
      return Err(format!("GitLab Fehler ({status}): {body}"));
    }
    (
      body.get("http_url_to_repo").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
      body.get("web_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
    )
  } else {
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
      .map_err(|e| format!("GitHub-API-Anfrage fehlgeschlagen: {e}"))?;
    let status = res.status();
    let body: serde_json::Value = res
      .json()
      .await
      .map_err(|e| format!("GitHub-Antwort konnte nicht gelesen werden: {e}"))?;
    if !status.is_success() {
      let msg = body.get("message").and_then(|v| v.as_str()).unwrap_or("Unbekannter Fehler");
      return Err(format!("GitHub Fehler ({status}): {msg}"));
    }
    (
      body.get("clone_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
      body.get("html_url").and_then(|v| v.as_str()).unwrap_or_default().to_string(),
    )
  };

  let mut note = format!("Repository erstellt: {html_url}");
  if let Some(dir) = target_dir.filter(|d| !d.trim().is_empty()) {
    if !clone_url.is_empty() && PathBuf::from(&dir).join(".git").exists() {
      if local_git_set_remote(dir, clone_url.clone()).is_ok() {
        note.push_str(" (Remote 'origin' automatisch gesetzt)");
      }
    }
  }

  Ok(CreateRemoteRepoResult {
    success: true,
    clone_url,
    html_url,
    message: note,
  })
}
