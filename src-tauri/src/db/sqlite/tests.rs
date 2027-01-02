use super::*;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

fn tables(ids: &[i64]) -> Vec<SyncTablePayload> {
  serde_json::from_value(json!([{
    "name": "customers",
    "fields": [{"name": "id", "type": "INT", "isPrimaryKey": true}],
    "data": ids.iter().map(|id| json!({"id": id})).collect::<Vec<_>>()
  }]))
  .unwrap()
}

fn first(path: &Path) -> i64 {
  Connection::open(path)
    .unwrap()
    .query_row("SELECT id FROM customers", [], |r| r.get(0))
    .unwrap()
}

#[test]
fn strict_export_preserves_blob_and_any() {
  let dir = tempfile::tempdir().unwrap();
  let path = dir.path().join("typed.db");
  let input = serde_json::from_value(json!([{
    "name":"typed", "sqliteStrict":true,
    "fields":[{"name":"id","type":"INTEGER","isPrimaryKey":true,"isAutoIncrement":true},
              {"name":"raw","type":"BLOB"},{"name":"code","type":"ANY"}],
    "data":[{"id":1,"raw":[0,128,255],"code":"0007"}]
  }]))
  .unwrap();
  sqlite_export_to_file(path.to_string_lossy().into_owned(), input).unwrap();
  let db = Connection::open(path).unwrap();
  let row: (String, String) = db
    .query_row("SELECT hex(raw),code FROM typed", [], |r| Ok((r.get(0)?, r.get(1)?)))
    .unwrap();
  assert_eq!(row, ("0080FF".into(), "0007".into()));
  assert!(db.execute("INSERT INTO typed(raw) VALUES ('text')", []).is_err());
}

#[test]
fn export_preserves_old_file_on_errors_locks_and_journals() {
  let dir = tempfile::tempdir().unwrap();
  let path = dir.path().join("export.db");
  let export = |ids: &[i64]| sqlite_export_to_file(path.to_string_lossy().into_owned(), tables(ids));
  export(&[3]).unwrap();
  let original = fs::read(&path).unwrap();
  assert!(export(&[7, 7]).is_err());
  assert_eq!(fs::read(&path).unwrap(), original);
  let lock = Connection::open(&path).unwrap();
  lock.execute_batch("BEGIN EXCLUSIVE").unwrap();
  assert!(export(&[4]).is_err());
  drop(lock);
  for suffix in ["-wal", "-shm", "-journal"] {
    let sidecar = dir.path().join(format!("export.db{suffix}"));
    fs::write(&sidecar, b"sentinel").unwrap();
    assert!(export(&[4]).is_err());
    assert_eq!(fs::read(&sidecar).unwrap(), b"sentinel");
    fs::remove_file(sidecar).unwrap();
  }
  assert_eq!(fs::read(&path).unwrap(), original);
  assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
  export(&[5]).unwrap();
  assert_eq!(first(&path), 5);
}

#[test]
fn same_name_and_rename_keep_separate_databases() {
  let dir = tempfile::tempdir().unwrap();
  let sync = |id, name, n| sync::sync_project(dir.path(), id, name, None, tables(&[n])).unwrap();
  let a = sync("A", "Firma", 1);
  let b = sync("a", "Firma", 2);
  assert_eq!(a, sync("A", "Renamed", 3));
  assert_eq!(first(Path::new(&a)), 3);
  assert_eq!(first(Path::new(&b)), 2);
  assert!(project_path(dir.path(), " ").is_err());
}

