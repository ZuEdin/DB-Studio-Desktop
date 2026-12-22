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

pub struct ProcessRegistry(pub Mutex<HashMap<String, RunningProcessInfo>>);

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
    let mut c = Command::new("cmd");
    c.arg("/C").arg(program).args(args).creation_flags(0x08000000);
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
        let _ = app_clone.emit(
          "runner-log",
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
        let _ = app_clone.emit(
          "runner-log",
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

  // Auf Prozessende warten und aus Registry austragen
  let app_exit = app.clone();
  let runner_id_exit = id.to_string();
  std::thread::spawn(move || {
    let _ = child.wait();
    let reg = app_exit.state::<ProcessRegistry>();
    if let Ok(mut map) = reg.0.lock() {
      if map.get(&runner_id_exit).map(|p| p.pid) == Some(pid) {
        map.remove(&runner_id_exit);
      }
    }
  });

  Ok(info)
}

pub fn stop_all_runners(app: &AppHandle) {
  let registry = app.state::<ProcessRegistry>();
  if let Ok(mut map) = registry.0.lock() {
    for (_, info) in map.drain() {
      kill_pid_tree(info.pid);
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
