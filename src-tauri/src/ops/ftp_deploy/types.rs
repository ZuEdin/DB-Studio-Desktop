use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};

pub(super) static UPLOAD_CANCELLED: AtomicBool = AtomicBool::new(false);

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
