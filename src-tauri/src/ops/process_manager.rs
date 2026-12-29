use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningProcessInfo {
  pub id: String,
  pub pid: u32,
  pub project_name: String,
  pub target_dir: String,
  pub port: u16,
  pub command: String,
  pub started_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunnerLogEvent {
  pub runner_id: String,
  pub service: String,
  pub stream: String,
  pub line: String,
  pub timestamp_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunnerExitedEvent {
  pub runner_id: String,
  pub service: String,
  pub port: u16,
  pub exit_code: Option<i32>,
  pub timestamp_ms: u64,
}

pub struct ProcessRegistry(pub Mutex<HashMap<String, RunningProcessInfo>>);

static RUNNER_LOG_BUFFER: std::sync::OnceLock<Mutex<Vec<RunnerLogEvent>>> = std::sync::OnceLock::new();

fn log_buffer() -> &'static Mutex<Vec<RunnerLogEvent>> {
  RUNNER_LOG_BUFFER.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn record_and_emit_runner_log(app: &AppHandle, event: RunnerLogEvent) {
  if let Ok(mut buf) = log_buffer().lock() {
    if buf.len() >= 300 {
      buf.drain(0..50);
    }
    buf.push(event.clone());
  }
  let _ = app.emit("runner-log", event);
}

pub fn clear_runner_log_buffer() {
  if let Ok(mut buf) = log_buffer().lock() {
    buf.clear();
  }
}

#[tauri::command]
pub fn get_recent_runner_logs() -> Vec<RunnerLogEvent> {
  log_buffer()
    .lock()
    .map(|buf| buf.clone())
    .unwrap_or_default()
}

impl Default for ProcessRegistry {
  fn default() -> Self {
    Self(Mutex::new(HashMap::new()))
  }
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn kill_pid_tree(pid: u32) {
  #[cfg(target_os = "windows")]
  {
    let _ = Command::new("taskkill")
      .args(["/PID", &pid.to_string(), "/T", "/F"])
      .output();
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = Command::new("kill")
      .args(["-9", &pid.to_string()])
      .output();
  }
}

fn kill_port_listeners(port: u16) {
  if port == 0 {
    return;
  }
  #[cfg(target_os = "windows")]
  {
    let ps = format!(
      "Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"
    );
    if let Ok(out) = Command::new("powershell")
      .args(["-NoProfile", "-Command", &ps])
      .output()
    {
      let text = String::from_utf8_lossy(&out.stdout);
      let self_pid = std::process::id();
      for line in text.lines() {
        if let Ok(pid) = line.trim().parse::<u32>() {
          if pid > 4 && pid != self_pid {
            kill_pid_tree(pid);
          }
        }
      }
    }
  }
}

pub fn spawn_managed_process(
  app: &AppHandle,
  id: &str,
  project_name: &str,
  target_dir: &Path,
  port: u16,
  program: &str,
  args: &[&str],
  extra_env: Option<(&str, String)>,
) -> Result<RunningProcessInfo, String> {
  // Vorherigen Prozess mit gleicher ID sauber beenden
  let registry = app.state::<ProcessRegistry>();
  if let Ok(mut map) = registry.0.lock() {
    if let Some(prev) = map.remove(id) {
      kill_pid_tree(prev.pid);
    }
  }

  #[cfg(target_os = "windows")]
  let mut cmd = {
    use std::os::windows::process::CommandExt;
    let is_direct_exe = matches!(
      program.to_ascii_lowercase().as_str(),
      "node" | "php" | "dotnet" | "python" | "python3"
    ) || program.to_ascii_lowercase().ends_with(".exe");
    let mut c = if is_direct_exe {
      let mut direct = Command::new(program);
      direct.args(args);
      direct
    } else {
      let mut shell = Command::new("cmd");
      shell.arg("/C").arg(program).args(args);
      shell
    };
    c.creation_flags(0x0800_0000);
    c
  };

  #[cfg(not(target_os = "windows"))]
  let mut cmd = {
    let mut c = Command::new(program);
    c.args(args);
    c
  };

  cmd
    .current_dir(target_dir)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());

  // Always prepend local node_modules/.bin to PATH so vite, ng, nodemon, tsx, tauri etc.
  // resolve reliably even when node_modules is a Windows Junction or path contains spaces.
  let local_bin = target_dir.join("node_modules").join(".bin");
  if local_bin.is_dir() {
    let sep = if cfg!(windows) { ";" } else { ":" };
    let current_path = std::env::var("PATH").unwrap_or_default();
    cmd.env("PATH", format!("{}{sep}{current_path}", local_bin.display()));
  }

  if let Some((k, v)) = extra_env {
    cmd.env(k, v);
  }

  let mut child = cmd
    .spawn()
    .map_err(|e| format!("Konnte Prozess '{program}' nicht starten: {e}"))?;

  let pid = child.id();
  let info = RunningProcessInfo {
    id: id.to_string(),
    pid,
    project_name: project_name.to_string(),
    target_dir: target_dir.to_string_lossy().to_string(),
    port,
    command: format!("{} {}", program, args.join(" ")),
    started_at_ms: now_ms(),
  };

  if let Ok(mut map) = registry.0.lock() {
    map.insert(id.to_string(), info.clone());
  }

  // Stdout Live-Streaming
  if let Some(stdout) = child.stdout.take() {
    let app_clone = app.clone();
    let runner_id = id.to_string();
    let svc = project_name.to_string();
    std::thread::spawn(move || {
      let reader = BufReader::new(stdout);
      for line in reader.lines().map_while(Result::ok) {
        record_and_emit_runner_log(
          &app_clone,
          RunnerLogEvent {
            runner_id: runner_id.clone(),
            service: svc.clone(),
            stream: "stdout".to_string(),
            line,
            timestamp_ms: now_ms(),
          },
        );
      }
    });
  }

  // Stderr Live-Streaming
  if let Some(stderr) = child.stderr.take() {
    let app_clone = app.clone();
    let runner_id = id.to_string();
    let svc = project_name.to_string();
    std::thread::spawn(move || {
      let reader = BufReader::new(stderr);
      for line in reader.lines().map_while(Result::ok) {
        record_and_emit_runner_log(
          &app_clone,
          RunnerLogEvent {
            runner_id: runner_id.clone(),
            service: svc.clone(),
            stream: "stderr".to_string(),
            line,
            timestamp_ms: now_ms(),
          },
        );
      }
    });
  }

  // Auf Prozessende warten, aus Registry austragen und Frontend benachrichtigen
  let app_exit = app.clone();
  let runner_id_exit = id.to_string();
  let service_exit = project_name.to_string();
  std::thread::spawn(move || {
    let status = child.wait().ok();
    let exit_code = status.and_then(|s| s.code());
    let reg = app_exit.state::<ProcessRegistry>();
    if let Ok(mut map) = reg.0.lock() {
      if map.get(&runner_id_exit).map(|p| p.pid) == Some(pid) {
        map.remove(&runner_id_exit);
      }
    }
    let _ = app_exit.emit(
      "runner-exited",
      RunnerExitedEvent {
        runner_id: runner_id_exit,
        service: service_exit,
        port,
        exit_code,
        timestamp_ms: now_ms(),
      },
    );
  });

  Ok(info)
}

pub fn stop_all_runners(app: &AppHandle) {
  let registry = app.state::<ProcessRegistry>();
  if let Ok(mut map) = registry.0.lock() {
    for (_, info) in map.drain() {
      kill_pid_tree(info.pid);
      kill_port_listeners(info.port);
    }
  }
}

#[tauri::command]
pub fn list_running_processes(state: State<'_, ProcessRegistry>) -> Result<Vec<RunningProcessInfo>, String> {
  let map = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler bei Prozessliste".to_string())?;
  Ok(map.values().cloned().collect())
}

#[tauri::command]
pub fn stop_local_runner(state: State<'_, ProcessRegistry>, id: String) -> Result<bool, String> {
  let mut map = state
    .0
    .lock()
    .map_err(|_| "Interner Lock-Fehler beim Stoppen".to_string())?;
  if let Some(info) = map.remove(&id) {
    kill_pid_tree(info.pid);
    kill_port_listeners(info.port);
    Ok(true)
  } else {
    Ok(false)
  }
}

#[tauri::command]
pub fn check_port_in_use(port: u16) -> bool {
  TcpListener::bind(("127.0.0.1", port)).is_err()
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCheckResult {
  pub installed: bool,
  pub version: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DotnetSdkHealth {
  pub installed: bool,
  pub version: Option<String>,
  pub sdks: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentHealth {
  pub os_platform: String,
  pub dotnet_sdk: DotnetSdkHealth,
  pub nodejs: ToolCheckResult,
  pub npm: ToolCheckResult,
  pub php: ToolCheckResult,
  pub docker: ToolCheckResult,
  pub git: ToolCheckResult,
  pub rust: ToolCheckResult,
  pub cargo: ToolCheckResult,
  pub tauri_cli: ToolCheckResult,
  pub maui_workload: ToolCheckResult,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LatestToolVersions {
  pub nodejs: Option<String>,
  pub npm: Option<String>,
  pub dotnet_sdk: Option<String>,
  pub php: Option<String>,
  pub rust: Option<String>,
  pub git: Option<String>,
  pub tauri_cli: Option<String>,
  pub checked_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KillPortResult {
  pub success: bool,
  pub killed_count: usize,
  pub pids: Vec<u32>,
  pub message: String,
}

fn run_silent_version(program: &str, args: &[&str]) -> Option<String> {
  let mut cmd = Command::new(program);
  cmd.args(args).stdout(Stdio::piped()).stderr(Stdio::piped());
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x08000000);
  }
  let out = cmd.output().ok()?;
  if !out.status.success() {
    return None;
  }
  let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
  if text.is_empty() {
    let err_text = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if err_text.is_empty() { None } else { Some(err_text) }
  } else {
    Some(text)
  }
}

fn check_tool(program: &str, args: &[&str]) -> ToolCheckResult {
  match run_silent_version(program, args) {
    Some(v) => ToolCheckResult {
      installed: true,
      version: Some(v.lines().next().unwrap_or(&v).trim().to_string()),
    },
    None => ToolCheckResult {
      installed: false,
      version: None,
    },
  }
}

fn check_cargo_bin_tool(binary_name: &str, args: &[&str]) -> ToolCheckResult {
  let direct = check_tool(binary_name, args);
  if direct.installed {
    return direct;
  }
  if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
    #[cfg(target_os = "windows")]
    let candidate: PathBuf = PathBuf::from(home).join(".cargo").join("bin").join(format!("{binary_name}.exe"));
    #[cfg(not(target_os = "windows"))]
    let candidate: PathBuf = PathBuf::from(home).join(".cargo").join("bin").join(binary_name);
    if candidate.is_file() {
      if let Some(path_str) = candidate.to_str() {
        return check_tool(path_str, args);
      }
    }
  }
  direct
}

#[tauri::command]
pub fn get_environment_health() -> EnvironmentHealth {
  let dotnet_sdks: Vec<String> = run_silent_version("dotnet", &["--list-sdks"])
    .map(|raw| {
      raw
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect()
    })
    .unwrap_or_default();

  let dotnet_ver = dotnet_sdks
    .last()
    .and_then(|s| s.split_whitespace().next().map(|v| v.to_string()))
    .or_else(|| run_silent_version("dotnet", &["--version"]));

  #[cfg(target_os = "windows")]
  let npm_res = check_tool("cmd", &["/C", "npm", "-v"]);
  #[cfg(not(target_os = "windows"))]
  let npm_res = check_tool("npm", &["-v"]);

  let cargo_res = check_cargo_bin_tool("cargo", &["--version"]);
  let tauri_cli_res = check_cargo_bin_tool("cargo-tauri", &["tauri", "--version"]);
  let maui_workload_res = run_silent_version("dotnet", &["workload", "list"])
    .and_then(|raw| {
      let line = raw
        .lines()
        .find(|l| {
          let lower = l.to_lowercase();
          lower.starts_with("maui ") || lower.starts_with("maui-windows") || lower.contains(" maui ")
        })?;
      let parts: Vec<&str> = line.split_whitespace().collect();
      Some(ToolCheckResult {
        installed: true,
        version: Some(parts.get(1).copied().unwrap_or("installiert").to_string()),
      })
    })
    .unwrap_or(ToolCheckResult {
      installed: false,
      version: None,
    });

  EnvironmentHealth {
    os_platform: format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH),
    dotnet_sdk: DotnetSdkHealth {
      installed: !dotnet_sdks.is_empty() || dotnet_ver.is_some(),
      version: dotnet_ver,
      sdks: dotnet_sdks,
    },
    nodejs: check_tool("node", &["-v"]),
    npm: npm_res,
    php: check_tool("php", &["-v"]),
    docker: check_tool("docker", &["--version"]),
    git: check_tool("git", &["--version"]),
    rust: check_cargo_bin_tool("rustc", &["--version"]),
    cargo: cargo_res,
    tauri_cli: if tauri_cli_res.installed {
      tauri_cli_res
    } else {
      check_cargo_bin_tool("cargo", &["tauri", "--version"])
    },
    maui_workload: maui_workload_res,
  }
}

async fn fetch_json(client: &reqwest::Client, url: &str) -> Option<Value> {
  let res = client.get(url).send().await.ok()?;
  if !res.status().is_success() {
    return None;
  }
  res.json::<Value>().await.ok()
}

async fn fetch_text(client: &reqwest::Client, url: &str) -> Option<String> {
  let res = client.get(url).send().await.ok()?;
  if !res.status().is_success() {
    return None;
  }
  res.text().await.ok()
}

#[tauri::command]
pub async fn check_latest_tool_versions() -> LatestToolVersions {
  let client = match reqwest::Client::builder()
    .timeout(Duration::from_secs(5))
    .user_agent("DB-Studio-Pro/2.5")
    .build()
  {
    Ok(c) => c,
    Err(_) => return LatestToolVersions::default(),
  };

  let (node_json, npm_json, dotnet_txt, php_json, rust_json, git_json, tauri_json) = tokio::join!(
    fetch_json(&client, "https://nodejs.org/dist/index.json"),
    fetch_json(&client, "https://registry.npmjs.org/npm/latest"),
    fetch_text(&client, "https://dotnetcli.azureedge.net/dotnet/Sdk/LTS/latest.version"),
    fetch_json(&client, "https://www.php.net/releases/index.php?json&version=8"),
    fetch_json(&client, "https://api.github.com/repos/rust-lang/rust/releases/latest"),
    fetch_json(&client, "https://api.github.com/repos/git-for-windows/git/releases/latest"),
    fetch_json(&client, "https://crates.io/api/v1/crates/tauri-cli"),
  );

  let nodejs = node_json.and_then(|v| {
    v.as_array().and_then(|arr| {
      arr
        .iter()
        .find(|item| item.get("lts").map(|l| !l.is_boolean() || l.as_bool() == Some(true)).unwrap_or(false))
        .or_else(|| arr.first())
        .and_then(|item| item.get("version").and_then(|s| s.as_str()).map(|s| s.to_string()))
    })
  });

  let npm = npm_json.and_then(|v| {
    v.get("version").and_then(|s| s.as_str()).map(|s| s.to_string())
  });

  let dotnet_sdk = dotnet_txt.and_then(|txt| {
    txt.lines().last().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
  });

  let php = php_json.and_then(|v| {
    v.get("version").and_then(|s| s.as_str()).map(|s| s.to_string())
  });

  let rust = rust_json.and_then(|v| {
    v.get("tag_name").and_then(|s| s.as_str()).map(|s| s.to_string())
  });

  let git = git_json.and_then(|v| {
    v.get("tag_name").and_then(|s| s.as_str()).map(|s| s.to_string())
  });

  let tauri_cli = tauri_json.and_then(|v| {
    v.get("crate")
      .and_then(|c| c.get("max_stable_version"))
      .and_then(|s| s.as_str())
      .map(|s| s.to_string())
  });

  let checked_at_ms = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0);

  LatestToolVersions {
    nodejs,
    npm,
    dotnet_sdk,
    php,
    rust,
    git,
    tauri_cli,
    checked_at_ms,
  }
}

#[tauri::command]
pub fn kill_port_process(port: u16) -> Result<KillPortResult, String> {
  if port == 0 {
    return Err("Ungültiger Port.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let out = Command::new("netstat")
      .args(["-ano", "-p", "tcp"])
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("netstat fehlgeschlagen: {e}"))?;

    let stdout = String::from_utf8_lossy(&out.stdout);
    let target_suffix = format!(":{port}");
    let self_pid = std::process::id();
    let mut pids: Vec<u32> = Vec::new();

    for line in stdout.lines() {
      let parts: Vec<&str> = line.split_whitespace().collect();
      if parts.len() >= 5 && parts[1].ends_with(&target_suffix) && parts[3].eq_ignore_ascii_case("LISTENING") {
        if let Ok(pid) = parts[4].parse::<u32>() {
          if pid > 0 && pid != self_pid && !pids.contains(&pid) {
            pids.push(pid);
          }
        }
      }
    }

    for &pid in &pids {
      kill_pid_tree(pid);
    }

    let msg = if pids.is_empty() {
      format!("Kein aktiver Prozess auf Port {port} gefunden.")
    } else {
      format!("{} Prozess(e) auf Port {port} beendet (PID: {:?}).", pids.len(), pids)
    };

    Ok(KillPortResult {
      success: true,
      killed_count: pids.len(),
      pids,
      message: msg,
    })
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = port;
    Err("Port-Killer ist aktuell nur unter Windows implementiert.".to_string())
  }
}

/// Opens an interactive terminal preloaded with the update command for a known developer tool,
/// waiting for user confirmation (Enter / any key) before executing.
#[tauri::command]
pub fn launch_tool_update(tool_id: String) -> Result<String, String> {
  let (title, cmd) = match tool_id.as_str() {
    "rust" | "cargo" => ("Rust / Cargo Update", "rustup update"),
    "tauriCli" => ("Tauri CLI Update", "cargo install tauri-cli --locked"),
    "nodejs" => ("Node.js Update", "winget upgrade OpenJS.NodeJS"),
    "npm" => ("npm Update", "npm install -g npm@latest"),
    "dotnetSdk" => (".NET SDK Update", "winget upgrade Microsoft.DotNet.SDK.10"),
    "mauiWorkload" => (".NET MAUI Workload installieren", "dotnet workload install maui"),
    "php" => ("PHP Update", "winget upgrade PHP.PHP.8.3"),
    "git" => ("Git Update", "git update-git-for-windows"),
    _ => return Err(format!("Kein automatischer Update-Befehl für '{tool_id}' hinterlegt.")),
  };

  #[cfg(target_os = "windows")]
  {
    let script = format!(
      "echo. & echo ================================================== & echo   {title} & echo   Befehl: {cmd} & echo ================================================== & echo   Druecke eine Taste (z. B. ENTER) zum Starten, & echo   oder schliesse das Fenster zum Abbrechen. & echo. & pause & {cmd}"
    );
    Command::new("cmd")
      .args(["/C", "start", title, "cmd", "/K", &script])
      .spawn()
      .map_err(|e| format!("Terminal konnte nicht gestartet werden: {e}"))?;
    return Ok(cmd.to_string());
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = title;
    Err(format!("Bitte im Terminal ausführen: {cmd}"))
  }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageDependencyStatus {
  pub name: String,
  pub wanted: String,
  pub installed: Option<String>,
  pub kind: String,
  pub status: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDependencyReport {
  pub project_dir: String,
  pub project_name: Option<String>,
  pub node_modules_exists: bool,
  pub is_linked: bool,
  pub linked_target: Option<String>,
  pub ok_count: usize,
  pub mismatch_count: usize,
  pub missing_count: usize,
  pub packages: Vec<PackageDependencyStatus>,
}

fn parse_semver_triplet(raw: &str) -> Option<(u64, u64, u64)> {
  let cleaned = raw.trim().trim_start_matches(|c: char| !c.is_ascii_digit());
  let mut parts = cleaned.split(|c: char| !c.is_ascii_digit()).filter(|s| !s.is_empty());
  let major = parts.next()?.parse::<u64>().ok()?;
  let minor = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
  let patch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
  Some((major, minor, patch))
}

fn check_version_match(wanted: &str, installed: &str) -> &'static str {
  let w = wanted.trim();
  if w == "*" || w == "latest" || w.starts_with("workspace:") || w.starts_with("file:") || w.starts_with("git") {
    return "ok";
  }
  let (Some(w_ver), Some(i_ver)) = (parse_semver_triplet(w), parse_semver_triplet(installed)) else {
    return "ok";
  };
  if w.starts_with('^') {
    if w_ver.0 == 0 {
      if i_ver.0 == 0 && i_ver.1 == w_ver.1 && i_ver.2 >= w_ver.2 { "ok" } else { "mismatch" }
    } else if i_ver.0 == w_ver.0 && i_ver >= w_ver {
      "ok"
    } else {
      "mismatch"
    }
  } else if w.starts_with('~') {
    if i_ver.0 == w_ver.0 && i_ver.1 == w_ver.1 && i_ver.2 >= w_ver.2 {
      "ok"
    } else {
      "mismatch"
    }
  } else if w.starts_with(">=") {
    if i_ver >= w_ver { "ok" } else { "mismatch" }
  } else if w_ver == i_ver {
    "ok"
  } else {
    "mismatch"
  }
}

/// Compares `package.json` dependencies against actually installed `node_modules` packages.
#[tauri::command]
pub fn check_project_dependencies(project_dir: String) -> Result<ProjectDependencyReport, String> {
  let input_path = PathBuf::from(project_dir.trim());
  if !input_path.exists() {
    return Err(format!("Ordner existiert nicht: {}", input_path.display()));
  }

  let resolved_dir = if input_path.join("package.json").is_file() {
    input_path
  } else if input_path.join("Frontend").join("package.json").is_file() {
    input_path.join("Frontend")
  } else if input_path.join("frontend").join("package.json").is_file() {
    input_path.join("frontend")
  } else {
    return Err(format!("Keine package.json in {} gefunden.", input_path.display()));
  };

  let pkg_raw = std::fs::read_to_string(resolved_dir.join("package.json"))
    .map_err(|e| format!("package.json konnte nicht gelesen werden: {e}"))?;
  let pkg_json: Value = serde_json::from_str(&pkg_raw)
    .map_err(|e| format!("package.json ist ungültiges JSON: {e}"))?;

  let project_name = pkg_json
    .get("name")
    .and_then(|v| v.as_str())
    .map(|s| s.to_string());
  let node_modules_dir = resolved_dir.join("node_modules");
  let node_modules_exists = node_modules_dir.is_dir();
  let is_linked = std::fs::symlink_metadata(&node_modules_dir)
    .map(|m| m.file_type().is_symlink())
    .unwrap_or(false);
  let linked_target = if is_linked {
    std::fs::canonicalize(&node_modules_dir)
      .ok()
      .map(|p| p.to_string_lossy().trim_start_matches("\\\\?\\").to_string())
  } else {
    None
  };

  let mut packages = Vec::new();
  let mut ok_count = 0usize;
  let mut mismatch_count = 0usize;
  let mut missing_count = 0usize;

  for (field, kind) in [("dependencies", "dependencies"), ("devDependencies", "devDependencies")] {
    if let Some(map) = pkg_json.get(field).and_then(|v| v.as_object()) {
      for (name, wanted_val) in map {
        let wanted = wanted_val.as_str().unwrap_or("*").to_string();
        let mut mod_pkg_path = node_modules_dir.clone();
        for segment in name.split('/') {
          mod_pkg_path.push(segment);
        }
        mod_pkg_path.push("package.json");

        let installed = if mod_pkg_path.is_file() {
          std::fs::read_to_string(&mod_pkg_path)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.get("version").and_then(|ver| ver.as_str()).map(|s| s.to_string()))
        } else {
          None
        };

        let status = match installed.as_deref() {
          None => {
            missing_count += 1;
            "missing".to_string()
          }
          Some(inst) => {
            let res = check_version_match(&wanted, inst);
            if res == "ok" {
              ok_count += 1;
            } else {
              mismatch_count += 1;
            }
            res.to_string()
          }
        };

        packages.push(PackageDependencyStatus {
          name: name.clone(),
          wanted,
          installed,
          kind: kind.to_string(),
          status,
        });
      }
    }
  }

  Ok(ProjectDependencyReport {
    project_dir: resolved_dir.to_string_lossy().to_string(),
    project_name,
    node_modules_exists,
    is_linked,
    linked_target,
    ok_count,
    mismatch_count,
    missing_count,
    packages,
  })
}

/// Opens an interactive terminal in `project_dir` (or the linked Shared Runtime folder if `node_modules`
/// is a junction/symlink) preloaded with `npm install`, waiting for user confirmation before running.
#[tauri::command]
pub fn launch_npm_install(project_dir: String) -> Result<String, String> {
  let dir = PathBuf::from(project_dir.trim());
  if !dir.join("package.json").is_file() {
    return Err(format!("Keine package.json in {} gefunden.", dir.display()));
  }

  let nm_path = dir.join("node_modules");
  let is_linked = std::fs::symlink_metadata(&nm_path)
    .map(|m| m.file_type().is_symlink())
    .unwrap_or(false);

  #[cfg(target_os = "windows")]
  {
    let (target_dir, npm_cmd, title) = if is_linked {
      if let Ok(resolved_nm) = std::fs::canonicalize(&nm_path) {
        let clean_nm = PathBuf::from(resolved_nm.to_string_lossy().trim_start_matches("\\\\?\\"));
        if let Some(shared_root) = clean_nm.parent() {
          // Collect missing packages from project's package.json so we install them into Shared_Runtimes
          // without touching the project's junction!
          let mut missing_specs: Vec<String> = Vec::new();
          if let Ok(raw) = std::fs::read_to_string(dir.join("package.json")) {
            if let Ok(json) = serde_json::from_str::<Value>(&raw) {
              for field in ["dependencies", "devDependencies"] {
                if let Some(map) = json.get(field).and_then(|v| v.as_object()) {
                  for (name, ver) in map {
                    let mut check_path = clean_nm.clone();
                    for seg in name.split('/') {
                      check_path.push(seg);
                    }
                    if !check_path.join("package.json").is_file() {
                      let v = ver.as_str().unwrap_or("latest").trim();
                      missing_specs.push(format!("{name}@{v}"));
                    }
                  }
                }
              }
            }
          }
          let cmd_str = if missing_specs.is_empty() {
            "npm install --no-audit --no-fund".to_string()
          } else {
            format!("npm install --no-save --no-audit --no-fund {}", missing_specs.join(" "))
          };
          (shared_root.to_path_buf(), cmd_str, "Shared Runtime npm install")
        } else {
          (dir.clone(), "npm install".to_string(), "npm install")
        }
      } else {
        (dir.clone(), "npm install".to_string(), "npm install")
      }
    } else {
      (dir.clone(), "npm install".to_string(), "npm install")
    };

    let dir_str = target_dir.to_string_lossy().to_string();
    let script = format!(
      "echo. & echo ================================================== & echo   {title} in: {dir_str} & echo   Befehl: {npm_cmd} & echo ================================================== & echo   Druecke eine Taste (z. B. ENTER) zum Installieren, & echo   oder schliesse das Fenster zum Abbrechen. & echo. & pause & {npm_cmd}"
    );
    Command::new("cmd")
      .current_dir(&target_dir)
      .args(["/C", "start", title, "cmd", "/K", &script])
      .spawn()
      .map_err(|e| format!("Terminal konnte nicht gestartet werden: {e}"))?;
    return Ok(dir_str);
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = is_linked;
    Err("Nur unter Windows unterstützt.".to_string())
  }
}
