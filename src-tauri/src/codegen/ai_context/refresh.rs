use serde::Serialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomFileInventoryItem {
  pub path: String,
  pub lines: usize,
  pub sha256: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RefreshContextReport {
  pub app_dir: String,
  pub custom_files_found: usize,
  pub inventory_path: String,
  pub agents_md_updated: bool,
  pub custom_files: Vec<CustomFileInventoryItem>,
}

fn collect_custom_files_recursive(
  root: &Path,
  current: &Path,
  inside_custom_dir: bool,
  out: &mut Vec<CustomFileInventoryItem>,
) {
  let entries = match fs::read_dir(current) {
    Ok(e) => e,
    Err(_) => return,
  };
  let mut paths: Vec<_> = entries.flatten().map(|e| e.path()).collect();
  paths.sort();

  for p in paths {
    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if matches!(name, "node_modules" | ".git" | "bin" | "obj" | "target" | ".dbstudio") {
      continue;
    }
    if p.is_dir() {
      let is_custom = inside_custom_dir || name.eq_ignore_ascii_case("custom");
      collect_custom_files_recursive(root, &p, is_custom, out);
    } else if inside_custom_dir && p.is_file() {
      if let Ok(bytes) = fs::read(&p) {
        let rel = p
          .strip_prefix(root)
          .unwrap_or(&p)
          .to_string_lossy()
          .replace('\\', "/");
        let lines = String::from_utf8_lossy(&bytes).lines().count();
        let sha256 = format!("{:x}", Sha256::digest(&bytes));
        out.push(CustomFileInventoryItem { path: rel, lines, sha256 });
      }
    }
  }
}

/// B9: Scans Custom/ directories in an existing generated application, writes `.dbstudio/custom-inventory.json`,
/// and updates the bounded Custom Inventory section in `AGENTS.md` without overwriting manual notes.
pub fn refresh_custom_context_in_dir(app_dir: &Path) -> Result<RefreshContextReport, String> {
  if !app_dir.exists() || !app_dir.is_dir() {
    return Err(format!("Anwendungsverzeichnis nicht gefunden: {}", app_dir.display()));
  }

  let mut custom_files = Vec::new();
  collect_custom_files_recursive(app_dir, app_dir, false, &mut custom_files);
  custom_files.sort_by(|a, b| a.path.cmp(&b.path));

  let meta_dir = app_dir.join(".dbstudio");
  fs::create_dir_all(&meta_dir)
    .map_err(|e| format!("Konnte .dbstudio-Ordner nicht anlegen: {e}"))?;
  let inventory_path = meta_dir.join("custom-inventory.json");
  let inv_json = serde_json::to_string_pretty(&json!({
    "customFileCount": custom_files.len(),
    "files": custom_files
  }))
  .map_err(|e| e.to_string())?;
  fs::write(&inventory_path, inv_json)
    .map_err(|e| format!("Konnte custom-inventory.json nicht schreiben: {e}"))?;

  let start_marker = "<!-- DBSTUDIO:CUSTOM_INVENTORY_START -->";
  let end_marker = "<!-- DBSTUDIO:CUSTOM_INVENTORY_END -->";
  let mut block = String::from(start_marker);
  block.push_str("\n## Custom Code Inventory (auto-refreshed)\n");
  if custom_files.is_empty() {
    block.push_str("- No custom files detected yet.\n");
  } else {
    for f in &custom_files {
      block.push_str(&format!("- `{}` ({} lines)\n", f.path, f.lines));
    }
  }
  block.push_str(end_marker);

  let agents_path = app_dir.join("AGENTS.md");
  let mut agents_md_updated = false;
  if agents_path.exists() {
    if let Ok(existing) = fs::read_to_string(&agents_path) {
      let updated = if let (Some(s_idx), Some(e_idx)) = (existing.find(start_marker), existing.find(end_marker)) {
        let after = &existing[e_idx + end_marker.len()..];
        format!("{}{block}{after}", &existing[..s_idx])
      } else {
        format!("{}\n\n{block}\n", existing.trim_end())
      };
      if fs::write(&agents_path, updated).is_ok() {
        agents_md_updated = true;
      }
    }
  }

  Ok(RefreshContextReport {
    app_dir: app_dir.display().to_string(),
    custom_files_found: custom_files.len(),
    inventory_path: inventory_path.display().to_string(),
    agents_md_updated,
    custom_files,
  })
}
