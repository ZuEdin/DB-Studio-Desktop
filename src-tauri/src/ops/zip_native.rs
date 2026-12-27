use serde::{Deserialize, Serialize};
use std::fs::{self, File};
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
}

fn normalize_rel_path(raw: &str) -> Result<PathBuf, String> {
  let clean = raw.replace('\\', "/");
  let mut out = PathBuf::new();
  for comp in Path::new(&clean).components() {
    match comp {
      Component::Normal(p) => out.push(p),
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
  let tmp = out.with_extension("zip.tmp");
  let file = File::create(&tmp)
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
  drop(buf);
  fs::rename(&tmp, &out).map_err(|e| format!("ZIP-Umbenennen fehlgeschlagen: {e}"))?;

  Ok(ZipBundleResult {
    success: true,
    file_count: entries.len(),
    output_path,
    message: format!("{} Dateien nativ in ZIP-Archiv geschrieben.", entries.len()),
  })
}

#[tauri::command]
pub fn write_generated_project_tree(
  target_dir: String,
  entries: Vec<ZipEntryInput>,
  allow_overwrite: Option<bool>,
) -> Result<ZipBundleResult, String> {
  let root = PathBuf::from(&target_dir);
  let overwrite = allow_overwrite.unwrap_or(false);

  let mut normalized: Vec<(PathBuf, &ZipEntryInput)> = Vec::with_capacity(entries.len());
  let mut conflicts: Vec<PathBuf> = Vec::new();
  for entry in &entries {
    let rel = normalize_rel_path(&entry.path)?;
    let dest = root.join(&rel);
    if dest.exists() {
      conflicts.push(rel.clone());
    }
    normalized.push((rel, entry));
  }

  if !conflicts.is_empty() && !overwrite {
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
  if !conflicts.is_empty() && overwrite {
    let ts = std::time::SystemTime::now()
      .duration_since(std::time::UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0);
    let bdir = root.join(format!(".dbstudio-backup-{ts}"));
    for rel in &conflicts {
      let src = root.join(rel);
      let dst = bdir.join(rel);
      if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Backup-Ordner konnte nicht angelegt werden: {e}"))?;
      }
      fs::copy(&src, &dst).map_err(|e| format!("Backup vor Überschreiben fehlgeschlagen ({}): {e}", rel.display()))?;
    }
    backup_dir = Some(bdir);
  }

  for (rel, entry) in normalized {
    let dest = root.join(rel);
    if let Some(parent) = dest.parent() {
      if !parent.exists() {
        fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
      }
    }
    let tmp = dest.with_extension("gen.tmp");
    fs::write(&tmp, entry.content.as_bytes()).map_err(|e| format!("{e}"))?;
    fs::rename(&tmp, &dest).map_err(|e| format!("{e}"))?;
  }

  let msg = if let Some(bdir) = backup_dir {
    format!(
      "{} generierte Dateien geschrieben (Sicherung überschriebener Dateien unter {}).",
      entries.len(),
      bdir.file_name().unwrap_or_default().to_string_lossy()
    )
  } else {
    format!("{} generierte Dateien direkt auf Platte geschrieben.", entries.len())
  };

  Ok(ZipBundleResult {
    success: true,
    file_count: entries.len(),
    output_path: target_dir,
    message: msg,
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
    let first = write_generated_project_tree(dir.clone(), initial, None).unwrap();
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
    let err = write_generated_project_tree(dir.clone(), regenerated.clone(), None).unwrap_err();
    assert!(err.contains("Überschreibungsgefahr"));
    assert!(err.contains("members.py"));
    assert_eq!(fs::read_to_string(&member_path).unwrap(), custom_code);

    // Confirmed overwrite writes new file AND creates a recoverable backup of custom code
    let ok = write_generated_project_tree(dir.clone(), regenerated, Some(true)).unwrap();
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
