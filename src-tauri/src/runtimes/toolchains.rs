//! System toolchain detection and allowlisted 1-click installation helper (Windows winget).
//! Solves fresh user accounts missing Node.js, Python, .NET, PHP, or Composer in PATH.

use serde::Serialize;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct ToolchainSpec {
  id: &'static str,
  label: &'static str,
  required_for: &'static str,
  probe_bin: &'static str,
  probe_args: &'static [&'static str],
  winget_id: &'static str,
  download_url: &'static str,
}

const TOOLCHAINS: &[ToolchainSpec] = &[
  ToolchainSpec {
    id: "node",
    label: "Node.js (LTS + npm)",
    required_for: "React, Vue, Angular, Node.js Backends",
    probe_bin: "node",
    probe_args: &["--version"],
    winget_id: "OpenJS.NodeJS.LTS",
    download_url: "https://nodejs.org/en/download",
  },
  ToolchainSpec {
    id: "python",
    label: "Python 3",
    required_for: "Python FastAPI Backends",
    probe_bin: "python",
    probe_args: &["--version"],
    winget_id: "Python.Python.3.12",
    download_url: "https://www.python.org/downloads/",
  },
  ToolchainSpec {
    id: "dotnet",
    label: ".NET SDK",
    required_for: "C# / .NET Backends",
    probe_bin: "dotnet",
    probe_args: &["--version"],
    winget_id: "Microsoft.DotNet.SDK.10",
    download_url: "https://dotnet.microsoft.com/download",
  },
  ToolchainSpec {
    id: "php",
    label: "PHP 8.3+",
    required_for: "Laravel / PHP Backends",
    probe_bin: "php",
    probe_args: &["--version"],
    winget_id: "PHP.PHP.8.3",
    download_url: "https://windows.php.net/download/",
  },
  ToolchainSpec {
    id: "composer",
    label: "Composer",
    required_for: "Laravel Abhängigkeiten",
    probe_bin: "composer",
    probe_args: &["--version"],
    winget_id: "Composer.Composer",
    download_url: "https://getcomposer.org/download/",
  },
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemToolchainStatus {
  pub id: String,
  pub label: String,
  pub required_for: String,
  pub installed: bool,
  pub version: Option<String>,
  pub winget_available: bool,
  pub install_command: String,
  pub download_url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolchainInstallResult {
  pub success: bool,
  pub tool_id: String,
  pub message: String,
  pub restart_recommended: bool,
}

fn run_probe(bin: &str, args: &[&str]) -> Option<String> {
  let mut cmd = Command::new(bin);
  cmd.args(args);
  #[cfg(windows)]
  cmd.creation_flags(CREATE_NO_WINDOW);

  let output = cmd.output().ok()?;
  if !output.status.success() {
    return None;
  }
  let stdout = String::from_utf8_lossy(&output.stdout);
  let stderr = String::from_utf8_lossy(&output.stderr);
  let line = stdout
    .lines()
    .chain(stderr.lines())
    .map(str::trim)
    .find(|l| !l.is_empty())
    .map(|l| l.chars().take(80).collect::<String>());
  Some(line.unwrap_or_else(|| "installiert".into()))
}

fn probe_spec(spec: &ToolchainSpec) -> Option<String> {
  if let Some(v) = run_probe(spec.probe_bin, spec.probe_args) {
    return Some(v);
  }
  #[cfg(windows)]
  if spec.id == "composer" {
    if let Some(v) = run_probe("composer.bat", spec.probe_args) {
      return Some(v);
    }
  }
  #[cfg(not(windows))]
  if spec.id == "python" {
    if let Some(v) = run_probe("python3", spec.probe_args) {
      return Some(v);
    }
  }
  None
}

fn find_spec(tool_id: &str) -> Result<&'static ToolchainSpec, String> {
  TOOLCHAINS
    .iter()
    .find(|s| s.id == tool_id)
    .ok_or_else(|| format!("Unbekannte oder nicht freigegebene Toolchain-ID: '{tool_id}'"))
}

fn winget_command_for(spec: &ToolchainSpec) -> String {
  format!(
    "winget install -e --id {} --accept-package-agreements --accept-source-agreements",
    spec.winget_id
  )
}

pub fn check_system_toolchains_inner() -> Vec<SystemToolchainStatus> {
  let winget_available = cfg!(windows) && run_probe("winget", &["--version"]).is_some();
  TOOLCHAINS
    .iter()
    .map(|spec| {
      let version = probe_spec(spec);
      SystemToolchainStatus {
        id: spec.id.to_string(),
        label: spec.label.to_string(),
        required_for: spec.required_for.to_string(),
        installed: version.is_some(),
        version,
        winget_available,
        install_command: winget_command_for(spec),
        download_url: spec.download_url.to_string(),
      }
    })
    .collect()
}

pub fn install_system_toolchain_inner(tool_id: &str) -> Result<ToolchainInstallResult, String> {
  let spec = find_spec(tool_id)?;

  #[cfg(not(windows))]
  {
    return Err(format!(
      "Automatische 1-Klick-Installation via winget ist nur unter Windows verfügbar. Bitte {} über den Paketmanager oder {} installieren.",
      spec.label, spec.download_url
    ));
  }

  #[cfg(windows)]
  {
    if run_probe("winget", &["--version"]).is_none() {
      return Err(format!(
        "winget ist auf diesem Benutzerkonto nicht verfügbar. Bitte {} direkt herunterladen: {}",
        spec.label, spec.download_url
      ));
    }

    let mut cmd = Command::new("winget");
    cmd.args([
      "install",
      "-e",
      "--id",
      spec.winget_id,
      "--accept-package-agreements",
      "--accept-source-agreements",
      "--silent",
    ]);
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd
      .output()
      .map_err(|e| format!("winget konnte nicht gestartet werden: {e}"))?;

    if output.status.success() {
      Ok(ToolchainInstallResult {
        success: true,
        tool_id: spec.id.to_string(),
        message: format!(
          "{} wurde erfolgreich installiert. Bitte DB Studio kurz neu starten, damit der aktualisierte Windows-PATH aktiv wird.",
          spec.label
        ),
        restart_recommended: true,
      })
    } else {
      let detail = String::from_utf8_lossy(&output.stdout)
        .lines()
        .chain(String::from_utf8_lossy(&output.stderr).lines())
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .last()
        .unwrap_or("Unbekannter Fehler")
        .to_string();
      Ok(ToolchainInstallResult {
        success: false,
        tool_id: spec.id.to_string(),
        message: format!(
          "Installation von {} über winget fehlgeschlagen ({detail}). Tipp: Befehl kopieren und im Terminal ausführen.",
          spec.label
        ),
        restart_recommended: false,
      })
    }
  }
}

#[tauri::command]
pub fn check_system_toolchains() -> Result<Vec<SystemToolchainStatus>, String> {
  Ok(check_system_toolchains_inner())
}

#[tauri::command]
pub async fn install_system_toolchain(tool_id: String) -> Result<ToolchainInstallResult, String> {
  tauri::async_runtime::spawn_blocking(move || install_system_toolchain_inner(&tool_id))
    .await
    .map_err(|e| format!("Interner Task-Fehler: {e}"))?
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn toolchain_allowlist_blocks_arbitrary_ids_and_shell_injection() {
    for bad in ["", "cmd", "powershell", "node && calc", "php; rm -rf /", "../node"] {
      assert!(find_spec(bad).is_err(), "must reject {bad}");
      assert!(install_system_toolchain_inner(bad).is_err(), "must reject install of {bad}");
    }
    for ok in ["node", "python", "dotnet", "php", "composer"] {
      assert!(find_spec(ok).is_ok(), "must allow {ok}");
    }
  }

  #[test]
  fn check_system_toolchains_returns_all_five_entries() {
    let list = check_system_toolchains_inner();
    assert_eq!(list.len(), 5);
    assert!(list.iter().all(|t| t.install_command.starts_with("winget install -e --id ")));
  }
}
