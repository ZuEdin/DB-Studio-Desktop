use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::{Component, Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZipEntryInput {
  pub path: String,
  pub content: String,
}

#[derive(Serialize)]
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
) -> Result<ZipBundleResult, String> {
  let root = PathBuf::from(&target_dir);
  if !root.exists() {
    fs::create_dir_all(&root).map_err(|e| format!("{e}"))?;
  }

  for entry in &entries {
    let rel = normalize_rel_path(&entry.path)?;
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

  Ok(ZipBundleResult {
    success: true,
    file_count: entries.len(),
    output_path: target_dir,
    message: format!("{} generierte Dateien direkt auf Platte geschrieben.", entries.len()),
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
