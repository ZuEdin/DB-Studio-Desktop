use serde_json::Value;
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::PathBuf;

fn pdf_escape(text: &str) -> String {
  let mut out = String::with_capacity(text.len());
  for ch in text.chars() {
    match ch {
      '\\' => out.push_str("\\\\"),
      '(' => out.push_str("\\("),
      ')' => out.push_str("\\)"),
      'ä' => out.push_str("ae"),
      'ö' => out.push_str("oe"),
      'ü' => out.push_str("ue"),
      'Ä' => out.push_str("Ae"),
      'Ö' => out.push_str("Oe"),
      'Ü' => out.push_str("Ue"),
      'ß' => out.push_str("ss"),
      c if c.is_ascii() && !c.is_ascii_control() => out.push(c),
      _ => out.push(' '),
    }
  }
  out
}

fn value_to_display(v: &Value) -> String {
  match v {
    Value::Null => String::new(),
    Value::Bool(b) => if *b { "true" } else { "false" }.to_string(),
    Value::Number(n) => n.to_string(),
    Value::String(s) => s.clone(),
    other => other.to_string(),
  }
}

fn truncate_str(s: &str, max_chars: usize) -> String {
  let mut chars = s.chars();
  let taken: String = chars.by_ref().take(max_chars).collect();
  if chars.next().is_some() && max_chars > 3 {
    let short: String = taken.chars().take(max_chars - 3).collect();
    format!("{short}...")
  } else {
    taken
  }
}

