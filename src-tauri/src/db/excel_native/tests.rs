use super::*;
use crate::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
use rust_xlsxwriter::Workbook;
use serde_json::Value;
use std::fs;
use tempfile::tempdir;

#[test]
fn sheet_preserves_positions_and_reports_all_data_rows() {
  let dir = tempdir().unwrap();
  let path = dir.path().join("import.xlsx");
  let mut book = Workbook::new();
  let sheet = book.add_worksheet();
  sheet.set_name("Daten").unwrap();
  for (col, label) in ["", "Spalte_1", "Betrag", " Betrag "].iter().enumerate() {
    sheet.write_string(0, col as u16, *label).unwrap();
  }
  for id in 1..=10_001 {
    sheet.write_number(id, 0, id as f64).unwrap();
    sheet.write_number(id, 3, 42.0).unwrap();
  }
  sheet.write_number(1, 1, 2.0).unwrap();
  sheet.write_number(1, 2, 3.0).unwrap();
  book.save(&path).unwrap();
  let read = |limit| {
    excel_import_sheet_preview(
      path.to_string_lossy().into_owned(),
      "Daten".into(),
      Some(limit),
    )
    .unwrap()
  };
  let preview = read(10_000);
  assert_eq!(preview.total_rows, 10_001);
  assert_eq!(preview.rows.len(), 10_000);
  assert_eq!(preview.headers, ["Spalte_1", "Spalte_1", "Betrag", "Betrag"]);
  assert_eq!(
    preview.rows[0].iter().map(Value::as_f64).collect::<Vec<_>>(),
    [Some(1.0), Some(2.0), Some(3.0), Some(42.0)]
  );
  let full = read(preview.total_rows);
  assert_eq!(full.rows.len(), 10_001);
  assert_eq!(full.rows.last().unwrap()[0].as_f64(), Some(10_001.0));
  assert_eq!(
    full.rows.iter().map(|row| row[3].as_f64().unwrap()).sum::<f64>(),
    420_042.0
  );
}

#[test]
fn export_project_table_5k_rows_to_xlsx_natively() {
  let dir = tempdir().unwrap();
  let fields = vec![
    MockFieldSpec { name: "id".into(), field_type: "INTEGER".into(), length: None, is_auto_increment: Some(true), renderer_type: None },
    MockFieldSpec { name: "vorname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "bezahlt_eur".into(), field_type: "CURRENCY".into(), length: None, is_auto_increment: Some(false), renderer_type: None },
  ];
  seed_mock_rows_in_dir(dir.path(), "proj_xlsx_5k", "mitglieder", &fields, 5_000, "de", Some(99)).unwrap();

  let out_xlsx = dir.path().join("mitglieder_5k.xlsx");
  let res = export_project_table_to_xlsx_in_dir(
    dir.path(),
    "proj_xlsx_5k",
    "mitglieder",
    out_xlsx.to_str().unwrap(),
  )
  .unwrap();

  assert!(res.success);
  assert_eq!(res.rows_processed, 5_000);
  assert!(out_xlsx.exists());
  assert!(fs::metadata(&out_xlsx).unwrap().len() > 10_000);
}
