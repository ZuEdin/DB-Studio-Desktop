use std::fs;
use std::path::{Component, Path, PathBuf};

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

pub(super) fn safe_join(root: &Path, rel: &str) -> Result<PathBuf, String> {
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
