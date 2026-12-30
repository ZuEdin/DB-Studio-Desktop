use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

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
    .user_agent("DB-Studio-Pro/2.6.0")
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
