use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum FileOwnership {
  /// Owned by DB Studio codegen; updated on regeneration unless manually modified in incremental mode.
  #[default]
  Generated,
  /// Created once as a scaffold in Custom/ and NEVER overwritten on subsequent regenerations.
  CustomScaffold,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedFileEntry {
  pub path: String,
  pub content: String,
  #[serde(default)]
  pub ownership: FileOwnership,
}

impl GeneratedFileEntry {
  pub fn generated(path: impl Into<String>, content: impl Into<String>) -> Self {
    Self {
      path: path.into(),
      content: content.into(),
      ownership: FileOwnership::Generated,
    }
  }

  pub fn custom_scaffold(path: impl Into<String>, content: impl Into<String>) -> Self {
    Self {
      path: path.into(),
      content: content.into(),
      ownership: FileOwnership::CustomScaffold,
    }
  }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePlanItem {
  pub path: String,
  pub ownership: FileOwnership,
  /// "create" | "update" | "unchanged" | "preserve_custom_scaffold" | "conflict_modified_generated"
  pub action: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IncrementalDiffPreview {
  pub target_dir: String,
  pub create_count: usize,
  pub update_count: usize,
  pub unchanged_count: usize,
  pub preserved_custom_count: usize,
  pub conflict_modified_count: usize,
  pub stale_files: Vec<String>,
  pub items: Vec<FilePlanItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteTreeReport {
  pub success: bool,
  pub target_dir: String,
  pub total_files: usize,
  pub written_files: usize,
  pub skipped_unchanged: usize,
  pub preserved_custom_files: usize,
  pub conflict_skipped_files: usize,
  pub duration_ms: u128,
  pub manifest_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestFileRecord {
  sha256: String,
  #[serde(default)]
  ownership: FileOwnership,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ManifestDocument {
  generator: String,
  #[serde(default)]
  stack: Option<String>,
  #[serde(default)]
  files: BTreeMap<String, String>,
  #[serde(default)]
  records: BTreeMap<String, ManifestFileRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GenerationHistoryEntry {
  timestamp_unix: u64,
  stack: String,
  incremental: bool,
  written_files: usize,
  skipped_unchanged: usize,
  preserved_custom_files: usize,
  conflict_skipped_files: usize,
}

fn unix_timestamp_secs() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0)
}

pub(super) fn sha256_hex(bytes: &[u8]) -> String {
  let mut hasher = Sha256::new();
  hasher.update(bytes);
  let digest = hasher.finalize();
  let mut out = String::with_capacity(64);
  for b in digest {
    out.push_str(&format!("{b:02x}"));
  }
  out
}

fn is_symlink_or_reparse_point(meta: &fs::Metadata) -> bool {
  if meta.file_type().is_symlink() {
    return true;
  }
  #[cfg(windows)]
  {
    use std::os::windows::fs::MetadataExt;
    // FILE_ATTRIBUTE_REPARSE_POINT (0x0400) catches NTFS Junctions as well as Symlinks
    if (meta.file_attributes() & 0x0400) != 0 {
      return true;
    }
  }
  false
}

fn ensure_no_symlink_in_path(root: &Path, clean_rel: &Path) -> Result<(), String> {
  if let Ok(root_meta) = fs::symlink_metadata(root) {
    if is_symlink_or_reparse_point(&root_meta) {
      return Err(format!(
        "Symlink/Junction-Schutz: Ziel-Root darf kein Symlink/Junction sein ({}).",
        root.display()
      ));
    }
  }
  let mut cursor = root.to_path_buf();
  for comp in clean_rel.components() {
    cursor.push(comp);
    if let Ok(meta) = fs::symlink_metadata(&cursor) {
      if is_symlink_or_reparse_point(&meta) {
        return Err(format!(
          "Symlink/Junction-Schutz: Pfad enthält einen unzulässigen Symlink/Reparse-Point ({}).",
          cursor.display()
        ));
      }
    }
  }
  Ok(())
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
  ensure_no_symlink_in_path(root, &clean)?;
  Ok(root.join(clean))
}

fn load_previous_manifest(target_dir: &Path) -> ManifestDocument {
  let new_path = target_dir.join(".dbstudio").join("manifest.json");
  if let Ok(raw) = fs::read_to_string(&new_path) {
    if let Ok(doc) = serde_json::from_str::<ManifestDocument>(&raw) {
      return doc;
    }
  }
  let legacy_path = target_dir.join(".dbstudio-manifest.json");
  fs::read_to_string(&legacy_path)
    .ok()
    .and_then(|s| serde_json::from_str::<ManifestDocument>(&s).ok())
    .unwrap_or_default()
}

fn previous_hash_for<'a>(manifest: &'a ManifestDocument, rel_key: &str) -> Option<&'a str> {
  manifest
    .records
    .get(rel_key)
    .map(|r| r.sha256.as_str())
    .or_else(|| manifest.files.get(rel_key).map(String::as_str))
}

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
        new_records.insert(rel_key, ManifestFileRecord {
          sha256: prev.to_owned(),
          ownership: entry.ownership,
        });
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

#[cfg(test)]
mod tests {
  use super::*;
  use tempfile::tempdir;

  #[test]
  fn incremental_regeneration_preserves_custom_scaffolds_and_edited_generated_files() {
    let dir = tempdir().unwrap();
    let v1_files = vec![
      GeneratedFileEntry::generated("Generated/Models/Customer.g.cs", "public partial class Customer { public int Id { get; set; } }"),
      GeneratedFileEntry::custom_scaffold("Custom/Services/CustomerService.cs", "// initial scaffold"),
    ];

    let first = write_project_tree_incremental(dir.path(), &v1_files, "dotnet-react", None, true, false, false).unwrap();
    assert_eq!(first.written_files, 2);
    assert!(dir.path().join(".dbstudio/manifest.json").exists());
    assert!(dir.path().join(".dbstudio/generation-history.json").exists());

    // Simulate developer customizing both Custom/ and manually editing a Generated/ file
    fs::write(dir.path().join("Custom/Services/CustomerService.cs"), "// 6 months of custom business logic").unwrap();
    fs::write(dir.path().join("Generated/Models/Customer.g.cs"), "// manual hotfix in generated file").unwrap();

    let v2_files = vec![
      GeneratedFileEntry::generated("Generated/Models/Customer.g.cs", "public partial class Customer { public int Id { get; set; } public string Email { get; set; } }"),
      GeneratedFileEntry::custom_scaffold("Custom/Services/CustomerService.cs", "// initial scaffold"),
      GeneratedFileEntry::generated("Generated/Models/Order.g.cs", "public partial class Order { public int Id { get; set; } }"),
    ];

    // Preview must flag the conflict and preserve the Custom/ scaffold
    let preview = preview_project_tree_diff(dir.path(), &v2_files).unwrap();
    assert_eq!(preview.create_count, 1);
    assert_eq!(preview.preserved_custom_count, 1);
    assert_eq!(preview.conflict_modified_count, 1);

    // Incremental write without --force must NOT overwrite either file, but MUST create Order.g.cs
    let second = write_project_tree_incremental(dir.path(), &v2_files, "dotnet-react", None, true, false, false).unwrap();
    assert_eq!(second.written_files, 1);
    assert_eq!(second.preserved_custom_files, 1);
    assert_eq!(second.conflict_skipped_files, 1);
    assert_eq!(
      fs::read_to_string(dir.path().join("Custom/Services/CustomerService.cs")).unwrap(),
      "// 6 months of custom business logic"
    );
    assert_eq!(
      fs::read_to_string(dir.path().join("Generated/Models/Customer.g.cs")).unwrap(),
      "// manual hotfix in generated file"
    );
    assert!(dir.path().join("Generated/Models/Order.g.cs").exists());
  }

  #[test]
  fn missing_manifest_treats_existing_files_as_protected_conflict() {
    let dir = tempdir().unwrap();
    // Pre-existing file with NO .dbstudio/manifest.json
    fs::create_dir_all(dir.path().join("backend")).unwrap();
    fs::write(dir.path().join("backend/Program.cs"), "// existing hand-written app").unwrap();

    let planned = vec![
      GeneratedFileEntry::generated("backend/Program.cs", "// newly generated"),
      GeneratedFileEntry::generated("backend/NewFile.cs", "// brand new"),
    ];

    let preview = preview_project_tree_diff(dir.path(), &planned).unwrap();
    assert_eq!(preview.conflict_modified_count, 1);
    assert_eq!(preview.create_count, 1);
    assert!(preview.items.iter().any(|i| i.path == "backend/Program.cs" && i.action == "conflict_unknown_existing"));

    let report = write_project_tree_incremental(dir.path(), &planned, "dotnet-react", None, true, false, false).unwrap();
    assert_eq!(report.conflict_skipped_files, 1);
    assert_eq!(report.written_files, 1);
    assert_eq!(
      fs::read_to_string(dir.path().join("backend/Program.cs")).unwrap(),
      "// existing hand-written app"
    );
  }

  #[test]
  fn safe_join_rejects_symlink_or_junction_escape() {
    let target = tempdir().unwrap();
    let outside = tempdir().unwrap();
    let link_path = target.path().join("linked_dir");

    #[cfg(windows)]
    let created = std::process::Command::new("cmd")
      .args(["/C", "mklink", "/J", link_path.to_str().unwrap(), outside.path().to_str().unwrap()])
      .status()
      .map(|s| s.success())
      .unwrap_or(false);

    #[cfg(unix)]
    let created = std::os::unix::fs::symlink(outside.path(), &link_path).is_ok();

    if created {
      let err = safe_join(target.path(), "linked_dir/escape.txt").unwrap_err();
      assert!(err.contains("Symlink/Junction-Schutz"), "Unexpected error: {err}");
    }
  }
}