#[test]
fn legacy_copy_needs_decision_and_retries_without_mutating_source() {
  let dir = tempfile::tempdir().unwrap();
  let root = dir.path();
  let old = root.join("Firma.sqlite");
  Connection::open(&old)
    .unwrap()
    .execute_batch("CREATE TABLE extra(v); INSERT INTO extra VALUES (42)")
    .unwrap();
  let original = fs::read(&old).unwrap();
  let sync = |choice, ids: &[i64]| sync::sync_project(root, "A", "Firma", choice, tables(ids));
  assert!(sync(None, &[1]).unwrap_err().starts_with("LEGACY_SQLITE:"));
  assert!(sync(Some(true), &[1, 1]).is_err());
  assert!(!project_path(root, "A").unwrap().exists());
  let path = sync(Some(true), &[2]).unwrap();
  assert_eq!(path, sync(None, &[3]).unwrap());
  let conn = Connection::open(path).unwrap();
  assert_eq!(conn.query_row("SELECT v FROM extra", [], |r| r.get::<_, i64>(0)).unwrap(), 42);
  let other = sync::sync_project(root, "B", "Firma", Some(false), tables(&[4])).unwrap();
  assert!(Connection::open(other).unwrap().prepare("SELECT * FROM extra").is_err());
  assert_eq!(fs::read(old).unwrap(), original);
}

#[test]
fn execute_project_sql_runs_cte_having_and_limit_on_10k_rows() {
  let dir = tempfile::tempdir().unwrap();
  let rows: Vec<Value> = (1..=10_000)
    .map(|i| json!({ "id": i, "gruppe": format!("G{}", i % 10), "betrag": (i % 100) as i64 }))
    .collect();
  let payload: Vec<SyncTablePayload> = serde_json::from_value(json!([{
    "name": "umsatz",
    "fields": [
      { "name": "id", "type": "INTEGER", "isPrimaryKey": true },
      { "name": "gruppe", "type": "VARCHAR" },
      { "name": "betrag", "type": "INTEGER" }
    ],
    "data": rows
  }]))
  .unwrap();

  sync::sync_project(dir.path(), "perf_proj", "Perf", Some(false), payload).unwrap();

  let res = execute_project_sql_in_dir(
    dir.path(),
    "perf_proj",
    "WITH basis AS (SELECT gruppe, betrag FROM \"umsatz\" WHERE betrag >= 50) \
     SELECT gruppe, COUNT(*) AS cnt, SUM(betrag) AS total FROM basis GROUP BY gruppe HAVING SUM(betrag) > 0 ORDER BY total DESC LIMIT 3",
    Some(100),
  )
  .unwrap();

  assert_eq!(res.rows.len(), 3);
  assert_eq!(res.columns, vec!["gruppe", "cnt", "total"]);
  assert!(execute_project_sql_in_dir(dir.path(), "perf_proj", "DELETE FROM \"umsatz\"", None).is_err());
}

#[test]
fn ipc_sqlite_restricts_secondary_files_without_breaking_crud() {
  let tmp = tempfile::tempdir().unwrap();
  let db = tmp.path().join("allowed.sqlite").to_string_lossy().to_string();
  let other = tmp.path().join("other.sqlite");
  let query = |sql: &str| sqlite_execute_query(db.clone(), sql.into(), None);
  query("CREATE TABLE t(id INTEGER PRIMARY KEY)").unwrap();
  query("INSERT INTO t VALUES (7)").unwrap();
  assert_eq!(query("SELECT id FROM t").unwrap().rows[0]["id"], 7);
  assert_eq!(query("PRAGMA table_info(t)").unwrap().rows.len(), 1);
  assert!(query("PRAGMA writable_schema=ON").is_err());
  for sql in ["/* comment */ ATTACH DATABASE ? AS other", "VACUUM INTO ?"] {
    assert!(sqlite_execute_query(db.clone(), sql.into(), Some(vec![json!(other)])).is_err(), "{sql}");
    assert!(!other.exists());
  }
}

