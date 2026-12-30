use super::types::{sanitize_ident, ExcelTransferResult};
use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use rust_xlsxwriter::{Format, Workbook};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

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
