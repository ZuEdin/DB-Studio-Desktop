use super::types::{sanitize_ident, SqlDumpTableInput, StreamingTransferResult};
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::PathBuf;

pub(super) fn sql_literal(val: &serde_json::Value) -> String {
  match val {
    serde_json::Value::Null => "NULL".to_string(),
    serde_json::Value::Bool(b) => if *b { "1" } else { "0" }.to_string(),
    serde_json::Value::Number(n) => n.to_string(),
    serde_json::Value::String(s) => format!("'{}'", s.replace('\'', "''")),
    other => format!("'{}'", other.to_string().replace('\'', "''")),
  }
}

#[tauri::command]
pub fn stream_export_sql_dump(
  target_path: String,
  tables: Vec<SqlDumpTableInput>,
) -> Result<StreamingTransferResult, String> {
  let out_path = PathBuf::from(&target_path);
  let tmp_path = out_path.with_extension("sql.tmp");
  let file = File::create(&tmp_path)
    .map_err(|e| format!("SQL-Dump konnte nicht erstellt werden: {e}"))?;
  let mut writer = BufWriter::with_capacity(64 * 1024, file);

  writeln!(writer, "-- DB Studio Pro SQL-Dump (Rust Streaming)").map_err(|e| format!("{e}"))?;
  let mut total_rows = 0usize;

  for tbl in &tables {
    let safe_tbl = sanitize_ident(&tbl.name);
    let cols_ddl: Vec<String> = tbl
      .columns
      .iter()
      .map(|c| format!("\"{}\" TEXT", sanitize_ident(c)))
      .collect();
    writeln!(
      writer,
      "\nCREATE TABLE IF NOT EXISTS \"{safe_tbl}\" ({});",
      cols_ddl.join(", ")
    )
    .map_err(|e| format!("{e}"))?;

    let cols_names: Vec<String> = tbl
      .columns
      .iter()
      .map(|c| format!("\"{}\"", sanitize_ident(c)))
      .collect();

    for row in &tbl.rows {
      let vals: Vec<String> = row.iter().map(sql_literal).collect();
      writeln!(
        writer,
        "INSERT INTO \"{safe_tbl}\" ({}) VALUES ({});",
        cols_names.join(", "),
        vals.join(", ")
      )
      .map_err(|e| format!("{e}"))?;
      total_rows += 1;
    }
  }

  writer.flush().map_err(|e| format!("Flush-Fehler: {e}"))?;
  drop(writer);
  fs::rename(&tmp_path, &out_path)
    .map_err(|e| format!("Finalisieren fehlgeschlagen: {e}"))?;

  Ok(StreamingTransferResult {
    success: true,
    rows_processed: total_rows,
    target_path,
    message: format!("SQL-Dump mit {total_rows} Datensätzen per Rust-Streaming geschrieben."),
  })
}
