const RESERVED_IDENTIFIERS: &[&str] = &[
  // SQL reserved keywords
  "select", "from", "where", "order", "group", "having", "limit", "offset", "join", "inner", "left", "right",
  "outer", "on", "as", "and", "or", "not", "in", "is", "null", "true", "false", "table", "column", "index",
  "view", "trigger", "create", "alter", "drop", "insert", "into", "values", "update", "set", "delete",
  "primary", "foreign", "key", "references", "constraint", "check", "default", "unique", "distinct", "union",
  "case", "when", "then", "else", "end", "user", "role", "grant", "revoke", "begin", "commit", "rollback",
  // Programming language keywords (C#, TypeScript, Python, PHP)
  "class", "interface", "struct", "enum", "namespace", "function", "def", "return", "import", "export",
  "public", "private", "protected", "static", "void", "const", "let", "var", "new", "this", "super",
  "switch", "break", "continue", "for", "while", "do", "try", "catch", "finally", "throw", "async", "await",
  "yield", "lambda", "pass", "with", "global", "nonlocal", "typeof", "instanceof", "package",
];

fn is_reserved_identifier(name: &str) -> bool {
  RESERVED_IDENTIFIERS.contains(&name)
}

fn transliterate_german(input: &str) -> String {
  let mut out = String::with_capacity(input.len());
  for ch in input.chars() {
    match ch {
      'Ä' => out.push_str("Ae"),
      'Ö' => out.push_str("Oe"),
      'Ü' => out.push_str("Ue"),
      'ä' => out.push_str("ae"),
      'ö' => out.push_str("oe"),
      'ü' => out.push_str("ue"),
      'ß' => out.push_str("ss"),
      other => out.push(other),
    }
  }
  out
}

pub fn to_clean_snake(input: &str, fallback_prefix: &str) -> String {
  let transliterated = transliterate_german(input);
  let trimmed = transliterated.trim();
  if trimmed.is_empty() {
    return fallback_prefix.to_string();
  }

  let chars: Vec<char> = trimmed.chars().collect();
  let mut with_boundaries = String::with_capacity(chars.len() + 8);
  for i in 0..chars.len() {
    let ch = chars[i];
    if i > 0 && ch.is_ascii_uppercase() {
      let prev = chars[i - 1];
      let next_is_lower = chars.get(i + 1).is_some_and(|c| c.is_ascii_lowercase());
      if prev.is_ascii_lowercase()
        || prev.is_ascii_digit()
        || (prev.is_ascii_uppercase() && next_is_lower)
      {
        with_boundaries.push('_');
      }
    }
    with_boundaries.push(ch);
  }

  let mut out = String::with_capacity(with_boundaries.len());
  for ch in with_boundaries.chars() {
    if ch.is_ascii_alphanumeric() {
      out.push(ch.to_ascii_lowercase());
    } else if !out.ends_with('_') {
      out.push('_');
    }
  }
  let cleaned = out.trim_matches('_').to_string();
  if cleaned.is_empty() {
    return fallback_prefix.to_string();
  }
  if cleaned.chars().next().is_some_and(|c| c.is_ascii_digit()) || is_reserved_identifier(&cleaned) {
    format!("{fallback_prefix}_{cleaned}")
  } else {
    cleaned
  }
}

pub(super) fn to_snake(input: &str) -> String {
  to_clean_snake(input, "tbl")
}

pub(super) fn to_col_snake(input: &str) -> String {
  to_clean_snake(input, "col")
}

pub(super) fn to_pascal(input: &str) -> String {
  to_snake(input)
    .split('_')
    .filter(|s| !s.is_empty())
    .map(|part| {
      let mut chars = part.chars();
      match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
      }
    })
    .collect()
}