#[test]
fn t25_reference_data_fidelity_and_idempotent_retry_after_abort() {
  let dir = tempfile::tempdir().unwrap();
  let make_payload = |duplicate_pk: bool| -> Vec<SyncTablePayload> {
    let mut rows = vec![
      json!({
        "id": 1,
        "code": "00123",
        "label": "Müller & Söhne — 100€",
        "note": "",
        "optional_tag": null,
        "leap_date": "2028-02-29",
        "amount_text": "149.9000"
      }),
      json!({
        "id": 2,
        "code": "00000",
        "label": "Österreich / Äpfel / ß",
        "note": "non-empty",
        "optional_tag": "ok",
        "leap_date": "2024-02-29",
        "amount_text": "-0.0001"
      }),
    ];
    if duplicate_pk {
      rows.push(json!({
        "id": 1,
        "code": "DUP",
        "label": "Should rollback",
        "note": "",
        "optional_tag": null,
        "leap_date": "2028-02-29",
        "amount_text": "0.0000"
      }));
    }
    serde_json::from_value(json!([{
      "name": "ref_records",
      "fields": [
        { "name": "id", "type": "INTEGER", "isPrimaryKey": true },
        { "name": "code", "type": "VARCHAR" },
        { "name": "label", "type": "TEXT" },
        { "name": "note", "type": "TEXT" },
        { "name": "optional_tag", "type": "TEXT" },
        { "name": "leap_date", "type": "DATE" },
        { "name": "amount_text", "type": "TEXT" }
      ],
      "data": rows
    }]))
    .unwrap()
  };

  let db_path = sync::sync_project(dir.path(), "t25-ref", "RefTest", Some(false), make_payload(false)).unwrap();

  // Independent read-back verifies exact preservation of leading zeros, NULL vs "", umlauts, leap date, decimals
  let conn = Connection::open(&db_path).unwrap();
  let row1: (String, String, String, String, String, String, String) = conn
    .query_row(
      "SELECT code, label, note, typeof(note), typeof(optional_tag), leap_date, amount_text FROM ref_records WHERE id = 1",
      [],
      |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)),
    )
    .unwrap();
  assert_eq!(row1.0, "00123");
  assert_eq!(row1.1, "Müller & Söhne — 100€");
  assert_eq!(row1.2, "");
  assert_eq!(row1.3, "text");
  assert_eq!(row1.4, "null");
  assert_eq!(row1.5, "2028-02-29");
  assert_eq!(row1.6, "149.9000");

  // Aborted / failed import mid-batch (duplicate PK) must roll back completely without corrupting existing rows
  assert!(sync::sync_project(dir.path(), "t25-ref", "RefTest", Some(false), make_payload(true)).is_err());
  let count_after_abort: i64 = conn
    .query_row("SELECT COUNT(*) FROM ref_records", [], |r| r.get(0))
    .unwrap();
  assert_eq!(count_after_abort, 2);

  // Repeated valid sync must remain idempotent with zero duplicates
  sync::sync_project(dir.path(), "t25-ref", "RefTest", Some(false), make_payload(false)).unwrap();
  sync::sync_project(dir.path(), "t25-ref", "RefTest", Some(false), make_payload(false)).unwrap();
  let count_after_retry: i64 = conn
    .query_row("SELECT COUNT(*) FROM ref_records", [], |r| r.get(0))
    .unwrap();
  assert_eq!(count_after_retry, 2);
}

#[test]
fn s1_sqlite_sync_preserves_exact_currency_and_decimal_as_text_not_float() {
  let dir = tempfile::tempdir().unwrap();
  let payload: Vec<SyncTablePayload> = serde_json::from_value(json!([{
    "name": "ledger",
    "fields": [
      { "name": "id", "type": "INTEGER", "isPrimaryKey": true },
      { "name": "betrag_curr", "type": "CURRENCY" },
      { "name": "betrag_dec", "type": "DECIMAL" },
      { "name": "betrag_money", "type": "MONEY" }
    ],
    "data": [{
      "id": 1,
      "betrag_curr": "99999999999999.9999",
      "betrag_dec": "-0.0001",
      "betrag_money": "149.9000"
    }]
  }]))
  .unwrap();

  let db_path = sync::sync_project(dir.path(), "s1-money", "Ledger", Some(false), payload).unwrap();
  let conn = Connection::open(&db_path).unwrap();
  let row: (String, String, String, String) = conn
    .query_row(
      "SELECT betrag_curr, betrag_dec, betrag_money, typeof(betrag_curr) FROM ledger WHERE id = 1",
      [],
      |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    )
    .unwrap();
  assert_eq!(row.0, "99999999999999.9999");
  assert_eq!(row.1, "-0.0001");
  assert_eq!(row.2, "149.9000");
  assert_eq!(row.3, "text");
}
