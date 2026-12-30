use serde::Serialize;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlSafetyCheckResult {
  pub allowed: bool,
  pub requires_confirmation: bool,
  pub is_read_only_query: bool,
  pub reason: Option<String>,
}

fn strip_sql_comments_and_literals(sql: &str) -> (String, bool) {
  let bytes = sql.as_bytes();
  let mut out = String::with_capacity(sql.len());
  let mut i = 0;
  let mut saw_semicolon = false;
  let mut has_multiple_statements = false;

  while i < bytes.len() {
    let b = bytes[i];
    // Line comment: -- ...
    if b == b'-' && i + 1 < bytes.len() && bytes[i + 1] == b'-' {
      out.push(' ');
      i += 2;
      while i < bytes.len() && bytes[i] != b'\n' {
        i += 1;
      }
      continue;
    }
    // Block comment: /* ... */
    if b == b'/' && i + 1 < bytes.len() && bytes[i + 1] == b'*' {
      out.push(' ');
      i += 2;
      while i + 1 < bytes.len() && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
        i += 1;
      }
      i = (i + 2).min(bytes.len());
      continue;
    }
    // Single-quoted string literal: '...' (with '' escape)
    if b == b'\'' {
      if saw_semicolon {
        has_multiple_statements = true;
      }
      out.push(' ');
      i += 1;
      while i < bytes.len() {
        if bytes[i] == b'\'' {
          if i + 1 < bytes.len() && bytes[i + 1] == b'\'' {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    // Quoted identifier: "..." or `...`
    if b == b'"' || b == b'`' {
      if saw_semicolon {
        has_multiple_statements = true;
      }
      let quote = b;
      out.push_str(" IDENT ");
      i += 1;
      while i < bytes.len() {
        if bytes[i] == quote {
          if i + 1 < bytes.len() && bytes[i + 1] == quote {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if b == b';' {
      saw_semicolon = true;
      out.push(' ');
      i += 1;
      continue;
    }

    if !b.is_ascii_whitespace() && saw_semicolon {
      has_multiple_statements = true;
    }
    out.push(b as char);
    i += 1;
  }

  (out, has_multiple_statements)
}

pub fn evaluate_sql_safety(sql: &str, read_only: bool) -> SqlSafetyCheckResult {
  let trimmed = sql.trim();
  if trimmed.is_empty() {
    return SqlSafetyCheckResult {
      allowed: false,
      requires_confirmation: false,
      is_read_only_query: true,
      reason: Some("Leeres SQL-Statement.".to_string()),
    };
  }

  let (cleaned, has_multiple_statements) = strip_sql_comments_and_literals(trimmed);
  let tokens: Vec<String> = cleaned
    .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
    .filter(|t| !t.is_empty())
    .map(|t| t.to_ascii_uppercase())
    .collect();

  if tokens.is_empty() {
    return SqlSafetyCheckResult {
      allowed: false,
      requires_confirmation: false,
      is_read_only_query: true,
      reason: Some("Leeres SQL-Statement.".to_string()),
    };
  }

  const READ_START_KEYWORDS: &[&str] = &[
    "SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "PRAGMA", "WITH",
  ];
  const WRITE_KEYWORDS: &[&str] = &[
    "INSERT", "UPDATE", "DELETE", "DROP", "TRUNCATE", "ALTER", "CREATE", "REPLACE",
    "GRANT", "REVOKE", "EXEC", "EXECUTE", "MERGE", "CALL", "ATTACH", "DETACH",
    "VACUUM", "REINDEX", "COPY",
  ];

  let starts_read = READ_START_KEYWORDS.contains(&tokens[0].as_str());
  let contains_write = tokens.iter().any(|t| WRITE_KEYWORDS.contains(&t.as_str()));
  let is_read_only_query = starts_read && !contains_write && !has_multiple_statements;

  if read_only && !is_read_only_query {
    let reason = if has_multiple_statements {
      "Verbindung ist im Read-Only-Modus. Mehrere SQL-Anweisungen in einem Aufruf sind blockiert."
    } else {
      "Verbindung ist im Read-Only-Modus. Schreibende oder strukturelle SQL-Befehle sind blockiert."
    };
    return SqlSafetyCheckResult {
      allowed: false,
      requires_confirmation: false,
      is_read_only_query: false,
      reason: Some(reason.to_string()),
    };
  }

  if tokens.iter().any(|t| matches!(t.as_str(), "DROP" | "TRUNCATE" | "ALTER")) {
    return SqlSafetyCheckResult {
      allowed: true,
      requires_confirmation: true,
      is_read_only_query: false,
      reason: Some(
        "Destruktiver DDL-Befehl erkannt (DROP / TRUNCATE / ALTER). Bitte ausdrücklich bestätigen."
          .to_string(),
      ),
    };
  }

  let has_delete_or_update = tokens.iter().any(|t| matches!(t.as_str(), "DELETE" | "UPDATE"));
  let has_where = tokens.iter().any(|t| t == "WHERE");
  if has_delete_or_update && !has_where {
    return SqlSafetyCheckResult {
      allowed: true,
      requires_confirmation: true,
      is_read_only_query: false,
      reason: Some(
        "DELETE oder UPDATE ohne WHERE-Bedingung betrifft alle Zeilen. Bitte ausdrücklich bestätigen."
          .to_string(),
      ),
    };
  }

  SqlSafetyCheckResult {
    allowed: true,
    requires_confirmation: false,
    is_read_only_query,
    reason: None,
  }
}

#[tauri::command]
pub fn check_sql_safety(sql: String, read_only: bool) -> SqlSafetyCheckResult {
  evaluate_sql_safety(&sql, read_only)
}
