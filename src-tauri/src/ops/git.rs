use super::{run_command_in, LocalCmdResult};
use std::fs;
use std::path::PathBuf;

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
