use crate::ops::LocalCmdResult;
use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildLogEvent {
  pub stream: String,
  pub line: String,
  pub done: bool,
  pub success: Option<bool>,
}

fn copy_icon_dir_files(src: &Path, dst: &Path) -> Result<usize, String> {
  if !dst.exists() {
    fs::create_dir_all(dst).map_err(|e| format!("Konnte Ziel-Icon-Ordner nicht anlegen: {e}"))?;
  }
  let mut count = 0usize;
  let entries = fs::read_dir(src).map_err(|e| format!("Konnte Quell-Icons nicht lesen: {e}"))?;
  for entry in entries.flatten() {
    let path = entry.path();
    if path.is_file() {
      if let Some(name) = path.file_name() {
        if fs::copy(&path, dst.join(name)).is_ok() {
          count += 1;
        }
      }
    }
  }
  Ok(count)
}

#[tauri::command]
pub fn sync_tauri_icons_to_project(
  app: AppHandle,
  target_dir: String,
  custom_icon_path: Option<String>,
) -> Result<usize, String> {
  let root = PathBuf::from(&target_dir);
  let target_icons_dir = if root.join("src-tauri").exists() {
    root.join("src-tauri").join("icons")
  } else if root.join("frontend").join("src-tauri").exists() {
    root.join("frontend").join("src-tauri").join("icons")
  } else {
    root.join("src-tauri").join("icons")
  };

  if let Some(custom) = custom_icon_path.filter(|s| !s.trim().is_empty()) {
    let src = PathBuf::from(custom.trim());
    if !src.exists() {
      return Err(format!("Ausgewähltes Icon existiert nicht: {custom}"));
    }
    if src.is_dir() {
      return copy_icon_dir_files(&src, &target_icons_dir);
    }
    if !target_icons_dir.exists() {
      fs::create_dir_all(&target_icons_dir)
        .map_err(|e| format!("Konnte Icon-Ordner nicht anlegen: {e}"))?;
    }
    let ext = src
      .extension()
      .and_then(|e| e.to_str())
      .unwrap_or("png")
      .to_lowercase();
    let dst_name = if ext == "ico" { "icon.ico" } else { "icon.png" };
    fs::copy(&src, target_icons_dir.join(dst_name))
      .map_err(|e| format!("Icon konnte nicht kopiert werden: {e}"))?;
    return Ok(1);
  }

  let mut candidates: Vec<PathBuf> = Vec::new();
  if let Ok(res_dir) = app.path().resource_dir() {
    candidates.push(res_dir.join("icons"));
  }
  candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("icons"));

  for src in candidates {
    if src.exists() && src.is_dir() {
      return copy_icon_dir_files(&src, &target_icons_dir);
    }
  }

  // Fallback: direkt eingebettete Standard-Icons ins Zielverzeichnis schreiben (funktioniert auch im installierten Release-Bundle)
  if !target_icons_dir.exists() {
    fs::create_dir_all(&target_icons_dir)
      .map_err(|e| format!("Konnte Icon-Ordner nicht anlegen: {e}"))?;
  }
  let embedded: [(&str, &[u8]); 5] = [
    ("32x32.png", include_bytes!("../../../icons/32x32.png")),
    ("128x128.png", include_bytes!("../../../icons/128x128.png")),
    ("128x128@2x.png", include_bytes!("../../../icons/128x128@2x.png")),
    ("icon.icns", include_bytes!("../../../icons/icon.icns")),
    ("icon.ico", include_bytes!("../../../icons/icon.ico")),
  ];
  for (name, bytes) in embedded {
    let dst = target_icons_dir.join(name);
    if !dst.exists() {
      fs::write(&dst, bytes).map_err(|e| format!("Konnte {name} nicht schreiben: {e}"))?;
    }
  }
  Ok(embedded.len())
}

fn resolve_tauri_project_dir(root: &Path) -> Option<PathBuf> {
  if root.join("src-tauri").join("Cargo.toml").is_file() {
    return Some(root.to_path_buf());
  }
  for sub_name in ["Frontend", "AngularFrontend", "frontend"] {
    let candidate = root.join(sub_name);
    if candidate.join("src-tauri").join("Cargo.toml").is_file() {
      return Some(candidate);
    }
  }
  let backend_dir = root.join("Backend");
  if let Ok(entries) = fs::read_dir(&backend_dir) {
    for entry in entries.flatten() {
      let candidate = entry.path();
      if candidate.is_dir() && candidate.join("src-tauri").join("Cargo.toml").is_file() {
        return Some(candidate);
      }
    }
  }
  None
}

