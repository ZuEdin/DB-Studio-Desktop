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

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn t18_property_money_units_roundtrip_and_no_implicit_rounding() {
    let mut state: u64 = 0x2027_0102_u64;
    let mut next_u64 = || -> u64 {
      state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
      state
    };

    for _ in 0..400 {
      let scale = (next_u64() % 7) as u32; // scales 0..=6
      let factor = 10_i64.pow(scale);
      let neg = (next_u64() & 1) == 1;
      let whole = (next_u64() % 9_999_999_999) as i64;
      let frac = if scale == 0 { 0 } else { (next_u64() % (factor as u64)) as i64 };
      let expected = whole.checked_mul(factor).and_then(|v| v.checked_add(frac)).unwrap();
      let signed = if neg { -expected } else { expected };

      let raw = if scale == 0 {
        format!("{}{whole}", if neg { "-" } else { "" })
      } else {
        format!("{}{whole}.{frac:0width$}", if neg { "-" } else { "" }, width = scale as usize)
      };

      assert_eq!(units(&raw, scale), Some(signed), "raw={raw} scale={scale}");

      // Adding one extra non-zero fractional digit must NEVER silently round
      let too_precise = if scale == 0 {
        format!("{raw}.1")
      } else {
        format!("{raw}1")
      };
      assert_eq!(units(&too_precise, scale), None, "must reject extra precision: {too_precise} scale={scale}");

      // SQL projection must be generated cleanly for every scale
      let proj = projection("\"amount\"", scale);
      assert!(proj.contains("AS \"amount\""));
    }

    // Overflow beyond i64 must return None
    assert_eq!(units("99999999999999999999.0000", 4), None);
    assert_eq!(units("-99999999999999999999.0000", 4), None);
    // Empty and non-digit inputs must return None (kills || -> && mutant)
    assert_eq!(units("", 4), None);
    assert_eq!(units("   ", 4), None);
    assert_eq!(units(".50", 4), None);
    assert_eq!(units("12a.34", 4), None);
  }

  #[test]
  fn t17_money_column_boundary_guards_kill_all_mutants() {
    let base_field = |auto_inc: bool, default_val: Option<Value>| DbspField {
      id: "f1".into(),
      name: "betrag".into(),
      field_type: "CURRENCY".into(),
      length: None,
      precision: None,
      scale: Some(4),
      is_primary_key: Some(false),
      is_auto_increment: Some(auto_inc),
      allow_null: Some(true),
      is_unique: None,
      default_value: default_val,
      caption: None,
      is_indexed: None,
    };

    // Boundary scale=18 allowed, scale=19 rejected (kills > -> == and > -> >=)
    assert!(column(&base_field(false, None), "\"betrag\"", 18).is_ok());
    assert!(column(&base_field(false, None), "\"betrag\"", 19).is_err());

    // Auto-increment money rejected even with valid scale (kills || -> &&)
    assert!(column(&base_field(true, None), "\"betrag\"", 4).is_err());

    // Empty string default produces no DEFAULT clause (kills s.is_empty() -> false)
    let sql_empty_def = column(&base_field(false, Some(Value::String(String::new()))), "\"betrag\"", 4).unwrap();
    assert!(!sql_empty_def.contains("DEFAULT"), "Empty default string must not emit DEFAULT: {sql_empty_def}");

    // Non-empty default emits scaled DEFAULT value
    let sql_def = column(&base_field(false, Some(Value::String("12.50".into()))), "\"betrag\"", 4).unwrap();
    assert!(sql_def.contains("DEFAULT 125000"), "Expected scaled default: {sql_def}");
  }
}
