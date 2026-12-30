use super::types::{
  calamine_cell_to_json, calamine_cell_to_string, sanitize_ident, ExcelPreviewResult,
  ExcelSheetMeta, ExcelTransferResult,
};
use calamine::{open_workbook_auto, Reader};
use rusqlite::Connection;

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
  let preview_rows = iter
    .take(limit)
    .map(|row| row.iter().map(calamine_cell_to_json).collect())
    .collect();

  Ok(ExcelPreviewResult {
    sheet_name,
    headers,
    rows: preview_rows,
    total_rows,
  })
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
