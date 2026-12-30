use rusqlite::types::ValueRef;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteColumnMeta {
  pub name: String,
  pub col_type: String,
  pub not_null: bool,
  pub is_primary_key: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteTableMeta {
  pub name: String,
  pub row_count: i64,
  pub columns: Vec<SqliteColumnMeta>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteQueryResult {
  pub columns: Vec<String>,
  pub rows: Vec<Value>,
  pub rows_affected: usize,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncFieldDef {
  pub name: String,
  #[serde(rename = "type")]
  pub field_type: String,
  pub is_primary_key: Option<bool>,
  pub is_auto_increment: Option<bool>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncTablePayload {
  pub sqlite_strict: Option<bool>,
  pub name: String,
  pub fields: Vec<SyncFieldDef>,
  pub data: Option<Vec<Value>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlitePageResult {
  pub columns: Vec<String>,
  pub rows: Vec<Value>,
  pub total_count: i64,
  pub sqlite_path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteGlobalHit {
  pub table_name: String,
  pub matched_column: String,
  pub preview: String,
}

pub(super) fn sqlite_val_to_json(val: ValueRef<'_>) -> Value {
  match val {
    ValueRef::Null => Value::Null,
    ValueRef::Integer(i) => json!(i),
    ValueRef::Real(f) => json!(f),
    ValueRef::Text(bytes) => json!(String::from_utf8_lossy(bytes).to_string()),
    ValueRef::Blob(bytes) => json!(format!("<BLOB {} bytes>", bytes.len())),
  }
}
