use super::auth::{load_stored_account, save_stored_account};
use crate::system::files_secrets::unprotect_secret_dpapi;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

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
    format!("{files_written} Dateien erfolgreich auf '{clean_branch}' gepusht.")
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
