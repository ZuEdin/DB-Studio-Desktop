use super::csv::{escape_csv_cell, parse_csv_line};
use super::sql_dump::sql_literal;
use super::*;
use crate::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
use tempfile::tempdir;

#[test]
fn csv_escape_and_parse_roundtrip() {
  let cell = "Hallo; \"Welt\"";
  let escaped = escape_csv_cell(cell, ';');
  assert_eq!(escaped, "\"Hallo; \"\"Welt\"\"\"");
  let parsed = parse_csv_line(&format!("{escaped};42"), ';');
  assert_eq!(parsed, vec!["Hallo; \"Welt\"".to_string(), "42".to_string()]);
}

#[test]
fn sql_dump_escapes_strings() {
  assert_eq!(sql_literal(&serde_json::json!("O'Reilly")), "'O''Reilly'");
  assert_eq!(sql_literal(&serde_json::Value::Null), "NULL");
  assert_eq!(sql_literal(&serde_json::json!(true)), "1");
}

#[test]
fn stream_project_csv_and_json_export_5k_rows() {
  let dir = tempdir().unwrap();
  let fields = vec![
    MockFieldSpec { name: "id".into(), field_type: "INTEGER".into(), length: None, is_auto_increment: Some(true), renderer_type: None },
    MockFieldSpec { name: "nachname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
  ];
  seed_mock_rows_in_dir(dir.path(), "proj_stream_5k", "mitglieder", &fields, 5_000, "de", Some(11)).unwrap();

  let csv_out = dir.path().join("mitglieder.csv");
  let csv_res = stream_export_project_csv_in_dir(
    dir.path(),
    "proj_stream_5k",
    "mitglieder",
    csv_out.to_str().unwrap(),
    Some(";".into()),
  )
  .unwrap();
  assert_eq!(csv_res.rows_processed, 5_000);
  assert!(csv_out.exists());

  let json_out = dir.path().join("mitglieder.json");
  let json_res = stream_export_project_json_in_dir(
    dir.path(),
    "proj_stream_5k",
    "mitglieder",
    json_out.to_str().unwrap(),
  )
  .unwrap();
  assert_eq!(json_res.rows_processed, 5_000);
  assert!(json_out.exists());
}
