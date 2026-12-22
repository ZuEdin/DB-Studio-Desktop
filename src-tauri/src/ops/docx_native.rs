use serde_json::Value;
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

fn xml_escape(raw: &str) -> String {
  raw
    .replace('&', "&amp;")
    .replace('<', "&lt;")
    .replace('>', "&gt;")
    .replace('"', "&quot;")
    .replace('\'', "&apos;")
}

fn val_to_str(v: &Value) -> String {
  match v {
    Value::Null => String::new(),
    Value::Bool(b) => if *b { "true" } else { "false" }.to_string(),
    Value::Number(n) => n.to_string(),
    Value::String(s) => s.clone(),
    other => other.to_string(),
  }
}

#[tauri::command]
pub fn export_native_docx(
  title: String,
  subtitle: Option<String>,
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

  let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;

  let rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;

  let mut doc = String::new();
  doc.push_str(
    r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:spacing w:after="120"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="1E293B"/></w:rPr><w:t>"#,
  );
  doc.push_str(&xml_escape(&title));
  doc.push_str("</w:t></w:r></w:p>");

  if let Some(sub) = subtitle.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
    doc.push_str(
      r#"<w:p><w:pPr><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:sz w:val="20"/><w:color w:val="64748B"/></w:rPr><w:t>"#,
    );
    doc.push_str(&xml_escape(sub));
    doc.push_str("</w:t></w:r></w:p>");
  }

  // Table with borders
  doc.push_str(
    r#"<w:tbl>
      <w:tblPr>
        <w:tblW w:w="0" w:type="auto"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
      </w:tblPr>"#,
  );

  // Header Row
  if !headers.is_empty() {
    doc.push_str("<w:tr>");
    for h in &headers {
      doc.push_str(
        r#"<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/></w:tcPr><w:p><w:r><w:rPr><w:b/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">"#,
      );
      doc.push_str(&xml_escape(h));
      doc.push_str("</w:t></w:r></w:p></w:tc>");
    }
    doc.push_str("</w:tr>");
  }

  // Data Rows
  for row in &rows {
    doc.push_str("<w:tr>");
    for idx in 0..headers.len().max(row.len()) {
      let cell = row.get(idx).map(val_to_str).unwrap_or_default();
      doc.push_str(r#"<w:tc><w:p><w:r><w:rPr><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">"#);
      doc.push_str(&xml_escape(&cell));
      doc.push_str("</w:t></w:r></w:p></w:tc>");
    }
    doc.push_str("</w:tr>");
  }

  doc.push_str("</w:tbl><w:sectPr/></w:body></w:document>");

  let tmp = out.with_extension("docx.tmp");
  let file = File::create(&tmp).map_err(|e| format!("DOCX konnte nicht erstellt werden: {e}"))?;
  let writer = BufWriter::with_capacity(64 * 1024, file);
  let mut zip = ZipWriter::new(writer);
  let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

  zip.start_file("[Content_Types].xml", options).map_err(|e| format!("{e}"))?;
  zip.write_all(content_types.as_bytes()).map_err(|e| format!("{e}"))?;

  zip.start_file("_rels/.rels", options).map_err(|e| format!("{e}"))?;
  zip.write_all(rels.as_bytes()).map_err(|e| format!("{e}"))?;

  zip.start_file("word/document.xml", options).map_err(|e| format!("{e}"))?;
  zip.write_all(doc.as_bytes()).map_err(|e| format!("{e}"))?;

  let buf = zip.finish().map_err(|e| format!("{e}"))?;
  drop(buf);
  fs::rename(&tmp, &out).map_err(|e| format!("{e}"))?;

  Ok(output_path)
}
