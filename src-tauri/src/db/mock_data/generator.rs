use super::pools::{
  pick, sanitize_ident, MockDataGenerationResult, MockFieldSpec, CITIES_DE, CITIES_EN, COMPANIES,
  COUNTRIES_DE, COUNTRIES_EN, COUNTRY_CODES, FIRST_NAMES_DE, FIRST_NAMES_EN, LAST_NAMES_DE,
  LAST_NAMES_EN, STATUSES_DE, STATUSES_EN, STREETS_DE, STREETS_EN, WORDS,
};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde_json::{json, Map, Value};

pub(super) fn generate_field_value(rng: &mut StdRng, field: &MockFieldSpec, is_de: bool) -> Value {
  let n = field.name.to_lowercase();
  let ftype = field.field_type.to_uppercase();
  let len = field.length.unwrap_or(2).max(1);

  if n.contains("email") || n.contains("e_mail") || n.contains("mail") {
    let first = pick(rng, if is_de { FIRST_NAMES_DE } else { FIRST_NAMES_EN }).to_lowercase();
    let last = pick(rng, if is_de { LAST_NAMES_DE } else { LAST_NAMES_EN })
      .to_lowercase()
      .replace('ü', "ue")
      .replace('ö', "oe")
      .replace('ä', "ae")
      .replace('ß', "ss");
    let num: u16 = rng.gen_range(1..999);
    return json!(format!("{first}.{last}{num}@example.com"));
  }
  if (n.contains("first") && n.contains("name")) || n.contains("vorname") {
    return json!(pick(rng, if is_de { FIRST_NAMES_DE } else { FIRST_NAMES_EN }));
  }
  if (n.contains("last") && n.contains("name")) || n.contains("nachname") || n.contains("familienname") {
    return json!(pick(rng, if is_de { LAST_NAMES_DE } else { LAST_NAMES_EN }));
  }
  if n.contains("name") && !n.contains("file") && !n.contains("table") {
    let f = pick(rng, if is_de { FIRST_NAMES_DE } else { FIRST_NAMES_EN });
    let l = pick(rng, if is_de { LAST_NAMES_DE } else { LAST_NAMES_EN });
    return json!(format!("{f} {l}"));
  }
  if n.contains("phone") || n.contains("telefon") || n.contains("tel") || n.contains("mobil") {
    let prefix = if is_de { "+43 664" } else { "+1 555" };
    return json!(format!("{prefix} {:03} {:04}", rng.gen_range(100..999), rng.gen_range(1000..9999)));
  }
  if n.contains("address") || n.contains("adresse") || n.contains("street") || n.contains("strasse") {
    let street = pick(rng, if is_de { STREETS_DE } else { STREETS_EN });
    let num: u16 = rng.gen_range(1..180);
    return json!(format!("{street} {num}"));
  }
  if n.contains("city") || n.contains("stadt") || n.contains("ort") {
    return json!(pick(rng, if is_de { CITIES_DE } else { CITIES_EN }));
  }
  if n.contains("country") || n.contains("land") {
    if ftype == "CHAR" {
      let code = pick(rng, COUNTRY_CODES);
      let mut s = code.chars().take(len).collect::<String>();
      while s.len() < len {
        s.push('X');
      }
      return json!(s);
    }
    return json!(pick(rng, if is_de { COUNTRIES_DE } else { COUNTRIES_EN }));
  }
  if n.contains("zip") || n.contains("postal") || n.contains("plz") {
    return json!(format!("{:04}", rng.gen_range(1010..9990)));
  }
  if n.contains("company") || n.contains("firma") || n.contains("unternehmen") {
    return json!(pick(rng, COMPANIES));
  }
  if n.contains("status") {
    return json!(pick(rng, if is_de { STATUSES_DE } else { STATUSES_EN }));
  }
  if n.contains("date") || n.contains("datum") || ftype == "DATE" || ftype == "DATETIME" || ftype == "TIMESTAMP" {
    let year: u16 = rng.gen_range(2020..=2026);
    let month: u8 = rng.gen_range(1..=12);
    let day: u8 = rng.gen_range(1..=28);
    if ftype == "DATE" || n.contains("geburt") || n.contains("birth") {
      return json!(format!("{year:04}-{month:02}-{day:02}"));
    }
    let hour: u8 = rng.gen_range(8..=20);
    let min: u8 = rng.gen_range(0..=59);
    let sec: u8 = rng.gen_range(0..=59);
    return json!(format!("{year:04}-{month:02}-{day:02} {hour:02}:{min:02}:{sec:02}"));
  }
  if field.renderer_type.as_deref() == Some("markdown")
    || n.contains("markdown")
    || n.contains("beschreibung")
    || n.contains("notiz")
    || n.contains("details")
  {
    let w1 = pick(rng, WORDS);
    let w2 = pick(rng, WORDS);
    return json!(format!("### {w1} {w2}\n\n- **Status:** Aktiv\n- **Priorität:** Hoch"));
  }

  match ftype.as_str() {
    "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" => {
      if n.contains("jahr") || n.contains("year") {
        json!(rng.gen_range(2020..=2026))
      } else {
        json!(rng.gen_range(1..=1000))
      }
    }
    "DECIMAL" | "DOUBLE" | "FLOAT" | "NUMERIC" | "CURRENCY" | "REAL" => {
      let cents: i64 = rng.gen_range(1000..=100000);
      json!((cents as f64) / 100.0)
    }
    "BOOLEAN" | "BOOL" => json!(rng.gen_bool(0.5)),
    "CHAR" => {
      let mut out = String::with_capacity(len);
      for _ in 0..len {
        let ch = (b'A' + rng.gen_range(0..26)) as char;
        out.push(ch);
      }
      json!(out)
    }
    _ => {
      let w1 = pick(rng, WORDS);
      let w2 = pick(rng, WORDS);
      json!(format!("{w1} {w2}"))
    }
  }
}

