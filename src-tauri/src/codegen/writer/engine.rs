use super::manifest::{load_previous_manifest, previous_hash_for, sha256_hex, unix_timestamp_secs};
use super::path_guard::safe_join;
use super::types::{
  FileOwnership, FilePlanItem, GeneratedFileEntry, GenerationHistoryEntry, IncrementalDiffPreview,
  ManifestDocument, ManifestFileRecord, WriteTreeReport,
};
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

/// Computes a non-destructive diff preview before writing files.
pub fn preview_project_tree_diff(
  target_dir: &Path,
  files: &[GeneratedFileEntry],
) -> Result<IncrementalDiffPreview, String> {
  let previous = load_previous_manifest(target_dir);
  let mut items = Vec::with_capacity(files.len());
  let mut create_count = 0usize;
  let mut update_count = 0usize;
  let mut unchanged_count = 0usize;
  let mut preserved_custom_count = 0usize;
  let mut conflict_modified_count = 0usize;
  let mut planned_keys = std::collections::HashSet::new();

  for entry in files {
    let rel_key = entry.path.replace('\\', "/");
    planned_keys.insert(rel_key.clone());
    let full_path = safe_join(target_dir, &rel_key)?;
    let new_hash = sha256_hex(entry.content.as_bytes());

    let action = if !full_path.exists() {
      create_count += 1;
      "create"
    } else if entry.ownership == FileOwnership::CustomScaffold {
      preserved_custom_count += 1;
      "preserve_custom_scaffold"
    } else {
      let current_hash = fs::read(&full_path)
        .map(|b| sha256_hex(&b))
        .unwrap_or_default();
      if current_hash == new_hash {
        unchanged_count += 1;
        "unchanged"
      } else if let Some(prev_hash) = previous_hash_for(&previous, &rel_key) {
        if current_hash != prev_hash {
          conflict_modified_count += 1;
          "conflict_modified_generated"
        } else {
          update_count += 1;
          "update"
        }
      } else {
        // Unknown Ownership = Protected by Default (missing manifest or untracked file)
        conflict_modified_count += 1;
        "conflict_unknown_existing"
      }
    };

    items.push(FilePlanItem {
      path: rel_key,
      ownership: entry.ownership,
      action: action.to_string(),
    });
  }

  let mut stale_files = Vec::new();
  for old_rel in previous.files.keys() {
    let is_custom = previous
      .records
      .get(old_rel)
      .map(|r| r.ownership == FileOwnership::CustomScaffold)
      .unwrap_or(false);
    if !is_custom && !planned_keys.contains(old_rel) {
      stale_files.push(old_rel.clone());
    }
  }

  Ok(IncrementalDiffPreview {
    target_dir: target_dir.to_string_lossy().to_string(),
    create_count,
    update_count,
    unchanged_count,
    preserved_custom_count,
    conflict_modified_count,
    stale_files,
    items,
  })
}