#[tauri::command]
pub async fn build_local_tauri_app(app: AppHandle, target_dir: String) -> Result<LocalCmdResult, String> {
  let dir = PathBuf::from(&target_dir);
  if !dir.exists() {
    return Err(format!("Zielordner existiert nicht: {target_dir}"));
  }

  let tauri_dir = resolve_tauri_project_dir(&dir)
    .ok_or_else(|| format!("Kein Tauri-Projekt (src-tauri/Cargo.toml) in '{target_dir}' gefunden."))?;
  let pkg_json = fs::read_to_string(tauri_dir.join("package.json")).unwrap_or_default();
  let use_tauri_build_script = pkg_json.contains("\"tauri:build\"");

  // Vorherigen Build ggf. stoppen
  let reg = app.state::<crate::ops::process_manager::ProcessRegistry>();
  let _ = crate::ops::process_manager::stop_local_runner(reg, "tauri_build".to_string());

  let app_clone = app.clone();
  let dir_clone = tauri_dir;

  tauri::async_runtime::spawn_blocking(move || {
    let npm_args: Vec<&str> = if use_tauri_build_script {
      vec!["run", "tauri:build"]
    } else {
      vec!["run", "tauri", "build"]
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
      use std::os::windows::process::CommandExt;
      let mut c = Command::new("cmd");
      c.arg("/C").arg("npm").args(&npm_args).creation_flags(0x0800_0000);
      c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
      let mut c = Command::new("npm");
      c.args(&npm_args);
      c
    };

    let shared_cargo_target = crate::runtimes::stacks::resolve_shared_runtimes_dir(&app)
      .map(|d| d.join("tauri-desktop").join("cargo-target"))
      .ok();
    if let Some(ref ct) = shared_cargo_target {
      let _ = fs::create_dir_all(ct);
      cmd.env("CARGO_TARGET_DIR", ct);
    }

    cmd
      .current_dir(&dir_clone)
      .stdout(Stdio::piped())
      .stderr(Stdio::piped());

    let mut child = cmd
      .spawn()
      .map_err(|e| format!("Tauri-Build konnte nicht gestartet werden: {e}"))?;
    let pid = child.id();

    {
      let reg = app_clone.state::<crate::ops::process_manager::ProcessRegistry>();
      if let Ok(mut map) = reg.0.lock() {
        map.insert(
          "tauri_build".to_string(),
          crate::ops::process_manager::RunningProcessInfo {
            id: "tauri_build".to_string(),
            pid,
            project_name: "Tauri Build".to_string(),
            target_dir: dir_clone.to_string_lossy().to_string(),
            port: 0,
            command: "npm run tauri build".to_string(),
            started_at_ms: 0,
          },
        );
      }
    }

    if let Some(stdout) = child.stdout.take() {
      let app_out = app_clone.clone();
      std::thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
          let _ = app_out.emit(
            "build-log",
            BuildLogEvent {
              stream: "stdout".to_string(),
              line,
              done: false,
              success: None,
            },
          );
        }
      });
    }

    if let Some(stderr) = child.stderr.take() {
      let app_err = app_clone.clone();
      std::thread::spawn(move || {
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
          let _ = app_err.emit(
            "build-log",
            BuildLogEvent {
              stream: "stderr".to_string(),
              line,
              done: false,
              success: None,
            },
          );
        }
      });
    }

    let status = child
      .wait()
      .map_err(|e| format!("Fehler beim Warten auf Tauri-Build: {e}"))?;

    {
      let reg = app_clone.state::<crate::ops::process_manager::ProcessRegistry>();
      if let Ok(mut map) = reg.0.lock() {
        if map.get("tauri_build").map(|p| p.pid) == Some(pid) {
          map.remove("tauri_build");
        }
      }
    }

    let ok = status.success();
    let msg = if ok {
      "Tauri-Build erfolgreich abgeschlossen.".to_string()
    } else {
      format!("Tauri-Build beendet (Code: {:?}).", status.code())
    };

    let _ = app_clone.emit(
      "build-log",
      BuildLogEvent {
        stream: "stdout".to_string(),
        line: msg.clone(),
        done: true,
        success: Some(ok),
      },
    );

    Ok(LocalCmdResult {
      success: ok,
      is_repo: None,
      stdout: if ok { msg } else { String::new() },
      stderr: if ok { String::new() } else { format!("Exit-Code: {:?}", status.code()) },
    })
  })
  .await
  .map_err(|e| format!("Build-Task-Fehler: {e}"))?
}
