use super::*;
use rusqlite::Connection;
use serde_json::Value;
use tempfile::tempdir;

fn sample_fields() -> Vec<MockFieldSpec> {
  vec![
    MockFieldSpec { name: "id".into(), field_type: "INTEGER".into(), length: None, is_auto_increment: Some(true), renderer_type: None },
    MockFieldSpec { name: "vorname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "nachname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "email".into(), field_type: "VARCHAR".into(), length: Some(120), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "bezahlt_eur".into(), field_type: "CURRENCY".into(), length: None, is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "status".into(), field_type: "VARCHAR".into(), length: Some(30), is_auto_increment: Some(false), renderer_type: None },
  ]
}

#[test]
fn generate_mock_rows_10k_sql_and_json_fast() {
  let fields = sample_fields();
  let res_sql = generate_mock_output_core("mitglieder", &fields, 10_000, "sql", "de", Some(42)).unwrap();
  assert!(res_sql.success);
  assert_eq!(res_sql.rows_generated, 10_000);
  assert_eq!(res_sql.output.lines().count(), 10_000);
  assert!(res_sql.output.starts_with("INSERT INTO `mitglieder`"));

  let res_json = generate_mock_output_core("mitglieder", &fields, 500, "json", "en", Some(42)).unwrap();
  let parsed: Vec<Value> = serde_json::from_str(&res_json.output).unwrap();
  assert_eq!(parsed.len(), 500);
}

#[test]
fn seed_mock_rows_10k_directly_into_project_sqlite() {
  let dir = tempdir().unwrap();
  let fields = sample_fields();
  let seeded = seed_mock_rows_in_dir(dir.path(), "proj_mock_10k", "mitglieder", &fields, 10_000, "de", Some(7)).unwrap();
  assert!(seeded.success);
  assert_eq!(seeded.rows_inserted, 10_000);

  let conn = Connection::open(&seeded.sqlite_path).unwrap();
  let count: i64 = conn.query_row("SELECT COUNT(*) FROM \"mitglieder\"", [], |r| r.get(0)).unwrap();
  assert_eq!(count, 10_000);
}
