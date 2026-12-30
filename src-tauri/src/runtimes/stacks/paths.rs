use super::manifests::frontend_packages_ready;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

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
