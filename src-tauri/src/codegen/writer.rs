use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedFileEntry {
  pub path: String,
  pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteTreeReport {
  pub success: bool,
  pub target_dir: String,
  pub total_files: usize,
  pub written_files: usize,
  pub skipped_unchanged: usize,
  pub duration_ms: u128,
  pub manifest_path: String,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ManifestDocument {
  generator: String,
  files: BTreeMap<String, String>,
}

fn sha256_hex(bytes: &[u8]) -> String {
  let mut hasher = Sha256::new();
  hasher.update(bytes);
  let digest = hasher.finalize();
  let mut out = String::with_capacity(64);
  for b in digest {
    out.push_str(&format!("{b:02x}"));
  }
  out
}

fn safe_join(root: &Path, rel: &str) -> Result<PathBuf, String> {
  let normalized = rel.replace('\\', "/");
  let rel_path = Path::new(&normalized);
  if rel_path.is_absolute() {
    return Err(format!("Absoluter Dateipfad nicht erlaubt: {rel}"));
  }
  let mut clean = PathBuf::new();
  for comp in rel_path.components() {
    match comp {
      Component::Normal(p) => clean.push(p),
      Component::CurDir => {}
      Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
        return Err(format!("Unsicherer Dateipfad (Path-Traversal): {rel}"));
      }
    }
  }
  if clean.as_os_str().is_empty() {
    return Err("Leerer Dateipfad in generierten Dateien.".to_string());
  }
  Ok(root.join(clean))
}

pub fn write_project_tree_core(
  target_dir: &Path,
  files: &[GeneratedFileEntry],
  clean_stale: bool,
) -> Result<WriteTreeReport, String> {
  let started = std::time::Instant::now();
  fs::create_dir_all(target_dir)
    .map_err(|e| format!("Zielordner konnte nicht angelegt werden ({}): {e}", target_dir.display()))?;

  let manifest_path = target_dir.join(".dbstudio-manifest.json");
  let previous_manifest: ManifestDocument = fs::read_to_string(&manifest_path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();

  let mut new_hashes: BTreeMap<String, String> = BTreeMap::new();
  let mut written_files = 0usize;
  let mut skipped_unchanged = 0usize;

  for entry in files {
    let rel_key = entry.path.replace('\\', "/");
    let full_path = safe_join(target_dir, &rel_key)?;
    let bytes = entry.content.as_bytes();
    let hash = sha256_hex(bytes);

    let unchanged = full_path.exists()
      && fs::read(&full_path)
        .map(|existing| sha256_hex(&existing) == hash)
        .unwrap_or(false);

    if unchanged {
      skipped_unchanged += 1;
    } else {
      if let Some(parent) = full_path.parent() {
        fs::create_dir_all(parent)
          .map_err(|e| format!("Unterordner fehlgeschlagen ({}): {e}", parent.display()))?;
      }
      let tmp = full_path.with_extension("dbstudio.tmp");
      fs::write(&tmp, bytes)
        .map_err(|e| format!("Schreiben fehlgeschlagen ({}): {e}", full_path.display()))?;
      fs::rename(&tmp, &full_path)
        .map_err(|e| format!("Finalisieren fehlgeschlagen ({}): {e}", full_path.display()))?;
      written_files += 1;
    }

    new_hashes.insert(rel_key, hash);
  }

  if clean_stale {
    for old_rel in previous_manifest.files.keys() {
      if !new_hashes.contains_key(old_rel) {
        if let Ok(old_full) = safe_join(target_dir, old_rel) {
          let _ = fs::remove_file(old_full);
        }
      }
    }
  }

  let manifest = ManifestDocument {
    generator: "dbstudio-rust-codegen-v1".to_string(),
    files: new_hashes,
  };
  let manifest_json = serde_json::to_string_pretty(&manifest)
    .map_err(|e| format!("Manifest-Serialisierung fehlgeschlagen: {e}"))?;
  fs::write(&manifest_path, manifest_json)
    .map_err(|e| format!("Manifest konnte nicht geschrieben werden: {e}"))?;

  Ok(WriteTreeReport {
    success: true,
    target_dir: target_dir.to_string_lossy().to_string(),
    total_files: files.len(),
    written_files,
    skipped_unchanged,
    duration_ms: started.elapsed().as_millis(),
    manifest_path: manifest_path.to_string_lossy().to_string(),
  })
}
