use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use std::process::Command;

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