pub fn generate_mock_output_core(
  table_name: &str,
  fields: &[MockFieldSpec],
  row_count: usize,
  format: &str,
  locale: &str,
  seed: Option<u64>,
) -> Result<MockDataGenerationResult, String> {
  let started = std::time::Instant::now();
  let capped_rows = row_count.clamp(1, 250_000);
  let active_fields: Vec<&MockFieldSpec> = fields
    .iter()
    .filter(|f| !f.is_auto_increment.unwrap_or(false))
    .collect();
  if active_fields.is_empty() {
    return Err("Keine beschreibbaren Felder für die Testdatenerzeugung vorhanden.".to_string());
  }

  let is_de = !locale.to_lowercase().starts_with("en");
  let mut rng = match seed {
    Some(s) => StdRng::seed_from_u64(s),
    None => StdRng::from_entropy(),
  };

  let output = if format.eq_ignore_ascii_case("json") {
    let mut rows = Vec::with_capacity(capped_rows);
    for _ in 0..capped_rows {
      let mut obj = Map::with_capacity(active_fields.len());
      for f in &active_fields {
        obj.insert(f.name.clone(), generate_field_value(&mut rng, f, is_de));
      }
      rows.push(Value::Object(obj));
    }
    serde_json::to_string_pretty(&rows).map_err(|e| format!("JSON-Serialisierung fehlgeschlagen: {e}"))?
  } else {
    let safe_table = sanitize_ident(table_name);
    let cols_sql = active_fields
      .iter()
      .map(|f| format!("`{}`", f.name.replace('`', "``")))
      .collect::<Vec<_>>()
      .join(", ");
    let mut lines = Vec::with_capacity(capped_rows);
    for _ in 0..capped_rows {
      let vals = active_fields
        .iter()
        .map(|f| match generate_field_value(&mut rng, f, is_de) {
          Value::Null => "NULL".to_string(),
          Value::Bool(b) => if b { "1" } else { "0" }.to_string(),
          Value::Number(n) => n.to_string(),
          Value::String(s) => format!("'{}'", s.replace('\'', "''")),
          other => format!("'{}'", other.to_string().replace('\'', "''")),
        })
        .collect::<Vec<_>>()
        .join(", ");
      lines.push(format!("INSERT INTO `{safe_table}` ({cols_sql}) VALUES ({vals});"));
    }
    lines.join("\n")
  };

  Ok(MockDataGenerationResult {
    success: true,
    rows_generated: capped_rows,
    duration_ms: started.elapsed().as_millis(),
    output,
  })
}

#[tauri::command(async)]
pub fn generate_mock_rows_native(
  table_name: String,
  fields: Vec<MockFieldSpec>,
  row_count: usize,
  format: String,
  locale: Option<String>,
) -> Result<MockDataGenerationResult, String> {
  generate_mock_output_core(
    &table_name,
    &fields,
    row_count,
    &format,
    locale.as_deref().unwrap_or("de"),
    None,
  )
}
