use super::types::{DeployProfile, DetectDeployFilesResult, FtpActionResult, HealthCheckResult};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;

pub(super) fn resolve_build_root(target_dir: &Path) -> PathBuf {
  for sub in ["dist", "build", "out", "publish"] {
    let cand = target_dir.join(sub);
    if cand.is_dir() {
      return cand;
    }
  }
  target_dir.to_path_buf()
}

pub(super) fn collect_files_recursive(
  root: &Path,
  current: &Path,
  out: &mut Vec<(PathBuf, String, u64)>,
) {
  if let Ok(entries) = fs::read_dir(current) {
    for entry in entries.flatten() {
      let path = entry.path();
      let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
      if matches!(name, "node_modules" | ".git" | "target" | "bin" | "obj" | ".vs") {
        continue;
      }
      if path.is_dir() {
        collect_files_recursive(root, &path, out);
      } else if path.is_file() {
        let rel = path
          .strip_prefix(root)
          .map(|p| p.to_string_lossy().replace('\\', "/"))
          .unwrap_or_else(|_| name.to_string());
        let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        out.push((path, rel, size));
      }
    }
  }
}

#[tauri::command]
pub fn detect_deploy_files(target_dir: String) -> Result<DetectDeployFilesResult, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Err(format!("Zielordner existiert nicht: {target_dir}"));
  }
  let build_root = resolve_build_root(&dir);
  let mut files = Vec::new();
  collect_files_recursive(&build_root, &build_root, &mut files);

  let total_bytes: u64 = files.iter().map(|(_, _, sz)| *sz).sum();
  let sample_files: Vec<String> = files.iter().take(12).map(|(_, rel, _)| rel.clone()).collect();

  Ok(DetectDeployFilesResult {
    build_root: build_root.to_string_lossy().to_string(),
    file_count: files.len(),
    total_size_kb: total_bytes.div_ceil(1024),
    sample_files,
  })
}

fn run_ps_silent(script: &str) -> Result<String, String> {
  let mut cmd = Command::new("powershell");
  cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]);
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x0800_0000);
  }
  let out = cmd.output().map_err(|e| format!("PowerShell-Aufruf fehlgeschlagen: {e}"))?;
  if !out.status.success() {
    let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    return Err(if !err.is_empty() { err } else { stdout });
  }
  Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[tauri::command]
pub fn test_ftp_connection(profile: DeployProfile) -> Result<FtpActionResult, String> {
  let proto = profile.protocol.to_lowercase();
  if proto == "sftp" {
    let addr = format!("{}:{}", profile.host.trim(), if profile.port == 0 { 22 } else { profile.port });
    std::net::TcpStream::connect(&addr)
      .map_err(|e| format!("SFTP TCP-Verbindung nach {addr} fehlgeschlagen: {e}"))?;
    return Ok(FtpActionResult {
      success: true,
      uploaded_count: 0,
      failed_count: 0,
      message: format!("SFTP-Endpunkt {addr} ist erreichbar."),
    });
  }

  let port = if profile.port == 0 { 21 } else { profile.port };
  let remote = profile.remote_path.trim().trim_start_matches('/');
  let uri = format!("ftp://{}:{port}/{remote}", profile.host.trim());
  let enable_ssl = if proto == "ftps" { "$true" } else { "$false" };
  let esc_uri = uri.replace('\'', "''");
  let esc_user = profile.username.replace('\'', "''");
  let esc_pass = profile.password.replace('\'', "''");

  let script = format!(
    r#"
$ErrorActionPreference = 'Stop'
[System.Net.ServicePointManager]::ServerCertificateValidationCallback = {{ $true }}
$req = [System.Net.FtpWebRequest]::Create('{esc_uri}')
$req.Method = [System.Net.WebRequestMethods+Ftp]::ListDirectory
$req.Credentials = New-Object System.Net.NetworkCredential('{esc_user}', '{esc_pass}')
$req.EnableSsl = {enable_ssl}
$req.UsePassive = $true
$req.Timeout = 10000
$resp = $req.GetResponse()
$resp.Close()
Write-Output 'Verbindung erfolgreich'
"#
  );

  let msg = run_ps_silent(&script)?;
  Ok(FtpActionResult {
    success: true,
    uploaded_count: 0,
    failed_count: 0,
    message: format!("{msg} ({uri})"),
  })
}

#[tauri::command]
pub async fn check_deployment_health(url: String) -> Result<HealthCheckResult, String> {
  let target = url.trim();
  if target.is_empty() {
    return Err("Bitte eine Health-Check-URL angeben.".to_string());
  }
  let started = Instant::now();
  let client = reqwest::Client::builder()
    .timeout(std::time::Duration::from_secs(10))
    .build()
    .map_err(|e| format!("HTTP-Client-Fehler: {e}"))?;
  let res = client
    .get(target)
    .send()
    .await
    .map_err(|e| format!("Health-Check fehlgeschlagen: {e}"))?;
  let status = res.status().as_u16();
  let latency_ms = started.elapsed().as_millis();
  let ok = res.status().is_success();
  Ok(HealthCheckResult {
    ok,
    status,
    latency_ms,
    message: format!("HTTP {status} ({latency_ms} ms)"),
  })
}
