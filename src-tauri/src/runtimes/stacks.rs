use serde::Serialize;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct StreamingLogEvent {
  pub runner_id: String,
  pub service: String,
  pub stream: String,
  pub line: String,
  pub timestamp_ms: u64,
}

pub struct StackDef {
  pub id: &'static str,
  pub label: &'static str,
  pub description: &'static str,
  pub kind: &'static str,
}

pub const STACK_DEFS: &[StackDef] = &[
  StackDef {
    id: "react-vite",
    label: "React + Vite + Tailwind",
    description: "Zentraler node_modules-Pool für generierte React-Frontends (per Windows-Junction verlinkt).",
    kind: "npm",
  },
  StackDef {
    id: "angular-app",
    label: "Angular 19 + CLI",
    description: "Zentraler node_modules-Pool für generierte Angular-Frontends (per Windows-Junction verlinkt).",
    kind: "npm",
  },
  StackDef {
    id: "vue-vite",
    label: "Vue 3 + Vite",
    description: "Zentraler node_modules-Pool für generierte Vue-Frontends (per Windows-Junction verlinkt).",
    kind: "npm",
  },
  StackDef {
    id: "node-express",
    label: "Node.js + Express + SQLite",
    description: "Zentraler node_modules-Pool für generierte Node/TypeScript-Backends & APIs.",
    kind: "npm",
  },
  StackDef {
    id: "tauri-desktop",
    label: "Rust Tauri v2 Desktop",
    description: "Zentraler Tauri-CLI/API-Pool & gemeinsamer Cargo-Target-Cache für Desktop-Builds.",
    kind: "tauri",
  },
  StackDef {
    id: "dotnet-ef",
    label: "C# .NET + EF Core",
    description: "Gemeinsamer NuGet-Cache (NUGET_PACKAGES) für .NET APIs ohne doppelte Paket-Downloads.",
    kind: "dotnet",
  },
  StackDef {
    id: "cms-templates",
    label: "WordPress / Nextcloud / CMS",
    description: "Lokaler Basis-Cache für CMS-Scaffolds, Plugins & SQL-Migrationsvorlagen.",
    kind: "cms",
  },
];

pub fn resolve_shared_runtimes_dir(app: &AppHandle) -> Result<PathBuf, String> {
  // Prüfe, ob ein benutzerdefinierter Store-Pfad gesetzt wurde
  if let Ok(cfg_dir) = app.path().app_data_dir() {
    let cfg_file = cfg_dir.join("shared_runtimes_dir.txt");
    if let Ok(custom) = fs::read_to_string(&cfg_file) {
      let trimmed = custom.trim();
      if !trimmed.is_empty() {
        let custom_path = PathBuf::from(trimmed);
        if !custom_path.exists() {
          fs::create_dir_all(&custom_path)
            .map_err(|e| format!("Konnte benutzerdefinierten Shared_Runtimes-Ordner nicht anlegen: {e}"))?;
        }
        return Ok(custom_path);
      }
    }
  }

  // Standard: %LOCALAPPDATA%\DB Studio Pro\Shared_Runtimes (bewusst außerhalb von Dokumente / OneDrive!)
  let base_dir = app
    .path()
    .local_data_dir()
    .or_else(|_| app.path().app_local_data_dir())
    .or_else(|_| app.path().app_data_dir())
    .map_err(|e| format!("Konnte AppData-Local-Verzeichnis nicht auflösen: {e}"))?;

  let shared_dir = base_dir.join("DB Studio Pro").join("Shared_Runtimes");
  if !shared_dir.exists() {
    fs::create_dir_all(&shared_dir)
      .map_err(|e| format!("Konnte Shared_Runtimes-Ordner nicht anlegen: {e}"))?;
  }
  Ok(shared_dir)
}

