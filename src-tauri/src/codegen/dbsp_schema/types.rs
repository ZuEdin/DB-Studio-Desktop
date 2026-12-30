use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const CURRENT_DBSP_FORMAT_VERSION: &str = "2.0";
pub const CURRENT_GENERATOR_VERSION: &str = "2.6.0";
pub const CURRENT_TEMPLATE_VERSION: &str = "2.6.0";

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspMigrationEntry {
  pub from_version: String,
  pub to_version: String,
  pub migrated_at: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub backup_path: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspProject {
  #[serde(skip_serializing_if = "Option::is_none")]
  pub format_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub generator_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub template_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub checksum_sha256: Option<String>,
  #[serde(default, skip_serializing_if = "Vec::is_empty")]
  pub migration_history: Vec<DbspMigrationEntry>,
  pub id: String,
  pub name: String,
  pub last_modified: Option<f64>,
  pub is_cloud: Option<bool>,
  pub data: DbspProjectData,
}

#[derive(Debug, Clone, Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DbspProjectData {
  #[serde(default)]
  pub tables: Vec<DbspTable>,
  #[serde(default)]
  pub relationships: Vec<DbspRelationship>,
  #[serde(default)]
  pub queries: Vec<DbspQuery>,
  #[serde(default)]
  pub forms: Vec<Value>,
  #[serde(default)]
  pub reports: Vec<Value>,
  #[serde(default)]
  pub layout: Vec<Value>,
  #[serde(default)]
  pub table_groups: Vec<Value>,
  pub backend_config: Option<DbspBackendConfig>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspTable {
  pub id: String,
  pub name: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub caption: Option<String>,
  #[serde(default)]
  pub fields: Vec<DbspField>,
  #[serde(default)]
  pub data: Vec<Value>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspField {
  pub id: String,
  pub name: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub caption: Option<String>,
  #[serde(rename = "type")]
  pub field_type: String,
  pub is_primary_key: Option<bool>,
  pub is_auto_increment: Option<bool>,
  pub allow_null: Option<bool>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub default_value: Option<Value>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub is_unique: Option<bool>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub is_indexed: Option<bool>,
  pub length: Option<u32>,
  pub precision: Option<u32>,
  pub scale: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspRelationship {
  pub id: String,
  pub from_table_id: String,
  pub from_field_id: String,
  pub to_table_id: String,
  pub to_field_id: String,
  #[serde(rename = "type")]
  pub rel_type: Option<String>,
  pub on_delete: Option<String>,
  pub on_update: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspQuery {
  pub id: String,
  pub name: String,
  #[serde(rename = "type")]
  pub query_type: String,
  pub target_table_name: Option<String>,
  pub sql: Option<String>,
  pub raw_sql: Option<String>,
  #[serde(flatten)]
  pub extra: BTreeMap<String, Value>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspBackendConfig {
  pub project_name: Option<String>,
  pub language: Option<String>,
  pub db_type: Option<String>,
  pub port: Option<u16>,
  pub frontend_framework: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspValidationIssue {
  pub severity: String, // "error" | "warning"
  pub path: String,
  pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspValidationReport {
  pub valid: bool,
  pub format_version: String,
  pub checksum_status: String, // "verified" | "missing" | "mismatch"
  pub project_id: String,
  pub project_name: String,
  pub table_count: usize,
  pub relationship_count: usize,
  pub query_count: usize,
  pub form_count: usize,
  pub report_count: usize,
  pub issues: Vec<DbspValidationIssue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspFormatMigrationReport {
  pub upgraded: bool,
  pub from_version: String,
  pub to_version: String,
  pub backup_path: Option<String>,
  pub checksum_sha256: String,
  pub assigned_missing_ids: usize,
}
