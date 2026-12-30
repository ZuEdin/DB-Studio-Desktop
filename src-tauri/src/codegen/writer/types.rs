use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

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
pub(super) struct ManifestFileRecord {
  pub sha256: String,
  #[serde(default)]
  pub ownership: FileOwnership,
}

#[derive(Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub(super) struct ManifestDocument {
  pub generator: String,
  #[serde(default)]
  pub stack: Option<String>,
  #[serde(default)]
  pub files: BTreeMap<String, String>,
  #[serde(default)]
  pub records: BTreeMap<String, ManifestFileRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct GenerationHistoryEntry {
  pub timestamp_unix: u64,
  pub stack: String,
  pub incremental: bool,
  pub written_files: usize,
  pub skipped_unchanged: usize,
  pub preserved_custom_files: usize,
  pub conflict_skipped_files: usize,
}
