use super::evaluate_sql_safety;

#[test]
fn read_only_blocks_newline_tab_comment_and_multi_statement_bypasses() {
  for sql in [
    "DELETE\nFROM kunden WHERE id = 1",
    "DROP\tTABLE kunden",
    "WITH d AS (DELETE/*comment*/FROM kunden RETURNING *) SELECT * FROM d",
    "SELECT 1; DROP TABLE kunden",
    "SELECT 1; UPDATE kunden SET aktiv = 0 WHERE id = 1",
    "EXEC sp_executesql N'DROP TABLE kunden'",
  ] {
    let res = evaluate_sql_safety(sql, true);
    assert!(!res.allowed, "Expected read-only block for: {sql}");
    assert!(!res.is_read_only_query);
  }
}

#[test]
fn read_only_allows_clean_select_even_with_keyword_in_string_or_identifier() {
  let res = evaluate_sql_safety(
    "SELECT \"delete_flag\", 'DROP TABLE safe literal' AS note FROM \"kunden\" WHERE status = 'UPDATE';",
    true,
  );
  assert!(res.allowed);
  assert!(res.is_read_only_query);
  assert!(!res.requires_confirmation);
}

#[test]
fn destructive_checks_detect_multiline_drop_and_unfiltered_delete() {
  let drop_res = evaluate_sql_safety("DROP\nTABLE kunden", false);
  assert!(drop_res.allowed);
  assert!(drop_res.requires_confirmation);

  let del_res = evaluate_sql_safety("DELETE\nFROM kunden", false);
  assert!(del_res.allowed);
  assert!(del_res.requires_confirmation);

  let safe_del = evaluate_sql_safety("DELETE\nFROM kunden\nWHERE\nid = 5", false);
  assert!(safe_del.allowed);
  assert!(!safe_del.requires_confirmation);
}
