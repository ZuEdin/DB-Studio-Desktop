use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledJobDef {
  pub id: String,
  pub name: String,
  pub interval_secs: u64,
  pub job_type: String,
  pub target: String,
  pub payload: Option<String>,
  pub enabled: bool,
  pub last_run_ms: Option<u64>,
  pub last_status: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchedulerRunEvent {
  pub job_id: String,
  pub name: String,
  pub success: bool,
  pub message: String,
  pub timestamp_ms: u64,
}

#[derive(Default)]
pub struct SchedulerState {
  pub jobs: Arc<Mutex<HashMap<String, ScheduledJobDef>>>,
  pub running_flags: Arc<Mutex<HashMap<String, bool>>>,
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

pub fn validate_scheduled_job(job: &ScheduledJobDef) -> Result<(), String> {
  match job.job_type.as_str() {
    "webhook" => {
      let target = job.target.trim();
      if !(target.starts_with("http://") || target.starts_with("https://")) {
        return Err(
          "Ungültiges Webhook-Ziel: URL muss mit http:// oder https:// beginnen.".to_string(),
        );
      }
      Ok(())
    }
    other => Err(format!(
      "Nicht unterstützter Scheduler-Auftragstyp '{other}'. Unterstützt wird ausschließlich 'webhook'."
    )),
  }
}

async fn execute_job_once(job: &ScheduledJobDef) -> Result<String, String> {
  validate_scheduled_job(job)?;
  match job.job_type.as_str() {
    "webhook" => {
      let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("{e}"))?;
      let body = job.payload.clone().unwrap_or_else(|| "{}".to_string());
      let res = client
        .post(job.target.trim())
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| format!("Webhook fehlgeschlagen: {e}"))?;
      let status = res.status();
      if !status.is_success() {
        return Err(format!("Webhook HTTP {status}"));
      }
      Ok(format!("Webhook OK (HTTP {status})"))
    }
    other => Err(format!(
      "Nicht unterstützter Scheduler-Auftragstyp '{other}'. Unterstützt wird ausschließlich 'webhook'."
    )),
  }
}

#[tauri::command]
pub fn register_scheduled_job(
  app: AppHandle,
  state: State<'_, SchedulerState>,
  job: ScheduledJobDef,
) -> Result<Vec<ScheduledJobDef>, String> {
  validate_scheduled_job(&job)?;
  let job_id = job.id.clone();
  {
    let mut jobs = state.jobs.lock().map_err(|_| "Lock-Fehler".to_string())?;
    jobs.insert(job_id.clone(), job.clone());
  }

  let mut flags = state
    .running_flags
    .lock()
    .map_err(|_| "Lock-Fehler".to_string())?;
  if !job.enabled {
    flags.remove(&job_id);
  } else if flags.get(&job_id) != Some(&true) {
    flags.insert(job_id.clone(), true);
    let jobs_arc = Arc::clone(&state.jobs);
    let flags_arc = Arc::clone(&state.running_flags);

    tauri::async_runtime::spawn(async move {
      loop {
        let current = jobs_arc.lock().ok().and_then(|m| m.get(&job_id).cloned());
        let still_on = flags_arc
          .lock()
          .ok()
          .and_then(|f| f.get(&job_id).copied())
          .unwrap_or(false);

        let Some(job_def) = current else { break };
        if !still_on || !job_def.enabled {
          break;
        }

        let wait_secs = job_def.interval_secs.max(5);
        tokio::time::sleep(Duration::from_secs(wait_secs)).await;

        let active_now = flags_arc
          .lock()
          .ok()
          .and_then(|f| f.get(&job_id).copied())
          .unwrap_or(false);
        if !active_now {
          break;
        }

        let ts = now_ms();
        let (ok, msg) = match execute_job_once(&job_def).await {
          Ok(m) => (true, m),
          Err(e) => (false, e),
        };

        if let Ok(mut map) = jobs_arc.lock() {
          if let Some(entry) = map.get_mut(&job_id) {
            entry.last_run_ms = Some(ts);
            entry.last_status = Some(msg.clone());
          }
        }

        let _ = app.emit(
          "scheduler-job-executed",
          SchedulerRunEvent {
            job_id: job_id.clone(),
            name: job_def.name.clone(),
            success: ok,
            message: msg,
            timestamp_ms: ts,
          },
        );
      }
    });
  }

  let jobs = state.jobs.lock().map_err(|_| "Lock-Fehler".to_string())?;
  Ok(jobs.values().cloned().collect())
}