#[tauri::command]
pub fn set_shared_runtimes_dir(app: AppHandle, new_dir: String) -> Result<String, String> {
  let trimmed = new_dir.trim();
  if trimmed.is_empty() {
    return Err("Bitte einen gültigen Ordnerpfad angeben.".to_string());
  }
  let target = PathBuf::from(trimmed);
  if !target.exists() {
    fs::create_dir_all(&target)
      .map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
  }
  let cfg_dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Konnte Konfigurationsordner nicht auflösen: {e}"))?;
  if !cfg_dir.exists() {
    fs::create_dir_all(&cfg_dir).map_err(|e| format!("Fehler: {e}"))?;
  }
  fs::write(cfg_dir.join("shared_runtimes_dir.txt"), target.to_string_lossy().as_bytes())
    .map_err(|e| format!("Konnte Pfad-Einstellung nicht speichern: {e}"))?;
  Ok(target.to_string_lossy().to_string())
}

pub fn dir_size_bytes(path: &Path) -> u64 {
  if !path.exists() {
    return 0;
  }
  let mut total: u64 = 0;
  if let Ok(entries) = fs::read_dir(path) {
    for entry in entries.flatten() {
      let p = entry.path();
      if let Ok(meta) = entry.metadata() {
        if meta.is_file() {
          total += meta.len();
        } else if meta.is_dir() && !meta.file_type().is_symlink() {
          total += dir_size_bytes(&p);
        }
      }
    }
  }
  total
}

// Use the same install sources and resolved versions as the Studio build.
fn studio_packages() -> &'static serde_json::Value {
  static PACKAGES: std::sync::OnceLock<serde_json::Value> = std::sync::OnceLock::new();
  PACKAGES.get_or_init(|| {
    let lock: serde_json::Value = serde_json::from_str(include_str!("../../../frontend/package-lock.json"))
      .expect("Invalid Studio lockfile");
    let packages = &lock["packages"];
    serde_json::json!({
      "xlsx": packages[""]["dependencies"]["xlsx"],
      "xlsx_version": packages["node_modules/xlsx"]["version"],
      "tailwindcss": packages[""]["devDependencies"]["tailwindcss-v3"].as_str().unwrap()
        .trim_start_matches("npm:tailwindcss@"),
      "tailwind_version": packages["node_modules/tailwindcss-v3"]["version"]
    })
  })
}

pub fn stack_package_json(stack_id: &str) -> Option<String> {
  match stack_id {
    "react-vite" => Some(
      r#"{
  "name": "dbstudio-shared-react-vite",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "@tanstack/react-query": "^5.51.1",
    "lucide-react": "^0.460.0",
    "zustand": "^4.5.0",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.3.0",
    "axios": "^1.7.9",
    "react-router-dom": "^6.28.0",
    "react-joyride": "^2.8.2",
    "react-big-calendar": "^1.13.0",
    "date-fns": "^3.6.0",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.1",
    "react-markdown": "^9.0.1",
    "remark-gfm": "^4.0.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.18",
    "@types/react-dom": "^18.3.1",
    "@types/react-big-calendar": "^1.8.9",
    "@types/node": "^22.14.0",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.38",
    "tailwindcss": null,
    "typescript": "^5.8.2",
    "vite": "^6.2.0"
  }
}
"#,
    ),
    "angular-app" => Some(
      r#"{
  "name": "dbstudio-shared-angular-app",
  "private": true,
  "version": "1.0.0",
  "dependencies": {
    "@angular/animations": "^19.0.0",
    "@angular/common": "^19.0.0",
    "@angular/compiler": "^19.0.0",
    "@angular/core": "^19.0.0",
    "@angular/forms": "^19.0.0",
    "@angular/platform-browser": "^19.0.0",
    "@angular/platform-browser-dynamic": "^19.0.0",
    "@angular/router": "^19.0.0",
    "rxjs": "~7.8.1",
    "tslib": "^2.6.3",
    "zone.js": "~0.15.0",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.2",
    "lucide-angular": "0.487.0"
  },
  "devDependencies": {
    "@angular-devkit/build-angular": "^19.0.0",
    "@angular/cli": "^19.0.0",
    "@angular/compiler-cli": "^19.0.0",
    "typescript": "~5.6.2",
    "tailwindcss": null,
    "postcss": "^8.4.49",
    "autoprefixer": "^10.4.20"
  }
}
"#,
    ),
    "vue-vite" => Some(r#"{
  "name": "shared-vue-vite-runtime",
  "private": true,
  "version": "1.0.0",
  "dependencies": {
    "vue": "^3.4.21",
    "vue-router": "^4.3.0",
    "pinia": "^2.1.7",
    "lucide-vue-next": "^0.363.0",
    "axios": "^1.6.8",
    "xlsx": null,
    "jspdf": "^2.5.1",
    "jspdf-autotable": "^3.8.2"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.0.4",
    "vue-tsc": "^2.0.11",
    "vite": "^5.2.8",
    "tailwindcss": null,
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.38",
    "typescript": "^5.4.5"
  }
}"#),
    "node-express" => Some(
      r#"{
  "name": "dbstudio-shared-node-express",
  "private": true,
  "version": "1.1.0",
  "type": "module",
  "dependencies": {
    "express": "^5.2.1",
    "cors": "^2.8.5",
    "dotenv": "^16.4.5",
    "sql.js": "^1.10.2"
  },
  "devDependencies": {
    "@types/express": "^5.0.6",
    "@types/cors": "^2.8.17",
    "@types/node": "^22.14.0",
    "tsx": "^4.23.0",
    "typescript": "^5.8.2"
  }
}
"#,
    ),
    "tauri-desktop" => Some(
      r#"{
  "name": "dbstudio-shared-tauri-desktop",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "dependencies": {
    "@tauri-apps/api": "^2.5.0",
    "xlsx": null
  },
  "devDependencies": {
    "@tauri-apps/cli": "^2.5.0"
  }
}
"#,
    ),
    _ => None,
  }.map(|template| {
    let mut manifest: serde_json::Value = serde_json::from_str(template).expect("Invalid runtime template");
    if manifest["dependencies"].get("xlsx").is_some() {
      manifest["dependencies"]["xlsx"] = studio_packages()["xlsx"].clone();
    }
    if manifest["devDependencies"].get("tailwindcss").is_some() {
      manifest["devDependencies"]["tailwindcss"] = studio_packages()["tailwindcss"].clone();
    }
    serde_json::to_string_pretty(&manifest).unwrap()
  })
}

