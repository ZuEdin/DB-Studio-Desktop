use serde::{Deserialize, Serialize};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamingTransferResult {
  pub success: bool,
  pub rows_processed: usize,
  pub target_path: String,
  pub message: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlDumpTableInput {
  pub name: String,
  pub columns: Vec<String>,
  pub rows: Vec<Vec<serde_json::Value>>,
}

pub(super) fn sanitize_ident(name: &str) -> String {
  name
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
    .collect()
}