#[tauri::command]
pub fn list_scheduled_jobs(state: State<'_, SchedulerState>) -> Result<Vec<ScheduledJobDef>, String> {
  let jobs = state.jobs.lock().map_err(|_| "Lock-Fehler".to_string())?;
  Ok(jobs.values().cloned().collect())
}

#[tauri::command]
pub fn remove_scheduled_job(
  state: State<'_, SchedulerState>,
  job_id: String,
) -> Result<Vec<ScheduledJobDef>, String> {
  if let Ok(mut flags) = state.running_flags.lock() {
    flags.remove(&job_id);
  }
  let mut jobs = state.jobs.lock().map_err(|_| "Lock-Fehler".to_string())?;
  jobs.remove(&job_id);
  Ok(jobs.values().cloned().collect())
}

#[tauri::command]
pub async fn run_scheduled_job_now(
  app: AppHandle,
  state: State<'_, SchedulerState>,
  job_id: String,
) -> Result<SchedulerRunEvent, String> {
  let job = state
    .jobs
    .lock()
    .map_err(|_| "Lock-Fehler".to_string())?
    .get(&job_id)
    .cloned()
    .ok_or_else(|| "Job nicht gefunden.".to_string())?;

  let ts = now_ms();
  let (ok, msg) = match execute_job_once(&job).await {
    Ok(m) => (true, m),
    Err(e) => (false, e),
  };

  if let Ok(mut map) = state.jobs.lock() {
    if let Some(entry) = map.get_mut(&job_id) {
      entry.last_run_ms = Some(ts);
      entry.last_status = Some(msg.clone());
    }
  }

  let ev = SchedulerRunEvent {
    job_id,
    name: job.name,
    success: ok,
    message: msg,
    timestamp_ms: ts,
  };
  let _ = app.emit("scheduler-job-executed", ev.clone());
  Ok(ev)
}

#[cfg(test)]
mod tests {
  use super::*;
  use tokio::io::{AsyncReadExt, AsyncWriteExt};
  use tokio::net::TcpListener;

  fn sample_job(job_type: &str, target: &str) -> ScheduledJobDef {
    ScheduledJobDef {
      id: "job_test".to_string(),
      name: "Test Job".to_string(),
      interval_secs: 60,
      job_type: job_type.to_string(),
      target: target.to_string(),
      payload: Some("{\"ping\":true}".to_string()),
      enabled: true,
      last_run_ms: None,
      last_status: None,
    }
  }

  #[tokio::test]
  async fn rejects_unsupported_job_types_on_validation_and_execution() {
    for bad_type in ["backup_project", "command", "", "shell"] {
      let job = sample_job(bad_type, "C:/tmp/nonexistent-backup.dbsp");
      assert!(
        validate_scheduled_job(&job).is_err(),
        "validate_scheduled_job must reject {bad_type:?}"
      );
      assert!(
        execute_job_once(&job).await.is_err(),
        "execute_job_once must reject {bad_type:?}"
      );
    }
    let bad_url = sample_job("webhook", "file:///etc/passwd");
    assert!(validate_scheduled_job(&bad_url).is_err());
    assert!(execute_job_once(&bad_url).await.is_err());
  }

  #[tokio::test]
  async fn webhook_executes_against_local_http_server_and_reports_http_errors() {
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind local listener");
    let addr = listener.local_addr().expect("local addr");

    let server = tokio::spawn(async move {
      for status_line in ["HTTP/1.1 200 OK", "HTTP/1.1 500 Internal Server Error"] {
        let (mut socket, _) = listener.accept().await.expect("accept");
        let mut buf = [0u8; 1024];
        let _ = socket.read(&mut buf).await;
        let resp = format!("{status_line}\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK");
        let _ = socket.write_all(resp.as_bytes()).await;
      }
    });

    let job = sample_job("webhook", &format!("http://{addr}/hook"));
    assert!(validate_scheduled_job(&job).is_ok());

    let ok_res = execute_job_once(&job).await;
    assert!(ok_res.is_ok(), "expected 200 webhook to succeed: {ok_res:?}");

    let err_res = execute_job_once(&job).await;
    assert!(err_res.is_err(), "expected 500 webhook to fail: {err_res:?}");

    server.await.expect("server task");
  }
}
