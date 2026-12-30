use super::dbsp_schema::DbspField;
use serde_json::Value;

pub fn scale(field: &DbspField) -> Option<u32> {
  match field.field_type.trim().to_ascii_uppercase().as_str() {
    "CURRENCY" | "MONEY" | "SMALLMONEY" => Some(field.scale.unwrap_or(4)),
    _ => None,
  }
}

// Parse the decimal digits directly. Never multiply a floating-point amount.
pub(super) fn units(raw: &str, scale: u32) -> Option<i64> {
  let raw = raw.trim();
  let unsigned = raw.strip_prefix(['-', '+']).unwrap_or(raw);
  let (whole, fraction) = unsigned.split_once('.').unwrap_or((unsigned, ""));
  if whole.is_empty() || !whole.bytes().chain(fraction.bytes()).all(|b| b.is_ascii_digit()) {
    return None;
  }
  let fraction = fraction.trim_end_matches('0');
  if fraction.len() > scale as usize {
    return None;
  }
  let sign = if raw.starts_with('-') { "-" } else { "" };
  format!("{sign}{whole}{fraction:0<width$}", width = scale as usize).parse().ok()
}

pub fn declaration(quoted: &str, scale: u32) -> String {
  format!("{quoted} INTEGER /* scale={scale} */")
}

// Shared by the initial schema, CREATE TABLE and ALTER TABLE ADD COLUMN.
pub fn column(field: &DbspField, quoted: &str, scale: u32) -> Result<String, String> {
  if scale > 18 || field.is_auto_increment.unwrap_or(false) {
    return Err(format!("{quoted}: Geldbeträge erfordern Skala 0–18 ohne AUTOINCREMENT."));
  }
  let required = if field.is_primary_key.unwrap_or(false) {
    " PRIMARY KEY NOT NULL"
  } else if field.allow_null == Some(false) {
    " NOT NULL"
  } else {
    ""
  };
  let default = match &field.default_value {
    None | Some(Value::Null) => String::new(),
    Some(Value::String(s)) if s.is_empty() => String::new(),
    Some(value) => {
      let raw = value.as_str().map(str::to_owned).unwrap_or_else(|| value.to_string());
      let amount = units(&raw, scale).ok_or_else(|| {
        format!("{quoted}: Standardwert nicht exakt als i64 mit Skala {scale} darstellbar.")
      })?;
      format!(" DEFAULT {amount}")
    }
  };
  let sql = declaration(quoted, scale);
  Ok(format!("{sql}{required}{default} CHECK ({quoted} IS NULL OR typeof({quoted}) = 'integer')"))
}

// Convert only at the API boundary. Integer division and remainder also work for i64::MIN.
pub fn projection(name: &str, scale: u32) -> String {
  if scale == 0 {
    return format!("CAST({name} AS TEXT) AS {name}");
  }
  let factor = 10_i64.pow(scale);
  format!("CASE WHEN {name} IS NOT NULL THEN printf('%s%d.%0{scale}d', CASE WHEN {name} < 0 THEN '-' ELSE '' END, abs({name} / {factor}), abs({name} % {factor})) END AS {name}")
}
