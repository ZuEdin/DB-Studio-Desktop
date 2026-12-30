use super::types::ManifestDocument;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub(super) fn unix_timestamp_secs() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0)
}

pub(in crate::codegen) fn sha256_hex(bytes: &[u8]) -> String {
  let mut hasher = Sha256::new();
  hasher.update(bytes);
  let digest = hasher.finalize();
  let mut out = String::with_capacity(64);
  for b in digest {
    out.push_str(&format!("{b:02x}"));
  }
  out
}

pub(super) fn load_previous_manifest(target_dir: &Path) -> ManifestDocument {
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

pub(super) fn previous_hash_for<'a>(manifest: &'a ManifestDocument, rel_key: &str) -> Option<&'a str> {
  manifest
    .records
    .get(rel_key)
    .map(|r| r.sha256.as_str())
    .or_else(|| manifest.files.get(rel_key).map(String::as_str))
}