#[tauri::command]
pub fn export_native_vector_pdf(
  title: String,
  headers: Vec<String>,
  rows: Vec<Vec<Value>>,
  output_path: String,
) -> Result<String, String> {
  let out = PathBuf::from(&output_path);
  if let Some(parent) = out.parent() {
    if !parent.exists() {
      fs::create_dir_all(parent).map_err(|e| format!("{e}"))?;
    }
  }

  let page_width = 595.0f32;
  let page_height = 842.0f32;
  let margin = 40.0f32;
  let usable_w = page_width - 2.0 * margin;
  let col_count = headers.len().max(1);
  let col_w = usable_w / col_count as f32;
  let max_chars = ((col_w / 5.5) as usize).max(6);
  let row_h = 16.0f32;
  let rows_per_page = 42usize;

  let total_pages = (rows.len().max(1) + rows_per_page - 1) / rows_per_page;
  let mut page_streams: Vec<String> = Vec::with_capacity(total_pages);

  for page_idx in 0..total_pages {
    let start = page_idx * rows_per_page;
    let end = (start + rows_per_page).min(rows.len());
    let mut s = String::new();

    // Header title
    let y_title = page_height - margin;
    s.push_str(&format!(
      "BT /F1 13 Tf {margin:.1} {y_title:.1} Td ({}) Tj ET\n",
      pdf_escape(&title)
    ));
    s.push_str(&format!(
      "BT /F1 8 Tf {:.1} {y_title:.1} Td (Seite {} / {}) Tj ET\n",
      page_width - margin - 65.0,
      page_idx + 1,
      total_pages
    ));

    // Table header bar
    let y_hdr = y_title - 24.0;
    s.push_str(&format!(
      "0.92 0.94 0.97 rg {margin:.1} {:.1} {usable_w:.1} {row_h:.1} re f 0 0 0 rg\n",
      y_hdr - 4.0
    ));
    for (c, h) in headers.iter().enumerate() {
      let x = margin + c as f32 * col_w + 3.0;
      let cell = truncate_str(h, max_chars);
      s.push_str(&format!(
        "BT /F1 8.5 Tf {x:.1} {y_hdr:.1} Td ({}) Tj ET\n",
        pdf_escape(&cell)
      ));
    }

    // Rows
    let mut y = y_hdr - row_h;
    for r in &rows[start..end] {
      s.push_str(&format!(
        "0.85 0.87 0.90 RG 0.4 w {margin:.1} {:.1} m {:.1} {:.1} l S 0 0 0 rg\n",
        y - 4.0,
        page_width - margin,
        y - 4.0
      ));
      for c in 0..col_count {
        let x = margin + c as f32 * col_w + 3.0;
        let raw = r.get(c).map(value_to_display).unwrap_or_default();
        let cell = truncate_str(&raw, max_chars);
        s.push_str(&format!(
          "BT /F1 8 Tf {x:.1} {y:.1} Td ({}) Tj ET\n",
          pdf_escape(&cell)
        ));
      }
      y -= row_h;
    }

    page_streams.push(s);
  }

  // Build PDF 1.4 objects
  let tmp = out.with_extension("pdf.tmp");
  let file = File::create(&tmp).map_err(|e| format!("PDF konnte nicht erstellt werden: {e}"))?;
  let mut w = BufWriter::new(file);

  let mut offsets: Vec<usize> = Vec::new();
  let mut written = 0usize;

  let header = b"%PDF-1.4\n";
  w.write_all(header).map_err(|e| format!("{e}"))?;
  written += header.len();

  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font Helvetica
  // Obj 4..: Page + Content pairs
  let font_obj_id = 3usize;
  let mut page_obj_ids = Vec::new();
  let mut next_id = 4usize;
  for _ in 0..page_streams.len() {
    page_obj_ids.push(next_id);
    next_id += 2;
  }

  let write_obj = |w: &mut BufWriter<File>, written: &mut usize, offsets: &mut Vec<usize>, id: usize, body: &[u8]| -> Result<(), String> {
    offsets.push(*written);
    let head = format!("{id} 0 obj\n");
    w.write_all(head.as_bytes()).map_err(|e| format!("{e}"))?;
    *written += head.len();
    w.write_all(body).map_err(|e| format!("{e}"))?;
    *written += body.len();
    let tail = b"\nendobj\n";
    w.write_all(tail).map_err(|e| format!("{e}"))?;
    *written += tail.len();
    Ok(())
  };

  write_obj(&mut w, &mut written, &mut offsets, 1, b"<< /Type /Catalog /Pages 2 0 R >>")?;
  let kids: Vec<String> = page_obj_ids.iter().map(|id| format!("{id} 0 R")).collect();
  let pages_body = format!(
    "<< /Type /Pages /Kids [{}] /Count {} >>",
    kids.join(" "),
    page_obj_ids.len()
  );
  write_obj(&mut w, &mut written, &mut offsets, 2, pages_body.as_bytes())?;
  write_obj(
    &mut w,
    &mut written,
    &mut offsets,
    font_obj_id,
    b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  )?;

  for (idx, stream) in page_streams.iter().enumerate() {
    let page_id = page_obj_ids[idx];
    let content_id = page_id + 1;
    let page_body = format!(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_width:.0} {page_height:.0}] /Resources << /Font << /F1 {font_obj_id} 0 R >> >> /Contents {content_id} 0 R >>"
    );
    write_obj(&mut w, &mut written, &mut offsets, page_id, page_body.as_bytes())?;

    let content_body = format!(
      "<< /Length {} >>\nstream\n{}endstream",
      stream.len(),
      stream
    );
    write_obj(&mut w, &mut written, &mut offsets, content_id, content_body.as_bytes())?;
  }

  let xref_start = written;
  let total_objs = offsets.len() + 1;
  writeln!(w, "xref").map_err(|e| format!("{e}"))?;
  writeln!(w, "0 {total_objs}").map_err(|e| format!("{e}"))?;
  writeln!(w, "0000000000 65535 f ").map_err(|e| format!("{e}"))?;
  for off in &offsets {
    writeln!(w, "{off:010} 00000 n ").map_err(|e| format!("{e}"))?;
  }
  writeln!(w, "trailer").map_err(|e| format!("{e}"))?;
  writeln!(w, "<< /Size {total_objs} /Root 1 0 R >>").map_err(|e| format!("{e}"))?;
  writeln!(w, "startxref").map_err(|e| format!("{e}"))?;
  writeln!(w, "{xref_start}").map_err(|e| format!("{e}"))?;
  writeln!(w, "%%EOF").map_err(|e| format!("{e}"))?;

  w.flush().map_err(|e| format!("{e}"))?;
  drop(w);
  fs::rename(&tmp, &out).map_err(|e| format!("{e}"))?;

  Ok(output_path)
}
