use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use calamine::{open_workbook_auto, Data, Reader};
use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use rust_xlsxwriter::{Format, Workbook};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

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

fn calamine_cell_to_string(cell: &Data) -> String {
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

fn calamine_cell_to_json(cell: &Data) -> Value {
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

fn sanitize_ident(name: &str) -> String {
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

#[tauri::command(async)]
pub fn excel_inspect_workbook(file_path: String) -> Result<Vec<ExcelSheetMeta>, String> {
  let mut wb = open_workbook_auto(&file_path)
    .map_err(|e| format!("Excel-Datei konnte nicht geöffnet werden: {e}"))?;
  let names = wb.sheet_names().to_owned();
  let mut metas = Vec::new();

  for name in names {
    if let Ok(range) = wb.worksheet_range(&name) {
      let (row_count, col_count) = range.get_size();
      let headers = range
        .rows()
        .next()
        .map(|r| r.iter().map(calamine_cell_to_string).collect())
        .unwrap_or_default();
      metas.push(ExcelSheetMeta {
        name,
        row_count,
        col_count,
        headers,
      });
    }
  }
  Ok(metas)
}

#[tauri::command(async)]
pub fn excel_import_sheet_preview(
  file_path: String,
  sheet_name: String,
  max_rows: Option<usize>,
) -> Result<ExcelPreviewResult, String> {
  let mut wb = open_workbook_auto(&file_path)
    .map_err(|e| format!("Excel-Datei konnte nicht geöffnet werden: {e}"))?;
  let range = wb
    .worksheet_range(&sheet_name)
    .map_err(|e| format!("Arbeitsblatt „{sheet_name}“ nicht gefunden: {e}"))?;

  let mut iter = range.rows();
  let raw_headers = iter.next().ok_or_else(|| "Arbeitsblatt ist leer.".to_string())?;
  let headers: Vec<String> = raw_headers
    .iter()
    .enumerate()
    .map(|(i, c)| {
      let s = calamine_cell_to_string(c).trim().to_string();
      if s.is_empty() {
        format!("Spalte_{}", i + 1)
      } else {
        s
      }
    })
    .collect();

  let limit = max_rows.unwrap_or(200);
  // Keep column positions even when labels repeat or a generated label collides.
  let total_rows = range.height() - 1;
  let preview_rows = iter.take(limit)
    .map(|row| row.iter().map(calamine_cell_to_json).collect())
    .collect();

  Ok(ExcelPreviewResult {
    sheet_name,
    headers,
    rows: preview_rows,
    total_rows,
  })
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn sheet_preserves_positions_and_reports_all_data_rows() {
    let dir = tempfile::tempdir().unwrap();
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
    let read = |limit| excel_import_sheet_preview(
      path.to_string_lossy().into_owned(), "Daten".into(), Some(limit)
    ).unwrap();
    let preview = read(10_000);
    assert_eq!(preview.total_rows, 10_001);
    assert_eq!(preview.rows.len(), 10_000);
    assert_eq!(preview.headers, ["Spalte_1", "Spalte_1", "Betrag", "Betrag"]);
    assert_eq!(preview.rows[0].iter().map(Value::as_f64).collect::<Vec<_>>(),
      [Some(1.0), Some(2.0), Some(3.0), Some(42.0)]);
    let full = read(preview.total_rows);
    assert_eq!(full.rows.len(), 10_001);
    assert_eq!(full.rows.last().unwrap()[0].as_f64(), Some(10_001.0));
    assert_eq!(full.rows.iter().map(|row| row[3].as_f64().unwrap()).sum::<f64>(), 420_042.0);
  }
}

#[tauri::command]
pub fn excel_import_sheet_to_sqlite(
  file_path: String,
  sheet_name: String,
  db_path: String,
  table_name: String,
) -> Result<ExcelTransferResult, String> {
  let mut wb = open_workbook_auto(&file_path)
    .map_err(|e| format!("Excel-Datei konnte nicht geöffnet werden: {e}"))?;
  let range = wb
    .worksheet_range(&sheet_name)
    .map_err(|e| format!("Arbeitsblatt „{sheet_name}“ nicht gefunden: {e}"))?;

  let mut iter = range.rows();
  let raw_headers = iter.next().ok_or_else(|| "Arbeitsblatt ist leer.".to_string())?;
  let headers: Vec<String> = raw_headers
    .iter()
    .enumerate()
    .map(|(i, c)| {
      let s = sanitize_ident(calamine_cell_to_string(c).trim());
      if s == "sheet_data" && calamine_cell_to_string(c).trim().is_empty() {
        format!("col_{}", i + 1)
      } else {
        s
      }
    })
    .collect();

  let mut conn = Connection::open(&db_path)
    .map_err(|e| format!("SQLite-Datei konnte nicht geöffnet werden: {e}"))?;
  let safe_table = sanitize_ident(&table_name);
  let col_defs: Vec<String> = headers.iter().map(|h| format!("\"{h}\" TEXT")).collect();
  conn
    .execute(
      &format!("CREATE TABLE IF NOT EXISTS \"{safe_table}\" ({})", col_defs.join(", ")),
      [],
    )
    .map_err(|e| format!("CREATE TABLE fehlgeschlagen: {e}"))?;

  let placeholders: Vec<String> = (1..=headers.len()).map(|i| format!("?{i}")).collect();
  let col_list: Vec<String> = headers.iter().map(|h| format!("\"{h}\"")).collect();
  let insert_sql = format!(
    "INSERT INTO \"{safe_table}\" ({}) VALUES ({})",
    col_list.join(", "),
    placeholders.join(", ")
  );

  let tx = conn.transaction().map_err(|e| format!("Transaktion fehlgeschlagen: {e}"))?;
  let mut count = 0usize;
  {
    let mut stmt = tx.prepare(&insert_sql).map_err(|e| format!("{e}"))?;
    for row in iter {
      let mut values: Vec<String> = Vec::with_capacity(headers.len());
      for idx in 0..headers.len() {
        values.push(row.get(idx).map(calamine_cell_to_string).unwrap_or_default());
      }
      let params: Vec<&dyn rusqlite::ToSql> =
        values.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
      stmt.execute(params.as_slice()).map_err(|e| format!("{e}"))?;
      count += 1;
    }
  }
  tx.commit().map_err(|e| format!("{e}"))?;

  Ok(ExcelTransferResult {
    success: true,
    rows_processed: count,
    target_path: db_path,
    message: format!("{count} Zeilen nativ aus Excel in „{safe_table}“ importiert."),
  })
}

#[tauri::command]
pub fn excel_export_table_to_xlsx(
  target_path: String,
  sheet_name: String,
  headers: Vec<String>,
  rows: Vec<Vec<Value>>,
) -> Result<ExcelTransferResult, String> {
  let out = PathBuf::from(&target_path);
  if let Some(parent) = out.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
    }
  }
  let tmp = out.with_extension("xlsx.tmp");

  let mut workbook = Workbook::new();
  let worksheet = workbook.add_worksheet();
  let safe_sheet = if sheet_name.trim().is_empty() { "Daten" } else { sheet_name.trim() };
  let _ = worksheet.set_name(safe_sheet);

  let header_fmt = Format::new().set_bold();
  for (col_idx, header) in headers.iter().enumerate() {
    worksheet
      .write_string_with_format(0, col_idx as u16, header, &header_fmt)
      .map_err(|e| format!("{e}"))?;
  }

  for (row_idx, row) in rows.iter().enumerate() {
    let r = (row_idx + 1) as u32;
    for (col_idx, val) in row.iter().enumerate() {
      let c = col_idx as u16;
      match val {
        Value::Null => {}
        Value::Bool(b) => {
          worksheet.write_boolean(r, c, *b).map_err(|e| format!("{e}"))?;
        }
        Value::Number(n) => {
          if let Some(f) = n.as_f64() {
            worksheet.write_number(r, c, f).map_err(|e| format!("{e}"))?;
          } else {
            worksheet.write_string(r, c, n.to_string()).map_err(|e| format!("{e}"))?;
          }
        }
        Value::String(s) => {
          worksheet.write_string(r, c, s).map_err(|e| format!("{e}"))?;
        }
        other => {
          worksheet.write_string(r, c, other.to_string()).map_err(|e| format!("{e}"))?;
        }
      }
    }
  }

  workbook.save(&tmp).map_err(|e| format!("Excel-Speichern fehlgeschlagen: {e}"))?;
  fs::rename(&tmp, &out).map_err(|e| format!("Finalisieren fehlgeschlagen: {e}"))?;

  Ok(ExcelTransferResult {
    success: true,
    rows_processed: rows.len(),
    target_path,
    message: format!("{} Zeilen nativ als .xlsx exportiert.", rows.len()),
  })
}

#[tauri::command]
pub fn excel_export_sqlite_to_xlsx(
  db_path: String,
  table_name: String,
  target_path: String,
) -> Result<ExcelTransferResult, String> {
  let conn = Connection::open_with_flags(&db_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
    .map_err(|e| format!("SQLite konnte nicht geöffnet werden: {e}"))?;
  let safe_table = sanitize_ident(&table_name);
  let mut stmt = conn
    .prepare(&format!("SELECT * FROM \"{safe_table}\""))
    .map_err(|e| format!("{e}"))?;

  let col_count = stmt.column_count();
  let headers: Vec<String> = (0..col_count)
    .map(|i| stmt.column_name(i).unwrap_or("").to_string())
    .collect();

  let out = PathBuf::from(&target_path);
  let tmp = out.with_extension("xlsx.tmp");
  let mut workbook = Workbook::new();
  let worksheet = workbook.add_worksheet();
  let _ = worksheet.set_name(&safe_table);

  let header_fmt = Format::new().set_bold();
  for (c, h) in headers.iter().enumerate() {
    worksheet
      .write_string_with_format(0, c as u16, h, &header_fmt)
      .map_err(|e| format!("{e}"))?;
  }

  let mut rows = stmt.query([]).map_err(|e| format!("{e}"))?;
  let mut row_idx = 0u32;
  while let Some(row) = rows.next().map_err(|e| format!("{e}"))? {
    row_idx += 1;
    for c in 0..col_count {
      match row.get_ref(c).map_err(|e| format!("{e}"))? {
        ValueRef::Null => {}
        ValueRef::Integer(i) => {
          worksheet.write_number(row_idx, c as u16, i as f64).map_err(|e| format!("{e}"))?;
        }
        ValueRef::Real(f) => {
          worksheet.write_number(row_idx, c as u16, f).map_err(|e| format!("{e}"))?;
        }
        ValueRef::Text(bytes) => {
          let s = String::from_utf8_lossy(bytes);
          worksheet.write_string(row_idx, c as u16, s.as_ref()).map_err(|e| format!("{e}"))?;
        }
        ValueRef::Blob(bytes) => {
          worksheet
            .write_string(row_idx, c as u16, format!("<BLOB {} bytes>", bytes.len()))
            .map_err(|e| format!("{e}"))?;
        }
      }
    }
  }

  workbook.save(&tmp).map_err(|e| format!("{e}"))?;
  fs::rename(&tmp, &out).map_err(|e| format!("{e}"))?;

  Ok(ExcelTransferResult {
    success: true,
    rows_processed: row_idx as usize,
    target_path,
    message: format!("{row_idx} Zeilen aus SQLite nativ als .xlsx exportiert."),
  })
}

pub fn export_project_table_to_xlsx_in_dir(
  projects_dir: &Path,
  project_id: &str,
  table_name: &str,
  target_path: &str,
) -> Result<ExcelTransferResult, String> {
  let db_path = project_path(projects_dir, project_id)?;
  if !db_path.exists() {
    return Err(format!("Projekt-SQLite für „{project_id}“ nicht gefunden."));
  }
  excel_export_sqlite_to_xlsx(
    db_path.to_string_lossy().to_string(),
    table_name.to_string(),
    target_path.to_string(),
  )
}

#[tauri::command(async)]
pub fn excel_export_project_table_to_xlsx(
  app: AppHandle,
  project_id: String,
  table_name: String,
  target_path: String,
) -> Result<ExcelTransferResult, String> {
  let projects_dir = resolve_projects_dir(&app)?;
  export_project_table_to_xlsx_in_dir(&projects_dir, &project_id, &table_name, &target_path)
}

#[cfg(test)]
mod project_export_tests {
  use super::*;
  use crate::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
  use tempfile::tempdir;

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
    ).unwrap();

    assert!(res.success);
    assert_eq!(res.rows_processed, 5_000);
    assert!(out_xlsx.exists());
    assert!(fs::metadata(&out_xlsx).unwrap().len() > 10_000);
  }
}