pub fn write_project_tree_incremental(
  target_dir: &Path,
  files: &[GeneratedFileEntry],
  stack_label: &str,
  schema_snapshot: Option<&Value>,
  incremental: bool,
  force_overwrite: bool,
  clean_stale: bool,
) -> Result<WriteTreeReport, String> {
  let started = std::time::Instant::now();
  fs::create_dir_all(target_dir)
    .map_err(|e| format!("Zielordner konnte nicht angelegt werden ({}): {e}", target_dir.display()))?;

  let previous_manifest = load_previous_manifest(target_dir);
  let mut new_hashes: BTreeMap<String, String> = BTreeMap::new();
  let mut new_records: BTreeMap<String, ManifestFileRecord> = BTreeMap::new();
  let mut written_files = 0usize;
  let mut skipped_unchanged = 0usize;
  let mut preserved_custom_files = 0usize;
  let mut conflict_skipped_files = 0usize;

  for entry in files {
    let rel_key = entry.path.replace('\\', "/");
    let full_path = safe_join(target_dir, &rel_key)?;
    let bytes = entry.content.as_bytes();
    let hash = sha256_hex(bytes);

    if full_path.exists() && entry.ownership == FileOwnership::CustomScaffold {
      // Custom scaffold files are NEVER overwritten once created.
      let existing_hash = fs::read(&full_path)
        .map(|b| sha256_hex(&b))
        .unwrap_or_else(|_| hash.clone());
      preserved_custom_files += 1;
      new_hashes.insert(rel_key.clone(), existing_hash.clone());
      new_records.insert(
        rel_key,
        ManifestFileRecord {
          sha256: existing_hash,
          ownership: FileOwnership::CustomScaffold,
        },
      );
      continue;
    }

    let existing_hash_opt = if full_path.exists() {
      fs::read(&full_path).ok().map(|b| sha256_hex(&b))
    } else {
      None
    };

    if existing_hash_opt.as_deref() == Some(hash.as_str()) {
      skipped_unchanged += 1;
    } else if incremental
      && !force_overwrite
      && existing_hash_opt.is_some()
      && match previous_hash_for(&previous_manifest, &rel_key) {
        None => true, // Unknown Ownership = Protected by Default
        Some(prev) => existing_hash_opt.as_deref() != Some(prev),
      }
    {
      // Generated file was manually edited OR is untracked (missing manifest) -> protect user's work!
      conflict_skipped_files += 1;
      // Never promote manual edits to a generated baseline on subsequent runs.
      if let Some(prev) = previous_hash_for(&previous_manifest, &rel_key) {
        new_hashes.insert(rel_key.clone(), prev.to_owned());
        new_records.insert(
          rel_key,
          ManifestFileRecord {
            sha256: prev.to_owned(),
            ownership: entry.ownership,
          },
        );
      }
      continue;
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

    new_hashes.insert(rel_key.clone(), hash.clone());
    new_records.insert(
      rel_key,
      ManifestFileRecord {
        sha256: hash,
        ownership: entry.ownership,
      },
    );
  }

  if clean_stale {
    for old_rel in previous_manifest.files.keys() {
      let is_custom = previous_manifest
        .records
        .get(old_rel)
        .map(|r| r.ownership == FileOwnership::CustomScaffold)
        .unwrap_or(false);
      if !is_custom && !new_hashes.contains_key(old_rel) {
        if let Ok(old_full) = safe_join(target_dir, old_rel) {
          let _ = fs::remove_file(old_full);
        }
      }
    }
  }

  // Write .dbstudio/{manifest.json, generation-history.json, schema-snapshot.json}
  let meta_dir = target_dir.join(".dbstudio");
  fs::create_dir_all(&meta_dir)
    .map_err(|e| format!(".dbstudio-Ordner konnte nicht angelegt werden: {e}"))?;

  let manifest = ManifestDocument {
    generator: "dbstudio-rust-codegen-v2".to_string(),
    stack: Some(stack_label.to_string()),
    files: new_hashes,
    records: new_records,
  };
  let manifest_path = meta_dir.join("manifest.json");
  let manifest_json = serde_json::to_string_pretty(&manifest)
    .map_err(|e| format!("Manifest-Serialisierung fehlgeschlagen: {e}"))?;
  fs::write(&manifest_path, &manifest_json)
    .map_err(|e| format!("Manifest konnte nicht geschrieben werden: {e}"))?;

  // Keep generation history
  let history_path = meta_dir.join("generation-history.json");
  let mut history: Vec<GenerationHistoryEntry> = fs::read_to_string(&history_path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default();
  history.push(GenerationHistoryEntry {
    timestamp_unix: unix_timestamp_secs(),
    stack: stack_label.to_string(),
    incremental,
    written_files,
    skipped_unchanged,
    preserved_custom_files,
    conflict_skipped_files,
  });
  if let Ok(hist_json) = serde_json::to_string_pretty(&history) {
    let _ = fs::write(&history_path, hist_json);
  }

  if let Some(snapshot) = schema_snapshot {
    let snap_path = meta_dir.join("schema-snapshot.json");
    if let Ok(snap_json) = serde_json::to_string_pretty(snapshot) {
      let _ = fs::write(&snap_path, snap_json);
    }
  }

  Ok(WriteTreeReport {
    success: true,
    target_dir: target_dir.to_string_lossy().to_string(),
    total_files: files.len(),
    written_files,
    skipped_unchanged,
    preserved_custom_files,
    conflict_skipped_files,
    duration_ms: started.elapsed().as_millis(),
    manifest_path: manifest_path.to_string_lossy().to_string(),
  })
}

pub fn write_project_tree_core(
  target_dir: &Path,
  files: &[GeneratedFileEntry],
  clean_stale: bool,
) -> Result<WriteTreeReport, String> {
  write_project_tree_incremental(target_dir, files, "generic", None, false, true, clean_stale)
}
