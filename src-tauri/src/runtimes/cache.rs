use super::stacks::{
  dir_size_bytes, is_stack_installed, resolve_shared_runtimes_dir, run_npm_streaming_in_dir,
  stack_package_json, STACK_DEFS,
};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use tauri::AppHandle;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeStackStatus {
  pub id: String,
  pub label: String,
  pub description: String,
  pub kind: String,
  pub path: String,
  pub installed: bool,
  pub size_mb: f64,
  pub env_hint: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedRuntimesOverview {
  pub base_dir: String,
  pub stacks: Vec<RuntimeStackStatus>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeActionResult {
  pub success: bool,
  pub stack: String,
  pub message: String,
  pub output: String,
}

#[tauri::command]
pub fn get_shared_runtimes_status(app: AppHandle) -> Result<SharedRuntimesOverview, String> {
  let base_dir = resolve_shared_runtimes_dir(&app)?;
  let mut stacks = Vec::new();

  for def in STACK_DEFS {
    let stack_dir = base_dir.join(def.id);
    let installed = is_stack_installed(&stack_dir, def);
    let size_bytes = if installed { dir_size_bytes(&stack_dir) } else { 0 };
    let size_mb = ((size_bytes as f64) / (1024.0 * 1024.0) * 10.0).round() / 10.0;

    let env_hint = match def.id {
      "dotnet-ef" => Some(format!("NUGET_PACKAGES={}", stack_dir.join("packages").display())),
      "tauri-desktop" => Some(format!("CARGO_TARGET_DIR={}", stack_dir.join("cargo-target").display())),
      _ => None,
    };

    stacks.push(RuntimeStackStatus {
      id: def.id.to_string(),
      label: def.label.to_string(),
      description: def.description.to_string(),
      kind: def.kind.to_string(),
      path: stack_dir.to_string_lossy().to_string(),
      installed,
      size_mb,
      env_hint,
    });
  }

  Ok(SharedRuntimesOverview {
    base_dir: base_dir.to_string_lossy().to_string(),
    stacks,
  })
}

#[tauri::command]
pub fn prepare_shared_runtime(app: AppHandle, stack: String) -> Result<RuntimeActionResult, String> {
  let def = STACK_DEFS
    .iter()
    .find(|d| d.id == stack)
    .ok_or_else(|| format!("Unbekannter Runtime-Stack: {stack}"))?;

  let base_dir = resolve_shared_runtimes_dir(&app)?;
  let stack_dir = base_dir.join(def.id);
  fs::create_dir_all(&stack_dir).map_err(|e| format!("Fehler beim Anlegen von {}: {e}", stack_dir.display()))?;

  match def.kind {
    "npm" | "tauri" => {
      if let Some(pkg_json) = stack_package_json(def.id) {
        let pkg_path = stack_dir.join("package.json");
        fs::write(&pkg_path, pkg_json).map_err(|e| format!("Konnte package.json nicht schreiben: {e}"))?;
      }
      if def.id == "tauri-desktop" {
        let _ = fs::create_dir_all(stack_dir.join("cargo-target"));
      }
      match run_npm_streaming_in_dir(&app, &stack_dir, &["install", "--prefer-offline", "--no-audit", "--no-fund"], def.label) {
        Ok(out) => Ok(RuntimeActionResult {
          success: true,
          stack,
          message: format!("{} wurde im zentralen Store installiert.", def.label),
          output: out,
        }),
        Err(err) => Ok(RuntimeActionResult {
          success: false,
          stack,
          message: format!("Installation von {} fehlgeschlagen.", def.label),
          output: err,
        }),
      }
    }
    "dotnet" => {
      let pkg_dir = stack_dir.join("packages");
      fs::create_dir_all(&pkg_dir).map_err(|e| format!("Konnte NuGet-Cache nicht anlegen: {e}"))?;
      Ok(RuntimeActionResult {
        success: true,
        stack,
        message: format!("NuGet-Cache bereit unter {}", pkg_dir.display()),
        output: format!("Setze NUGET_PACKAGES={} für zukünftige dotnet restore/build Läufe.", pkg_dir.display()),
      })
    }
    "cms" => {
      for sub in ["wordpress", "nextcloud", "headless-cms"] {
        fs::create_dir_all(stack_dir.join(sub)).map_err(|e| format!("Fehler: {e}"))?;
      }
      fs::write(stack_dir.join(".initialized"), "1").map_err(|e| format!("Fehler: {e}"))?;
      Ok(RuntimeActionResult {
        success: true,
        stack,
        message: "CMS-Template-Cache initialisiert (WordPress, Nextcloud, Headless CMS).".to_string(),
        output: stack_dir.to_string_lossy().to_string(),
      })
    }
    _ => Err("Nicht unterstützter Stack-Typ".to_string()),
  }
}

#[tauri::command]
pub fn update_shared_runtime(app: AppHandle, stack: String) -> Result<RuntimeActionResult, String> {
  let def = STACK_DEFS
    .iter()
    .find(|d| d.id == stack)
    .ok_or_else(|| format!("Unbekannter Runtime-Stack: {stack}"))?;

  let base_dir = resolve_shared_runtimes_dir(&app)?;
  let stack_dir = base_dir.join(def.id);
  if !stack_dir.exists() {
    return prepare_shared_runtime(app, stack);
  }

  match def.kind {
    "npm" | "tauri" => {
      if let Some(pkg_json) = stack_package_json(def.id) {
        let pkg_path = stack_dir.join("package.json");
        let _ = fs::write(&pkg_path, pkg_json);
      }
      match run_npm_streaming_in_dir(&app, &stack_dir, &["install", "--prefer-offline", "--no-audit", "--no-fund"], def.label) {
        Ok(out) => Ok(RuntimeActionResult {
          success: true,
          stack,
          message: format!("{} wurde inkrementell aktualisiert.", def.label),
          output: out,
        }),
        Err(err) => Ok(RuntimeActionResult {
          success: false,
          stack,
          message: format!("Update von {} fehlgeschlagen.", def.label),
          output: err,
        }),
      }
    }
    _ => Ok(RuntimeActionResult {
      success: true,
      stack,
      message: format!("{} ist aktuell.", def.label),
      output: String::new(),
    }),
  }
}

#[tauri::command]
pub fn link_project_to_shared_runtime(
  app: AppHandle,
  project_dir: String,
  stack: String,
) -> Result<RuntimeActionResult, String> {
  let base_dir = resolve_shared_runtimes_dir(&app)?;
  let shared_node_modules = base_dir.join(&stack).join("node_modules");
  if !shared_node_modules.exists() || !super::stacks::frontend_packages_ready(&base_dir.join(&stack), &stack) {
    return Err(format!(
      "Zentraler Stack '{stack}' fehlt oder ist veraltet. Bitte zuerst aktualisieren."
    ));
  }

  let target_project = PathBuf::from(&project_dir);
  if !target_project.exists() {
    return Err(format!("Zielordner existiert nicht: {project_dir}"));
  }

  let link_path = target_project.join("node_modules");
  if link_path.exists() {
    #[cfg(target_os = "windows")]
    {
      use std::os::windows::process::CommandExt;
      let _ = Command::new("cmd")
        .args(["/C", "rmdir", &link_path.to_string_lossy()])
        .creation_flags(0x08000000)
        .output();
    }
    #[cfg(not(target_os = "windows"))]
    {
      let _ = fs::remove_file(&link_path);
    }
  }

  #[cfg(target_os = "windows")]
  let output = {
    use std::os::windows::process::CommandExt;
    Command::new("cmd")
      .args([
        "/C",
        "mklink",
        "/J",
        &link_path.to_string_lossy(),
        &shared_node_modules.to_string_lossy(),
      ])
      .creation_flags(0x08000000)
      .output()
      .map_err(|e| format!("Konnte Junction nicht erstellen: {e}"))?
  };

  #[cfg(not(target_os = "windows"))]
  let output = Command::new("ln")
    .args([
      "-s",
      &shared_node_modules.to_string_lossy(),
      &link_path.to_string_lossy(),
    ])
    .output()
    .map_err(|e| format!("Konnte Symlink nicht erstellen: {e}"))?;

  if output.status.success() {
    Ok(RuntimeActionResult {
      success: true,
      stack,
      message: format!("Junction verknüpft: {} -> {}", link_path.display(), shared_node_modules.display()),
      output: String::from_utf8_lossy(&output.stdout).to_string(),
    })
  } else {
    Err(String::from_utf8_lossy(&output.stderr).to_string())
  }
}

#[tauri::command]
pub fn clean_shared_runtime(app: AppHandle, stack: String) -> Result<RuntimeActionResult, String> {
  let def = STACK_DEFS
    .iter()
    .find(|d| d.id == stack)
    .ok_or_else(|| format!("Unbekannter Runtime-Stack: {stack}"))?;

  let base_dir = resolve_shared_runtimes_dir(&app)?;
  let stack_dir = base_dir.join(def.id);
  if stack_dir.exists() {
    fs::remove_dir_all(&stack_dir)
      .map_err(|e| format!("Konnte Cache für {} nicht löschen: {e}", def.label))?;
  }

  Ok(RuntimeActionResult {
    success: true,
    stack,
    message: format!("Cache für {} geleert.", def.label),
    output: String::new(),
  })
}
