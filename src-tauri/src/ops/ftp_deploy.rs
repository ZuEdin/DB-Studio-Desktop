use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

static UPLOAD_CANCELLED: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UploadProgressEvent {
  pub current: usize,
  pub total: usize,
  pub file: String,
  pub percent: u8,
  pub done: bool,
  pub cancelled: bool,
  pub message: String,
}

#[tauri::command]
pub fn cancel_ftp_upload() -> bool {
  UPLOAD_CANCELLED.store(true, Ordering::Relaxed);
  true
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeployProfile {
  pub id: String,
  pub name: String,
  pub protocol: String, // "ftp" | "ftps" | "sftp"
  pub host: String,
  pub port: u16,
  pub username: String,
  pub password: String,
  pub remote_path: String,
  pub health_check_url: Option<String>,
  pub last_deployed_at_ms: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectDeployFilesResult {
  pub build_root: String,
  pub file_count: usize,
  pub total_size_kb: u64,
  pub sample_files: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FtpActionResult {
  pub success: bool,
  pub uploaded_count: usize,
  pub failed_count: usize,
  pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthCheckResult {
  pub ok: bool,
  pub status: u16,
  pub latency_ms: u128,
  pub message: String,
}

fn resolve_profiles_path(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("App-Datenpfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join("deploy_profiles.json"))
}

fn load_profiles_inner(app: &AppHandle) -> Result<Vec<DeployProfile>, String> {
  let path = resolve_profiles_path(app)?;
  if !path.exists() {
    return Ok(Vec::new());
  }
  let raw = fs::read_to_string(&path).map_err(|e| format!("Profile konnten nicht gelesen werden: {e}"))?;
  let mut list = serde_json::from_str::<Vec<DeployProfile>>(&raw)
    .map_err(|e| format!("Profile-JSON ungültig: {e}"))?;
  for p in &mut list {
    if !p.password.is_empty() {
      if let Ok(plain) = crate::system::files_secrets::unprotect_secret_dpapi(&p.password) {
        p.password = plain;
      }
    }
  }
  Ok(list)
}

fn save_profiles_inner(app: &AppHandle, profiles: &[DeployProfile]) -> Result<(), String> {
  let path = resolve_profiles_path(app)?;
  let mut encrypted_list = profiles.to_vec();
  for p in &mut encrypted_list {
    if !p.password.is_empty() {
      let (vault_ref, _backend) =
        crate::system::files_secrets::store_secret_in_vault(&format!("ftp_profile:{}", p.id), &p.password)?;
      p.password = vault_ref;
    }
  }
  let json = serde_json::to_string_pretty(&encrypted_list)
    .map_err(|e| format!("Profile konnten nicht serialisiert werden: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Profile konnten nicht gespeichert werden: {e}"))
}

#[tauri::command]
pub fn list_deploy_profiles(app: AppHandle) -> Result<Vec<DeployProfile>, String> {
  load_profiles_inner(&app)
}

#[tauri::command]
pub fn save_deploy_profile(app: AppHandle, mut profile: DeployProfile) -> Result<Vec<DeployProfile>, String> {
  if profile.host.trim().is_empty() {
    return Err("Bitte einen Hostnamen oder eine IP-Adresse angeben.".to_string());
  }
  if profile.id.trim().is_empty() {
    let ms = SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0);
    profile.id = format!("prof_{ms}");
  }
  let mut list = load_profiles_inner(&app)?;
  if let Some(existing) = list.iter_mut().find(|p| p.id == profile.id) {
    *existing = profile;
  } else {
    list.push(profile);
  }
  save_profiles_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn delete_deploy_profile(app: AppHandle, id: String) -> Result<Vec<DeployProfile>, String> {
  crate::system::files_secrets::remove_secret_from_vault("", Some(&format!("ftp_profile:{id}")));
  let mut list = load_profiles_inner(&app)?;
  list.retain(|p| p.id != id);
  save_profiles_inner(&app, &list)?;
  Ok(list)
}

fn resolve_build_root(target_dir: &Path) -> PathBuf {
  for sub in ["dist", "build", "out", "publish"] {
    let cand = target_dir.join(sub);
    if cand.is_dir() {
      return cand;
    }
  }
  target_dir.to_path_buf()
}

fn collect_files_recursive(root: &Path, current: &Path, out: &mut Vec<(PathBuf, String, u64)>) {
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
    cmd.creation_flags(0x08000000);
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
pub async fn upload_deploy_files(
  app: AppHandle,
  target_dir: String,
  profile: DeployProfile,
) -> Result<FtpActionResult, String> {
  UPLOAD_CANCELLED.store(false, Ordering::Relaxed);
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Err(format!("Zielordner existiert nicht: {target_dir}"));
  }
  let build_root = resolve_build_root(&dir);
  let mut files = Vec::new();
  collect_files_recursive(&build_root, &build_root, &mut files);
  if files.is_empty() {
    return Err("Keine Dateien im Build-Ordner zum Hochladen gefunden.".to_string());
  }

  let total_files = files.len();
  let _ = app.emit(
    "upload-progress",
    UploadProgressEvent {
      current: 0,
      total: total_files,
      file: String::new(),
      percent: 0,
      done: false,
      cancelled: false,
      message: format!("Starte Upload von {total_files} Datei(en)..."),
    },
  );

  let proto = profile.protocol.to_lowercase();
  if proto == "sftp" {
    let port = if profile.port == 0 { 22 } else { profile.port };
    let mut cmd = Command::new("scp");
    cmd.args(["-P", &port.to_string(), "-r", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=no"]);
    cmd.arg(format!("{}/*", build_root.to_string_lossy()));
    cmd.arg(format!(
      "{}@{}:{}",
      profile.username.trim(),
      profile.host.trim(),
      profile.remote_path.trim()
    ));
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::process::CommandExt;
      cmd.creation_flags(0x08000000);
    }
    let out = cmd.output().map_err(|e| format!("SFTP/SCP-Start fehlgeschlagen: {e}"))?;
    if !out.status.success() {
      let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
      return Err(format!("SFTP-Upload fehlgeschlagen (SSH-Key erforderlich): {err}"));
    }
    let _ = app.emit(
      "upload-progress",
      UploadProgressEvent {
        current: total_files,
        total: total_files,
        file: String::new(),
        percent: 100,
        done: true,
        cancelled: false,
        message: format!("{total_files} Datei(en) per SFTP hochgeladen."),
      },
    );
    return Ok(FtpActionResult {
      success: true,
      uploaded_count: total_files,
      failed_count: 0,
      message: format!("{total_files} Datei(en) per SFTP hochgeladen."),
    });
  }

  let manifest: Vec<serde_json::Value> = files
    .iter()
    .map(|(abs, rel, _)| {
      serde_json::json!({
        "localPath": abs.to_string_lossy().to_string(),
        "relPath": rel
      })
    })
    .collect();

  let tmp_json = std::env::temp_dir().join(format!(
    "dbsp_ftp_manifest_{}.json",
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
  ));
  fs::write(&tmp_json, serde_json::to_string(&manifest).unwrap_or_default())
    .map_err(|e| format!("Konnte Upload-Manifest nicht schreiben: {e}"))?;

  let port = if profile.port == 0 { 21 } else { profile.port };
  let base_remote = profile.remote_path.trim().trim_matches('/');
  let enable_ssl = if proto == "ftps" { "$true" } else { "$false" };
  let esc_host = profile.host.trim().replace('\'', "''");
  let esc_remote = base_remote.replace('\'', "''");
  let esc_user = profile.username.replace('\'', "''");
  let esc_pass = profile.password.replace('\'', "''");
  let esc_manifest = tmp_json.to_string_lossy().replace('\'', "''");

  let script = format!(
    r#"
$ErrorActionPreference = 'Stop'
[System.Net.ServicePointManager]::ServerCertificateValidationCallback = {{ $true }}
$cred = New-Object System.Net.NetworkCredential('{esc_user}', '{esc_pass}')
$items = Get-Content -Raw -Encoding UTF8 -Path '{esc_manifest}' | ConvertFrom-Json
if ($items -isnot [System.Array]) {{ $items = @($items) }}
$createdDirs = @{{}}
$uploaded = 0
$failed = 0
$idx = 0
$total = $items.Count

function Ensure-FtpDir([string]$dirRel) {{
  if (-not $dirRel) {{ return }}
  $parts = $dirRel.Split('/') | Where-Object {{ $_ -ne '' }}
  $acc = ''
  foreach ($p in $parts) {{
    $acc = if ($acc) {{ "$acc/$p" }} else {{ $p }}
    if ($createdDirs.ContainsKey($acc)) {{ continue }}
    $uri = "ftp://{esc_host}:{port}/$acc"
    try {{
      $mk = [System.Net.FtpWebRequest]::Create($uri)
      $mk.Method = [System.Net.WebRequestMethods+Ftp]::MakeDirectory
      $mk.Credentials = $cred
      $mk.EnableSsl = {enable_ssl}
      $mk.UsePassive = $true
      $resp = $mk.GetResponse()
      $resp.Close()
    }} catch {{}}
    $createdDirs[$acc] = $true
  }}
}}

$basePrefix = '{esc_remote}'
if ($basePrefix) {{ Ensure-FtpDir $basePrefix }}

foreach ($it in $items) {{
  $idx++
  $rel = ($it.relPath + '').TrimStart('/')
  try {{
    $fullRel = if ($basePrefix) {{ "$basePrefix/$rel" }} else {{ $rel }}
    $slashIdx = $fullRel.LastIndexOf('/')
    if ($slashIdx -gt 0) {{
      Ensure-FtpDir ($fullRel.Substring(0, $slashIdx))
    }}
    $uri = "ftp://{esc_host}:{port}/$fullRel"
    $wc = New-Object System.Net.WebClient
    $wc.Credentials = $cred
    $wc.UploadFile($uri, 'STOR', $it.localPath) | Out-Null
    $uploaded++
  }} catch {{
    $failed++
  }}
  Write-Output "PROGRESS|$idx|$total|$rel"
}}
Write-Output "DONE|$uploaded|$failed"
"#
  );

  let app_clone = app.clone();
  let tmp_clone = tmp_json.clone();
  let profile_id = profile.id.clone();

  let res = tauri::async_runtime::spawn_blocking(move || -> Result<(usize, usize, bool), String> {
    let mut cmd = Command::new("powershell");
    cmd
      .args(["-NoProfile", "-NonInteractive", "-Command", &script])
      .stdout(Stdio::piped())
      .stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::process::CommandExt;
      cmd.creation_flags(0x08000000);
    }

    let mut child = cmd
      .spawn()
      .map_err(|e| format!("PowerShell-Upload konnte nicht gestartet werden: {e}"))?;

    let mut uploaded = 0usize;
    let mut failed = 0usize;
    let mut cancelled = false;

    if let Some(stdout) = child.stdout.take() {
      let reader = BufReader::new(stdout);
      for line in reader.lines().map_while(Result::ok) {
        if UPLOAD_CANCELLED.load(Ordering::Relaxed) {
          cancelled = true;
          let _ = child.kill();
          break;
        }
        if let Some(rest) = line.strip_prefix("PROGRESS|") {
          let parts: Vec<&str> = rest.splitn(3, '|').collect();
          let cur = parts.first().and_then(|s| s.parse::<usize>().ok()).unwrap_or(0);
          let tot = parts.get(1).and_then(|s| s.parse::<usize>().ok()).unwrap_or(total_files).max(1);
          let file_rel = parts.get(2).copied().unwrap_or_default().to_string();
          let pct = ((cur * 100) / tot).min(100) as u8;
          let _ = app_clone.emit(
            "upload-progress",
            UploadProgressEvent {
              current: cur,
              total: tot,
              file: file_rel.clone(),
              percent: pct,
              done: false,
              cancelled: false,
              message: format!("Lade hoch ({cur}/{tot}): {file_rel}"),
            },
          );
        } else if let Some(rest) = line.strip_prefix("DONE|") {
          let parts: Vec<&str> = rest.split('|').collect();
          uploaded = parts.first().and_then(|s| s.parse::<usize>().ok()).unwrap_or(0);
          failed = parts.get(1).and_then(|s| s.parse::<usize>().ok()).unwrap_or(0);
        }
      }
    }

    let _ = child.wait();
    let _ = fs::remove_file(&tmp_clone);
    Ok((uploaded, failed, cancelled))
  })
  .await
  .map_err(|e| format!("Upload-Task-Fehler: {e}"))??;

  let (uploaded_count, failed_count, was_cancelled) = res;

  if uploaded_count > 0 && !was_cancelled {
    let now_ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
    if let Ok(mut list) = load_profiles_inner(&app) {
      if let Some(p) = list.iter_mut().find(|x| x.id == profile_id) {
        p.last_deployed_at_ms = Some(now_ms);
        let _ = save_profiles_inner(&app, &list);
      }
    }
  }

  let msg = if was_cancelled {
    "FTP-Upload vom Benutzer abgebrochen.".to_string()
  } else {
    format!("{uploaded_count} Datei(en) hochgeladen, {failed_count} fehlgeschlagen.")
  };

  let _ = app.emit(
    "upload-progress",
    UploadProgressEvent {
      current: if was_cancelled { 0 } else { total_files },
      total: total_files,
      file: String::new(),
      percent: if was_cancelled { 0 } else { 100 },
      done: true,
      cancelled: was_cancelled,
      message: msg.clone(),
    },
  );

  Ok(FtpActionResult {
    success: !was_cancelled && failed_count == 0 && uploaded_count > 0,
    uploaded_count,
    failed_count,
    message: msg,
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
