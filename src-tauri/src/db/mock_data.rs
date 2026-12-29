use crate::db::sqlite::project_path;
use crate::projects::paths::resolve_projects_dir;
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use rusqlite::{params_from_iter, types::Value as SqlValue, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::path::Path;
use tauri::AppHandle;

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MockFieldSpec {
  pub name: String,
  #[serde(rename = "type")]
  pub field_type: String,
  pub length: Option<usize>,
  pub is_auto_increment: Option<bool>,
  pub renderer_type: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockDataGenerationResult {
  pub success: bool,
  pub rows_generated: usize,
  pub duration_ms: u128,
  pub output: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockSeedResult {
  pub success: bool,
  pub rows_inserted: usize,
  pub duration_ms: u128,
  pub sqlite_path: String,
}

const FIRST_NAMES_DE: &[&str] = &[
  "Anna", "Lukas", "Sophie", "Maximilian", "Hannah", "Leon", "Mia", "Paul", "Emma", "Jonas",
  "Lena", "Felix", "Marie", "Tim", "Laura", "Niklas", "Julia", "David", "Sarah", "Tobias",
];
const FIRST_NAMES_EN: &[&str] = &[
  "Olivia", "Liam", "Emma", "Noah", "Charlotte", "Oliver", "Amelia", "Elijah", "Sophia", "James",
  "Isabella", "Lucas", "Mia", "Henry", "Evelyn", "Alexander", "Harper", "Benjamin", "Grace", "Daniel",
];
const LAST_NAMES_DE: &[&str] = &[
  "Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann",
  "Gruber", "Huber", "Bauer", "Steiner", "Moser", "Hofer", "Leitner", "Berger", "Fuchs", "Eder",
];
const LAST_NAMES_EN: &[&str] = &[
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez",
  "Wilson", "Anderson", "Taylor", "Thomas", "Moore", "Jackson", "Martin", "Lee", "Clark", "Lewis",
];
const STREETS_DE: &[&str] = &[
  "Hauptstraße", "Bahnhofstraße", "Gartenweg", "Ringstraße", "Lindenallee", "Mozartgasse", "Bergstraße", "Parkweg",
];
const STREETS_EN: &[&str] = &[
  "Main Street", "Oak Avenue", "Maple Road", "Park Lane", "Cedar Drive", "Elm Street", "Sunset Blvd", "River Road",
];
const CITIES_DE: &[&str] = &[
  "Wien", "Graz", "Linz", "Salzburg", "Innsbruck", "München", "Berlin", "Hamburg", "Zürich", "Basel",
];
const CITIES_EN: &[&str] = &[
  "London", "New York", "Austin", "Seattle", "Toronto", "Dublin", "Sydney", "Boston", "Denver", "Chicago",
];
const COMPANIES: &[&str] = &[
  "AlpenTech GmbH", "Nordic Data Systems", "BFI Solutions", "Aurelia Software", "Helios Analytics",
  "Veritas Consulting", "NovaCraft AG", "Meridian Cloud", "Vektor Labs", "PrimeCore Services",
];
const COUNTRIES_DE: &[&str] = &["Österreich", "Deutschland", "Schweiz", "Italien", "Frankreich", "Niederlande"];
const COUNTRIES_EN: &[&str] = &["Austria", "Germany", "Switzerland", "United Kingdom", "United States", "Canada"];
const COUNTRY_CODES: &[&str] = &["AT", "DE", "CH", "US", "GB", "FR", "ES", "IT", "NL", "BE"];
const STATUSES_DE: &[&str] = &["Aktiv", "Offen", "Bezahlt", "In Prüfung", "Abgeschlossen"];
const STATUSES_EN: &[&str] = &["Active", "Open", "Paid", "Pending", "Completed"];
const WORDS: &[&str] = &[
  "Projekt", "Bericht", "Kunde", "Auftrag", "Modul", "Analyse", "System", "Daten", "Service", "Status",
  "Standard", "Premium", "Basis", "Digital", "Intern", "Extern", "Archiv", "Aktuell",
];

fn pick<'a>(rng: &mut StdRng, list: &'a [&'a str]) -> &'a str {
  list[rng.gen_range(0..list.len())]
}

fn sanitize_ident(name: &str) -> String {
  let cleaned: String = name
    .chars()
    .map(|c| if c.is_ascii_alphanumeric() || c == '_' { c } else { '_' })
    .collect();
  if cleaned.is_empty() {
    "table_data".to_string()
  } else {
    cleaned
  }
}

fn generate_field_value(rng: &mut StdRng, field: &MockFieldSpec, is_de: bool) -> Value {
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

pub fn seed_mock_rows_in_dir(
  projects_dir: &Path,
  project_id: &str,
  table_name: &str,
  fields: &[MockFieldSpec],
  row_count: usize,
  locale: &str,
  seed: Option<u64>,
) -> Result<MockSeedResult, String> {
  let started = std::time::Instant::now();
  let capped_rows = row_count.clamp(1, 250_000);
  let active_fields: Vec<&MockFieldSpec> = fields
    .iter()
    .filter(|f| !f.is_auto_increment.unwrap_or(false))
    .collect();
  if active_fields.is_empty() {
    return Err("Keine beschreibbaren Felder vorhanden.".to_string());
  }

  let db_path = project_path(projects_dir, project_id)?;
  if let Some(parent) = db_path.parent() {
    std::fs::create_dir_all(parent).map_err(|e| format!("Verzeichnis konnte nicht erstellt werden: {e}"))?;
  }
  let mut conn = Connection::open(&db_path)
    .map_err(|e| format!("Projekt-SQLite konnte nicht geöffnet werden: {e}"))?;

  let safe_table = sanitize_ident(table_name);
  let col_defs = fields
    .iter()
    .map(|f| {
      let col = sanitize_ident(&f.name);
      let sql_type = match f.field_type.to_uppercase().as_str() {
        "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" | "BOOLEAN" | "BOOL" => "INTEGER",
        "DECIMAL" | "DOUBLE" | "FLOAT" | "NUMERIC" | "CURRENCY" | "REAL" => "REAL",
        _ => "TEXT",
      };
      if f.is_auto_increment.unwrap_or(false) {
        format!("\"{col}\" INTEGER PRIMARY KEY AUTOINCREMENT")
      } else {
        format!("\"{col}\" {sql_type}")
      }
    })
    .collect::<Vec<_>>()
    .join(", ");

  conn
    .execute(&format!("CREATE TABLE IF NOT EXISTS \"{safe_table}\" ({col_defs})"), [])
    .map_err(|e| format!("Tabelle konnte nicht vorbereitet werden: {e}"))?;

  let col_names = active_fields
    .iter()
    .map(|f| format!("\"{}\"", sanitize_ident(&f.name)))
    .collect::<Vec<_>>()
    .join(", ");
  let placeholders = vec!["?"; active_fields.len()].join(", ");
  let insert_sql = format!("INSERT INTO \"{safe_table}\" ({col_names}) VALUES ({placeholders})");

  let is_de = !locale.to_lowercase().starts_with("en");
  let mut rng = match seed {
    Some(s) => StdRng::seed_from_u64(s),
    None => StdRng::from_entropy(),
  };

  let tx = conn.transaction().map_err(|e| format!("Transaktion fehlgeschlagen: {e}"))?;
  {
    let mut stmt = tx.prepare(&insert_sql).map_err(|e| format!("Insert-Vorbereitung fehlgeschlagen: {e}"))?;
    for _ in 0..capped_rows {
      let params: Vec<SqlValue> = active_fields
        .iter()
        .map(|f| match generate_field_value(&mut rng, f, is_de) {
          Value::Null => SqlValue::Null,
          Value::Bool(b) => SqlValue::Integer(if b { 1 } else { 0 }),
          Value::Number(n) => {
            if let Some(i) = n.as_i64() {
              SqlValue::Integer(i)
            } else if let Some(fl) = n.as_f64() {
              SqlValue::Real(fl)
            } else {
              SqlValue::Text(n.to_string())
            }
          }
          Value::String(s) => SqlValue::Text(s),
          other => SqlValue::Text(other.to_string()),
        })
        .collect();
      stmt.execute(params_from_iter(params)).map_err(|e| format!("Insert fehlgeschlagen: {e}"))?;
    }
  }
  tx.commit().map_err(|e| format!("Commit fehlgeschlagen: {e}"))?;

  Ok(MockSeedResult {
    success: true,
    rows_inserted: capped_rows,
    duration_ms: started.elapsed().as_millis(),
    sqlite_path: db_path.to_string_lossy().to_string(),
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

#[tauri::command(async)]
pub fn sqlite_seed_mock_rows(
  app: AppHandle,
  project_id: String,
  table_name: String,
  fields: Vec<MockFieldSpec>,
  row_count: usize,
  locale: Option<String>,
) -> Result<MockSeedResult, String> {
  let projects_dir = resolve_projects_dir(&app)?;
  seed_mock_rows_in_dir(
    &projects_dir,
    &project_id,
    &table_name,
    &fields,
    row_count,
    locale.as_deref().unwrap_or("de"),
    None,
  )
}

#[cfg(test)]
mod tests {
  use super::*;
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
}
