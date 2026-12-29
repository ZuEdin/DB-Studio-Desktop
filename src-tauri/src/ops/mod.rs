pub mod backups;
pub mod docx_native;
pub mod ftp_deploy;
pub mod git;
pub mod git_account;
pub mod packaging;
pub mod pdf_native;
pub mod process_manager;
pub mod scheduler;
pub mod zip_native;

use serde::Serialize;
use std::path::Path;
use std::process::Command;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalCmdResult {
  pub success: bool,
  pub is_repo: Option<bool>,
  pub stdout: String,
  pub stderr: String,
}

pub fn run_command_in(dir: &Path, program: &str, args: &[&str]) -> Result<LocalCmdResult, String> {
  if !dir.exists() {
    return Err(format!("Zielordner existiert nicht: {}", dir.display()));
  }

  #[cfg(target_os = "windows")]
  let output = {
    use std::os::windows::process::CommandExt;
    Command::new("cmd")
      .arg("/C")
      .arg(program)
      .args(args)
      .current_dir(dir)
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("Konnte '{program}' nicht ausführen: {e}"))?
  };

  #[cfg(not(target_os = "windows"))]
  let output = Command::new(program)
    .args(args)
    .current_dir(dir)
    .output()
    .map_err(|e| format!("Konnte '{program}' nicht ausführen: {e}"))?;

  Ok(LocalCmdResult {
    success: output.status.success(),
    is_repo: None,
    stdout: String::from_utf8_lossy(&output.stdout).trim().to_string(),
    stderr: String::from_utf8_lossy(&output.stderr).trim().to_string(),
  })
}
