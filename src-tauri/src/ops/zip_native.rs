use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs;
use std::io::{BufWriter, Write};
use std::path::{Component, Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipEntryInput {
  pub path: String,
  pub content: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipBundleResult {
  pub success: bool,
  pub file_count: usize,
  pub output_path: String,
  pub message: String,
  #[serde(skip_serializing_if = "Vec::is_empty")]
  pub protected_files: Vec<String>,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct GenerationManifest {
  version: u32,
  files: BTreeMap<String, String>,
}

fn sha256_hex(bytes: &[u8]) -> String {
  let digest = Sha256::digest(bytes);
  digest.iter().map(|b| format!("{b:02x}")).collect()
}

fn rel_key(rel: &Path) -> String {
  rel.to_string_lossy().replace('\\', "/")
}

fn is_symlink_or_reparse_point(meta: &fs::Metadata) -> bool {
  if meta.file_type().is_symlink() {
    return true;
  }
  #[cfg(windows)]
  {
    use std::os::windows::fs::MetadataExt;
    if (meta.file_attributes() & 0x0400) != 0 {
      return true;
    }
  }
  false
}

fn ensure_no_symlink_escape(root: &Path, rel: &Path) -> Result<(), String> {
  if let Ok(meta) = fs::symlink_metadata(root) {
    if is_symlink_or_reparse_point(&meta) {
      return Err(format!(
        "Symlink/Junction-Schutz: Zielordner darf kein Symlink/Junction sein ({}).",
        root.display()
      ));
    }
  }
  let mut cursor = root.to_path_buf();
  for comp in rel.components() {
    cursor.push(comp);
    if let Ok(meta) = fs::symlink_metadata(&cursor) {
      if is_symlink_or_reparse_point(&meta) {
        return Err(format!(
          "Symlink/Junction-Schutz: Zielpfad enthält einen unzulässigen Symlink/Reparse-Point ({}).",
          cursor.display()
        ));
      }
    }
  }
  Ok(())
}

fn normalize_rel_path(raw: &str) -> Result<PathBuf, String> {
  let clean = raw.replace('\\', "/");
  let mut out = PathBuf::new();
  for comp in Path::new(&clean).components() {
    match comp {
      Component::Normal(p) if !p.to_string_lossy().contains(':') => out.push(p),
      Component::CurDir => {}
      _ => return Err(format!("Ungültiger relativer Pfad: {raw}")),
    }
  }
  if out.as_os_str().is_empty() {
    return Err("Leerer Dateipfad im Bundle.".to_string());
  }
  Ok(out)
}

#[tauri::command]
pub fn write_zip_bundle(
  output_path: String,
  entries: Vec<ZipEntryInput>,
) -> Result<ZipBundleResult, String> {
  let out = PathBuf::from(&output_path);
  if let Some(parent) = out.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
    }
  }
  let file = tempfile::NamedTempFile::new_in(out.parent().ok_or("Zielordner fehlt.")?)
    .map_err(|e| format!("ZIP-Datei konnte nicht erstellt werden: {e}"))?;
  let writer = BufWriter::with_capacity(64 * 1024, file);
  let mut zip = ZipWriter::new(writer);
  let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

  for entry in &entries {
    let rel = normalize_rel_path(&entry.path)?;
    let rel_str = rel.to_string_lossy().replace('\\', "/");
    zip
      .start_file(rel_str, options)
      .map_err(|e| format!("ZIP-Eintrag fehlgeschlagen: {e}"))?;
    zip
      .write_all(entry.content.as_bytes())
      .map_err(|e| format!("ZIP-Schreibfehler: {e}"))?;
  }

  let buf = zip.finish().map_err(|e| format!("ZIP-Abschluss fehlgeschlagen: {e}"))?;
  buf.into_inner().map_err(|e| format!("ZIP-Schreibfehler: {e}"))?
    .persist(&out).map_err(|e| format!("ZIP-Umbenennen fehlgeschlagen: {e}"))?;

  Ok(ZipBundleResult {
    success: true,
    file_count: entries.len(),
    output_path,
    message: format!("{} Dateien nativ in ZIP-Archiv geschrieben.", entries.len()),
    protected_files: Vec::new(),
  })
}

#[tauri::command]
pub fn write_generated_project_tree(
  target_dir: String,
  entries: Vec<ZipEntryInput>,
  allow_overwrite: Option<bool>,
  protect_custom_files: Option<bool>,
) -> Result<ZipBundleResult, String> {
  let root = PathBuf::from(&target_dir);
  let overwrite = allow_overwrite.unwrap_or(false);
  let smart_protect = protect_custom_files.unwrap_or(false);
  let manifest_path = root.join(".dbstudio-manifest.json");
  crate::ipc_guard::check_local_path(&manifest_path)?;
  let existing_manifest: GenerationManifest = fs::read_to_string(&manifest_path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or(GenerationManifest {
      version: 1,
      files: BTreeMap::new(),
    });

  let mut normalized: Vec<(PathBuf, &ZipEntryInput)> = Vec::with_capacity(entries.len());
  let mut conflicts: Vec<PathBuf> = Vec::new();
  for entry in &entries {
    let rel = normalize_rel_path(&entry.path)?;
    ensure_no_symlink_escape(&root, &rel)?;
    crate::ipc_guard::check_local_path(&root.join(&rel))?;
    let dest = root.join(&rel);
    if dest.exists() {
      conflicts.push(rel.clone());
    }
    normalized.push((rel, entry));
  }

  if !conflicts.is_empty() && !overwrite && !smart_protect {
    let preview: Vec<String> = conflicts
      .iter()
      .take(3)
      .map(|p| p.to_string_lossy().to_string())
      .collect();
    return Err(format!(
      "Überschreibungsgefahr: {} vorhandene Datei(en) im Zielordner würden überschrieben ({}). Bitte einen leeren Ordner wählen oder Überschreiben ausdrücklich bestätigen.",
      conflicts.len(),
      preview.join(", ")
    ));
  }

  if !root.exists() {
    fs::create_dir_all(&root).map_err(|e| format!("{e}"))?;
  }

  let mut backup_dir: Option<PathBuf> = None;
  if !conflicts.is_empty() && overwrite && !smart_protect {
    let ts = std::time::SystemTime::now()
      .duration_since(std::time::UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0);
    let bdir = root.join(format!(".dbstudio-backup-{ts}"));
    for rel in &conflicts {
      let src = root.join(rel);
      let dst = bdir.join(rel);
      crate::ipc_guard::check_local_path(&dst)?;
      if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Backup-Ordner konnte nicht angelegt werden: {e}"))?;
      }
      fs::copy(&src, &dst).map_err(|e| format!("Backup vor Überschreiben fehlgeschlagen ({}): {e}", rel.display()))?;
    }
    backup_dir = Some(bdir);
  }

  let mut next_manifest = GenerationManifest {
    version: 1,
    files: existing_manifest.files.clone(),
  };
  let mut protected_files: Vec<String> = Vec::new();
  let mut written_count: usize = 0;

  for (rel, entry) in normalized {
    let dest = root.join(&rel);
    let key = rel_key(&rel);
    let new_bytes = entry.content.as_bytes();

    if smart_protect && dest.exists() {
      let current_bytes = fs::read(&dest).map_err(|e| format!("{e}"))?;
      let current_hash = sha256_hex(&current_bytes);
      let tracked_hash = existing_manifest.files.get(&key).map(String::as_str);
      if tracked_hash != Some(current_hash.as_str()) {
        // File was manually edited by the developer: preserve it and emit reference under .dbstudio-generated/
        let ref_dest = root.join(".dbstudio-generated").join(&rel);
        crate::ipc_guard::check_local_path(&ref_dest)?;
        if let Some(parent) = ref_dest.parent() {
          fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
        }
        fs::write(&ref_dest, new_bytes).map_err(|e| format!("{e}"))?;
        protected_files.push(key);
        continue;
      }
    }

    if let Some(parent) = dest.parent() {
      if !parent.exists() {
        fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
      }
    }
    let mut tmp = tempfile::NamedTempFile::new_in(dest.parent().ok_or("Zielordner fehlt.")?)
      .map_err(|e| e.to_string())?;
    tmp.write_all(new_bytes).map_err(|e| e.to_string())?;
    tmp.persist(&dest).map_err(|e| e.to_string())?;
    next_manifest.files.insert(key, sha256_hex(new_bytes));
    written_count += 1;
  }

  let manifest_json = serde_json::to_string_pretty(&next_manifest).map_err(|e| format!("{e}"))?;
  fs::write(&manifest_path, manifest_json.as_bytes()).map_err(|e| format!("{e}"))?;

  let msg = if !protected_files.is_empty() {
    format!(
      "{} Datei(en) aktualisiert, {} manuell geänderte Datei(en) geschützt (neue Vorlage unter .dbstudio-generated/).",
      written_count,
      protected_files.len()
    )
  } else if let Some(bdir) = backup_dir {
    format!(
      "{} generierte Dateien geschrieben (Sicherung überschriebener Dateien unter {}).",
      written_count,
      bdir.file_name().unwrap_or_default().to_string_lossy()
    )
  } else {
    format!("{} generierte Dateien direkt auf Platte geschrieben.", written_count)
  };

  Ok(ZipBundleResult {
    success: true,
    file_count: written_count,
    output_path: target_dir,
    message: msg,
    protected_files,
  })
}


#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn normalize_rel_path_blocks_traversal() {
    assert!(normalize_rel_path("../secret.txt").is_err());
    assert!(normalize_rel_path("a/../../b.txt").is_err());
    assert!(normalize_rel_path("").is_err());
    let ok = normalize_rel_path("src/main.rs").expect("valid path");
    assert_eq!(ok, PathBuf::from("src").join("main.rs"));
  }

  #[test]
  fn write_generated_project_tree_blocks_overwrite_by_default_and_backs_up_on_confirmed_overwrite() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().to_string_lossy().to_string();
    let initial = vec![ZipEntryInput {
      path: "models/members.py".to_string(),
      content: "class Members: pass\n".to_string(),
    }];
    let first = write_generated_project_tree(dir.clone(), initial, None, None).unwrap();
    assert_eq!(first.file_count, 1);

    // User adds custom code into the generated file
    let member_path = tmp.path().join("models").join("members.py");
    let custom_code = "class Members:\n    # Custom business logic\n    pass\n";
    fs::write(&member_path, custom_code).unwrap();

    let regenerated = vec![ZipEntryInput {
      path: "models/members.py".to_string(),
      content: "class Members:\n    email: str\n".to_string(),
    }];

    // Default (allow_overwrite = None) must refuse and preserve custom code
    let err = write_generated_project_tree(dir.clone(), regenerated.clone(), None, None).unwrap_err();
    assert!(err.contains("Überschreibungsgefahr"));
    assert!(err.contains("members.py"));
    assert_eq!(fs::read_to_string(&member_path).unwrap(), custom_code);

    // Confirmed overwrite writes new file AND creates a recoverable backup of custom code
    let ok = write_generated_project_tree(dir.clone(), regenerated, Some(true), None).unwrap();
    assert!(ok.message.contains(".dbstudio-backup-"));
    assert_eq!(fs::read_to_string(&member_path).unwrap(), "class Members:\n    email: str\n");

    let backup_entry = fs::read_dir(tmp.path())
      .unwrap()
      .map(|e| e.unwrap().path())
      .find(|p| p.file_name().unwrap_or_default().to_string_lossy().starts_with(".dbstudio-backup-"))
      .expect("backup directory should exist");
    let backed_up = fs::read_to_string(backup_entry.join("models").join("members.py")).unwrap();
    assert_eq!(backed_up, custom_code);
  }

  #[test]
  fn write_generated_project_tree_protects_custom_modified_files_and_updates_unmodified_files() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().to_string_lossy().to_string();

    let initial = vec![
      ZipEntryInput {
        path: "models/members.py".to_string(),
        content: "class Members: v1\n".to_string(),
      },
      ZipEntryInput {
        path: "routers/members.py".to_string(),
        content: "# generated router v1\n".to_string(),
      },
    ];
    write_generated_project_tree(dir.clone(), initial, None, None).unwrap();
    assert!(tmp.path().join(".dbstudio-manifest.json").exists());

    // Developer edits routers/members.py but leaves models/members.py untouched
    let custom_router = "# custom auth + business rules\n";
    fs::write(tmp.path().join("routers").join("members.py"), custom_router).unwrap();

    let next_gen = vec![
      ZipEntryInput {
        path: "models/members.py".to_string(),
        content: "class Members: v2 (with email)\n".to_string(),
      },
      ZipEntryInput {
        path: "routers/members.py".to_string(),
        content: "# generated router v2\n".to_string(),
      },
    ];

    let res = write_generated_project_tree(dir, next_gen, None, Some(true)).unwrap();
    assert_eq!(res.file_count, 1);
    assert_eq!(res.protected_files, vec!["routers/members.py".to_string()]);
    // Unmodified model was updated automatically
    assert_eq!(
      fs::read_to_string(tmp.path().join("models").join("members.py")).unwrap(),
      "class Members: v2 (with email)\n"
    );
    // Custom router was preserved untouched
    assert_eq!(
      fs::read_to_string(tmp.path().join("routers").join("members.py")).unwrap(),
      custom_router
    );
    // New reference template was staged in .dbstudio-generated/
    assert_eq!(
      fs::read_to_string(tmp.path().join(".dbstudio-generated").join("routers").join("members.py")).unwrap(),
      "# generated router v2\n"
    );
  }

  #[test]
  fn write_zip_bundle_creates_archive() {
    let tmp = std::env::temp_dir().join("dbsp_test_zip_bundle.zip");
    let _ = fs::remove_file(&tmp);
    let res = write_zip_bundle(
      tmp.to_string_lossy().to_string(),
      vec![ZipEntryInput {
        path: "hello/world.txt".to_string(),
        content: "Hallo Rust ZIP".to_string(),
      }],
    )
    .expect("zip write failed");
    assert!(res.success);
    assert_eq!(res.file_count, 1);
    assert!(tmp.is_file());
    let _ = fs::remove_file(&tmp);
  }
}
