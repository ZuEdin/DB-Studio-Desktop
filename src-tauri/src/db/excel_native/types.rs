use calamine::Data;
use serde::Serialize;
use serde_json::{json, Value};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExcelSheetMeta {
  pub name: String,
  pub row_count: usize,
  pub col_count: usize,
  pub headers: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExcelPreviewResult {
  pub sheet_name: String,
  pub headers: Vec<String>,
  pub rows: Vec<Vec<Value>>,
  pub total_rows: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExcelTransferResult {
  pub success: bool,
  pub rows_processed: usize,
  pub target_path: String,
  pub message: String,
}

pub(super) fn calamine_cell_to_string(cell: &Data) -> String {
  match cell {
    Data::Empty => String::new(),
    Data::String(s) => s.clone(),
    Data::Int(i) => i.to_string(),
    Data::Float(f) => {
      if f.fract() == 0.0 && *f >= i64::MIN as f64 && *f <= i64::MAX as f64 {
        (*f as i64).to_string()
      } else {
        f.to_string()
      }
    }
    Data::Bool(b) => if *b { "true" } else { "false" }.to_string(),
    Data::DateTime(dt) => dt.to_string(),
    Data::DateTimeIso(s) => s.clone(),
    Data::DurationIso(s) => s.clone(),
    Data::Error(e) => format!("#ERR:{e:?}"),
  }
}

pub(super) fn calamine_cell_to_json(cell: &Data) -> Value {
  match cell {
    Data::Empty => Value::Null,
    Data::String(s) => json!(s),
    Data::Int(i) => json!(i),
    Data::Float(f) => json!(f),
    Data::Bool(b) => json!(b),
    Data::DateTime(dt) => json!(dt.to_string()),
    Data::DateTimeIso(s) => json!(s),
    Data::DurationIso(s) => json!(s),
    Data::Error(e) => json!(format!("#ERR:{e:?}")),
  }
}

pub(super) fn sanitize_ident(name: &str) -> String {
  let cleaned: String = name
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
    .collect();
  if cleaned.is_empty() {
    "sheet_data".to_string()
  } else {
    cleaned
  }
}
