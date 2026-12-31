use super::super::cache::{link_project_to_shared_runtime, prepare_shared_runtime};
use super::super::stacks::{resolve_shared_runtimes_dir, frontend_packages_ready};
use super::{emit_progress, GeneratedFileEntry};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

pub(super) fn find_all_dirs_with_file_recursive(
  root: &Path,
  filename: &str,
  depth: usize,
  out: &mut Vec<PathBuf>,
) {
  if root.join(filename).exists() {
    out.push(root.to_path_buf());
  }
  if depth == 0 {
    return;
  }
  if let Ok(entries) = fs::read_dir(root) {
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_dir() {
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        if matches!(name, "node_modules" | "vendor" | ".venv" | ".git" | "target" | "bin" | "obj" | "dist") {
          continue;
        }
        find_all_dirs_with_file_recursive(&path, filename, depth - 1, out);
      }
    }
  }
}

pub(super) fn detect_stack_for_package_json(dir: &Path, fallback_stack: &str) -> String {
  let pkg_content = fs::read_to_string(dir.join("package.json")).unwrap_or_default();
  if pkg_content.contains("\"@tauri-apps") || dir.join("src-tauri").join("Cargo.toml").exists() {
    "tauri-desktop".to_string()
  } else if pkg_content.contains("\"@angular/core\"") || pkg_content.contains("\"@angular/cli\"") {
    "angular-app".to_string()
  } else if pkg_content.contains("\"vue\"") || pkg_content.contains("\"@vitejs/plugin-vue\"") {
    "vue-vite".to_string()
  } else if pkg_content.contains("\"vite\"") || pkg_content.contains("\"react\"") {
    "react-vite".to_string()
  } else if pkg_content.contains("\"express\"") || dir.to_string_lossy().to_lowercase().contains("backend") {
    "node-express".to_string()
  } else {
    fallback_stack.to_string()
  }
}

pub(super) fn find_all_csproj_dirs(root: &Path, depth: usize, out: &mut Vec<PathBuf>) {
  if let Ok(entries) = fs::read_dir(root) {
    let mut dirs = Vec::new();
    let mut has_csproj = false;
    for entry in entries.flatten() {
      let path = entry.path();
      if path.is_file() {
        if let Some(fname) = path.file_name().and_then(|n| n.to_str()) {
          if fname.ends_with(".csproj") {
            has_csproj = true;
          }
        }
      } else if path.is_dir() {
        let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        if !matches!(name, "node_modules" | "vendor" | ".venv" | ".git" | "target" | "bin" | "obj" | "dist") {
          dirs.push(path);
        }
      }
    }
    if has_csproj {
      out.push(root.to_path_buf());
    }
    if depth > 0 {
      for sub in dirs {
        find_all_csproj_dirs(&sub, depth - 1, out);
      }
    }
  }
}

pub(super) fn write_generated_files(
  root: &Path,
  target_dir: &str,
  files: &[GeneratedFileEntry],
) -> Result<usize, String> {
  if !root.exists() {
    fs::create_dir_all(root)
      .map_err(|e| format!("Konnte Zielordner nicht anlegen ({target_dir}): {e}"))?;
  }

  let mut files_written = 0usize;
  for file in files {
    let rel = PathBuf::from(&file.path);
    if rel.as_os_str().is_empty() || rel.components().any(|c| !matches!(
      c, std::path::Component::Normal(_) | std::path::Component::CurDir
    )) {
      return Err("Ungültiger relativer Deployment-Pfad.".into());
    }
    let full_path = root.join(rel);
    crate::ipc_guard::check_local_path(&full_path)?;
    if let Some(parent) = full_path.parent() {
      let _ = fs::create_dir_all(parent);
      // Wenn sich eine .csproj ändert (z. B. Wechsel von net9.0 auf net10.0), alte bin/obj-Artefakte entfernen
      if full_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("csproj"))
        .unwrap_or(false)
      {
        if let Ok(existing) = fs::read_to_string(&full_path) {
          if existing != file.content {
            let _ = fs::remove_dir_all(parent.join("bin"));
            let _ = fs::remove_dir_all(parent.join("obj"));
          }
        }
      }
    }
    fs::write(&full_path, &file.content)
      .map_err(|e| format!("Fehler beim Schreiben von {}: {e}", full_path.display()))?;
    files_written += 1;
  }

  Ok(files_written)
}