// A pre-upgrade pool can already contain xlsx, so presence alone is insufficient.
pub fn frontend_packages_ready(stack_dir: &Path, stack: &str) -> bool {
  if !matches!(stack, "react-vite" | "angular-app" | "vue-vite" | "tauri-desktop") {
    return true;
  }
  let installed = |name: &str, version: &str| {
    fs::read_to_string(stack_dir.join("node_modules").join(name).join("package.json"))
      .ok()
      .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
      .is_some_and(|pkg| pkg["name"] == name && pkg["version"] == studio_packages()[version])
  };
  installed("xlsx", "xlsx_version") && (stack == "tauri-desktop" || installed("tailwindcss", "tailwind_version"))
}

#[cfg(test)]
#[test]
fn shared_frontends_require_current_sheetjs() {
  let dir = tempfile::tempdir().unwrap();
  let file = dir.path().join("node_modules/xlsx/package.json");
  fs::create_dir_all(file.parent().unwrap()).unwrap();
  let studio: serde_json::Value = serde_json::from_str(include_str!("../../../frontend/package.json")).unwrap();
  for stack in ["react-vite", "angular-app", "vue-vite", "tauri-desktop"] {
    let manifest: serde_json::Value = serde_json::from_str(&stack_package_json(stack).unwrap()).unwrap();
    assert_eq!(manifest["dependencies"]["xlsx"], studio["dependencies"]["xlsx"]);
    if stack != "tauri-desktop" {
      assert_eq!(manifest["devDependencies"]["tailwindcss"], studio_packages()["tailwindcss"]);
    }
    let tailwind = dir.path().join("node_modules/tailwindcss/package.json");
    fs::create_dir_all(tailwind.parent().unwrap()).unwrap();
    fs::write(&tailwind, r#"{"name":"tailwindcss","version":"2.0.0"}"#).unwrap();
    fs::write(&file, serde_json::json!({"name":"xlsx","version":studio_packages()["xlsx_version"]}).to_string()).unwrap();
    assert_eq!(frontend_packages_ready(dir.path(), stack), stack == "tauri-desktop");
    fs::write(&tailwind, serde_json::json!({"name":"tailwindcss","version":studio_packages()["tailwind_version"]}).to_string()).unwrap();
    assert!(frontend_packages_ready(dir.path(), stack));
    for (contents, expected) in [
      ("{}", false),
      (r#"{"name":"xlsx","version":"0.18.5"}"#, false),
    ] {
      fs::write(&file, contents).unwrap();
      assert_eq!(frontend_packages_ready(dir.path(), stack), expected);
    }
  }
  assert!(frontend_packages_ready(dir.path(), "node-express"));
}

pub fn is_stack_installed(stack_dir: &Path, def: &StackDef) -> bool {
  match def.kind {
    "npm" | "tauri" => stack_dir.join("node_modules").exists() && frontend_packages_ready(stack_dir, def.id),
    "dotnet" => {
      stack_dir.join("packages").exists()
        && fs::read_dir(stack_dir.join("packages"))
          .map(|mut d| d.next().is_some())
          .unwrap_or(false)
    }
    "cms" => stack_dir.join(".initialized").exists(),
    _ => false,
  }
}

/// Führt `npm` im Silent-Mode (ohne sichtbares CMD-Fenster) aus und streamt jede Zeile live an `runner-log`.
pub fn run_npm_streaming_in_dir(
  app: &AppHandle,
  dir: &Path,
  args: &[&str],
  service_name: &str,
) -> Result<String, String> {
  let now = || {
    SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis() as u64)
      .unwrap_or(0)
  };

  let _ = app.emit(
    "runner-log",
    StreamingLogEvent {
      runner_id: "shared_runtime".to_string(),
      service: service_name.to_string(),
      stream: "stdout".to_string(),
      line: format!("▶ npm {} (in {})", args.join(" "), dir.display()),
      timestamp_ms: now(),
    },
  );

  #[cfg(target_os = "windows")]
  let mut child = Command::new("cmd")
    .arg("/C")
    .arg("npm")
    .args(args)
    .current_dir(dir)
    .creation_flags(CREATE_NO_WINDOW)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("Konnte npm nicht starten: {e}"))?;

  #[cfg(not(target_os = "windows"))]
  let mut child = Command::new("npm")
    .args(args)
    .current_dir(dir)
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .spawn()
    .map_err(|e| format!("Konnte npm nicht starten: {e}"))?;

  let stdout = child.stdout.take();
  let stderr = child.stderr.take();

  let app_out = app.clone();
  let svc_out = service_name.to_string();
  let t_out = std::thread::spawn(move || {
    let mut collected = Vec::new();
    if let Some(out) = stdout {
      for line in BufReader::new(out).lines().map_while(Result::ok) {
        collected.push(line.clone());
        let _ = app_out.emit(
          "runner-log",
          StreamingLogEvent {
            runner_id: "shared_runtime".to_string(),
            service: svc_out.clone(),
            stream: "stdout".to_string(),
            line,
            timestamp_ms: SystemTime::now()
              .duration_since(UNIX_EPOCH)
              .map(|d| d.as_millis() as u64)
              .unwrap_or(0),
          },
        );
      }
    }
    collected.join("\n")
  });

  let app_err = app.clone();
  let svc_err = service_name.to_string();
  let t_err = std::thread::spawn(move || {
    let mut collected = Vec::new();
    if let Some(err) = stderr {
      for line in BufReader::new(err).lines().map_while(Result::ok) {
        collected.push(line.clone());
        let _ = app_err.emit(
          "runner-log",
          StreamingLogEvent {
            runner_id: "shared_runtime".to_string(),
            service: svc_err.clone(),
            stream: "stderr".to_string(),
            line,
            timestamp_ms: SystemTime::now()
              .duration_since(UNIX_EPOCH)
              .map(|d| d.as_millis() as u64)
              .unwrap_or(0),
          },
        );
      }
    }
    collected.join("\n")
  });

  let status = child.wait().map_err(|e| format!("npm wait Fehler: {e}"))?;
  let out_str = t_out.join().unwrap_or_default();
  let err_str = t_err.join().unwrap_or_default();
  let combined = format!("{out_str}\n{err_str}").trim().to_string();

  if status.success() {
    Ok(combined)
  } else {
    Err(combined)
  }
}