pub(super) async fn link_shared_runtimes_and_icons(
  app: &AppHandle,
  root: &Path,
  project_name: &str,
  target_dir: &str,
  stack: &str,
  port: u16,
) -> Result<bool, String> {
  let mut junction_linked = false;
  let mut pkg_dirs = Vec::new();
  find_all_dirs_with_file_recursive(root, "package.json", 4, &mut pkg_dirs);

  for pkg_dir in &pkg_dirs {
    let dir_stack = detect_stack_for_package_json(pkg_dir, stack);
    let shared_stack_dir = resolve_shared_runtimes_dir(app)?.join(&dir_stack);
    let shared_nm = shared_stack_dir.join("node_modules");
    let pool_missing = !shared_nm.exists() || !frontend_packages_ready(&shared_stack_dir, &dir_stack);

    let mut project_deps: Vec<(String, String)> = Vec::new();
    if let Ok(raw) = fs::read_to_string(pkg_dir.join("package.json")) {
      if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
        for field in ["dependencies", "devDependencies"] {
          if let Some(map) = json.get(field).and_then(|v| v.as_object()) {
            for (pkg_name, ver_val) in map {
              let ver = ver_val.as_str().unwrap_or("latest").trim();
              if !pkg_name.is_empty() {
                project_deps.push((pkg_name.clone(), ver.to_string()));
              }
            }
          }
        }
      }
    }

    let missing_in_pool = |deps: &[(String, String)], nm: &Path| -> Vec<String> {
      deps
        .iter()
        .filter(|(name, _)| {
          let mut check_path = nm.to_path_buf();
          for seg in name.split('/') {
            check_path.push(seg);
          }
          !check_path.join("package.json").is_file()
        })
        .map(|(name, ver)| {
          if ver.is_empty() || ver == "*" {
            name.clone()
          } else {
            format!("{name}@{ver}")
          }
        })
        .collect()
    };

    let initial_missing = if pool_missing {
      Vec::new()
    } else {
      missing_in_pool(&project_deps, &shared_nm)
    };

    if pool_missing || !initial_missing.is_empty() {
      emit_progress(
        app,
        project_name,
        target_dir,
        port,
        40,
        "Abhängigkeiten",
        &format!("Installiere fehlende Pakete für '{dir_stack}' in Shared_Runtimes..."),
        false,
        None,
      );
      if pool_missing {
        let app_prep = app.clone();
        let stack_prep = dir_stack.clone();
        let result = tauri::async_runtime::spawn_blocking(move || prepare_shared_runtime(app_prep, stack_prep))
          .await.map_err(|e| e.to_string())??;
        if !result.success {
          return Err(format!("{} {}", result.message, result.output));
        }
      }

      let extra_specs = missing_in_pool(&project_deps, &shared_nm);
      if !extra_specs.is_empty() {
        let install_dir = shared_stack_dir.clone();
        let specs_for_install = extra_specs.clone();
        let install_out = tauri::async_runtime::spawn_blocking(move || {
          #[cfg(windows)]
          let mut cmd = {
            use std::os::windows::process::CommandExt;
            let mut c = std::process::Command::new("cmd");
            c.args(["/C", "npm", "install", "--no-save", "--no-audit", "--no-fund", "--legacy-peer-deps"]);
            c.creation_flags(0x08000000);
            c
          };
          #[cfg(not(windows))]
          let mut cmd = {
            let mut c = std::process::Command::new("npm");
            c.args(["install", "--no-save", "--no-audit", "--no-fund", "--legacy-peer-deps"]);
            c
          };
          cmd.args(&specs_for_install).current_dir(&install_dir);
          cmd.output()
        })
        .await;
        if let Ok(Ok(out)) = install_out {
          if !out.status.success() {
            let stderr = String::from_utf8_lossy(&out.stderr);
            super::process_launcher::emit_runner_log(
              app,
              &format!("runner_{port}"),
              project_name,
              "stderr",
              format!(
                "[Shared_Runtimes] Nachinstallation für '{dir_stack}' fehlgeschlagen ({}): {}",
                extra_specs.join(", "),
                stderr.lines().take(5).collect::<Vec<_>>().join(" | ")
              ),
            );
          }
        }
      }
    }

    let link = link_project_to_shared_runtime(app.clone(), pkg_dir.to_string_lossy().to_string(), dir_stack)?;
    if !link.success {
      return Err(link.message);
    }
    junction_linked = true;

    if pkg_dir.join("src-tauri").join("Cargo.toml").is_file() {
      let _ = crate::ops::packaging::sync_tauri_icons_to_project(
        app.clone(),
        pkg_dir.to_string_lossy().to_string(),
        None,
      );
    }
  }

  if root.join("src-tauri").join("Cargo.toml").is_file() {
    let _ = crate::ops::packaging::sync_tauri_icons_to_project(
      app.clone(),
      root.to_string_lossy().to_string(),
      None,
    );
  }

  Ok(junction_linked)
}
