use super::*;
use crate::codegen::dbsp_schema::parse_dbsp_str;
use rusqlite::Connection;
use tempfile::tempdir;

#[test]
fn semantic_diff_preserves_renames_via_stable_ids_and_guards_destructive_drops() {
  let v1 = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p1",
    "name": "Shop",
    "data": {
      "tables": [
        {
          "id": "t_cust",
          "name": "Kunden",
          "fields": [
            { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f_name", "name": "Vorname", "type": "VARCHAR", "length": 80 },
            { "id": "f_old", "name": "AltFeld", "type": "TEXT" }
          ]
        }
      ]
    }
  }"#).unwrap();

  let v2 = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p1",
    "name": "Shop",
    "data": {
      "tables": [
        {
          "id": "t_cust",
          "name": "KundenStamm",
          "fields": [
            { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f_name", "name": "Rufname", "type": "VARCHAR", "length": 80 },
            { "id": "f_req", "name": "Steuernummer", "type": "VARCHAR", "allowNull": false, "isIndexed": true }
          ]
        }
      ]
    }
  }"#).unwrap();

  let diff = compute_semantic_diff(&v1, &v2);
  assert_eq!(diff.destructive_count, 1); // f_old dropped
  assert!(diff.changes.iter().any(|c| matches!(
    c,
    SchemaChange::RenameTable { old_name, new_name, .. }
    if old_name == "kunden" && new_name == "kunden_stamm"
  )));
  assert!(diff.changes.iter().any(|c| matches!(
    c,
    SchemaChange::RenameColumn { old_name, new_name, .. }
    if old_name == "vorname" && new_name == "rufname"
  )));
  assert!(diff.warnings.iter().any(|w| w.contains("PFLICHTFELD")));

  let safe_plan = generate_migration_plan(&v2, &diff, SqlDialect::Postgres, false, true).unwrap();
  assert!(safe_plan.blocked_destructive);
  assert!(safe_plan.up_sql.contains("ALTER TABLE \"kunden\" RENAME TO \"kunden_stamm\";"));
  assert!(safe_plan.up_sql.contains("ALTER TABLE \"kunden_stamm\" RENAME COLUMN \"vorname\" TO \"rufname\";"));
  assert!(safe_plan.up_sql.contains("-- BLOCKED (erfordert --allow-destructive): ALTER TABLE \"kunden_stamm\" DROP COLUMN \"alt_feld\";"));
  assert!(safe_plan.up_sql.contains("CREATE INDEX \"idx_kunden_stamm_steuernummer\""));

  let forced_plan = generate_migration_plan(&v2, &diff, SqlDialect::Postgres, true, true).unwrap();
  assert!(!forced_plan.blocked_destructive);
  assert!(forced_plan.up_sql.contains("\nALTER TABLE \"kunden_stamm\" DROP COLUMN \"alt_feld\";"));
}

#[test]
fn detects_drift_against_live_sqlite_database() {
  let dir = tempdir().unwrap();
  let db_path = dir.path().join("live.sqlite");
  let conn = Connection::open(&db_path).unwrap();
  conn
    .execute_batch(
      "CREATE TABLE kunden (id INTEGER PRIMARY KEY, extra_col TEXT);
       CREATE TABLE schatten_tabelle (id INTEGER PRIMARY KEY);",
    )
    .unwrap();
  drop(conn);

  let project = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_drift",
    "name": "DriftTest",
    "data": {
      "tables": [
        {
          "id": "t1",
          "name": "Kunden",
          "fields": [
            { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f2", "name": "email", "type": "VARCHAR" }
          ]
        },
        {
          "id": "t2",
          "name": "Rechnungen",
          "fields": [
            { "id": "f3", "name": "id", "type": "INTEGER", "isPrimaryKey": true }
          ]
        }
      ]
    }
  }"#).unwrap();

  let report = detect_sqlite_schema_drift(&project, &db_path).unwrap();
  assert!(!report.in_sync);
  assert!(report.items.iter().any(|i| i.kind == "missing_column" && i.column_name.as_deref() == Some("email")));
  assert!(report.items.iter().any(|i| i.kind == "extra_column" && i.column_name.as_deref() == Some("extra_col")));
  assert!(report.items.iter().any(|i| i.kind == "missing_table" && i.table_name == "rechnungen"));
  assert!(report.items.iter().any(|i| i.kind == "extra_table" && i.table_name == "schatten_tabelle"));
}

#[test]
fn detects_drift_from_postgres_mysql_mssql_information_schema_rows() {
  let project = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_pg",
    "name": "PgDrift",
    "data": {
      "tables": [
        {
          "id": "t1",
          "name": "Kunden",
          "fields": [
            { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f2", "name": "email", "type": "VARCHAR" }
          ]
        }
      ]
    }
  }"#).unwrap();

  assert!(build_information_schema_drift_query(SqlDialect::Postgres, "public").contains("information_schema.columns"));
  assert!(build_information_schema_drift_query(SqlDialect::Mysql, "app_db").contains("TABLE_SCHEMA = 'app_db'"));
  assert!(build_information_schema_drift_query(SqlDialect::Mssql, "dbo").contains("INFORMATION_SCHEMA.COLUMNS"));

  let rows = vec![
    ("kunden".to_string(), "id".to_string()),
    ("kunden".to_string(), "legacy_code".to_string()),
  ];
  let drift = detect_drift_from_information_schema_rows(&project, SqlDialect::Postgres, &rows);
  assert!(!drift.in_sync);
  assert!(drift.items.iter().any(|i| i.kind == "missing_column" && i.column_name.as_deref() == Some("email")));
  assert!(drift.items.iter().any(|i| i.kind == "extra_column" && i.column_name.as_deref() == Some("legacy_code")));
}

#[test]
fn sqlite_rollback_reverses_dependent_changes_and_preserves_rows() {
  let old = parse_dbsp_str(r#"{"id":"p","name":"Demo","data":{"tables":[
    {"id":"t","name":"clients","fields":[{"id":"a","name":"title","type":"TEXT","isUnique":true}]}
  ]}}"#).unwrap();
  let new = parse_dbsp_str(r#"{"id":"p","name":"Demo","data":{"tables":[
    {"id":"t","name":"customers","fields":[
      {"id":"a","name":"label","type":"TEXT","isIndexed":true},
      {"id":"b","name":"fee","type":"MONEY","isIndexed":true,"defaultValue":"1.23"}]},
    {"id":"u","name":"payments","fields":[{"id":"c","name":"amount","type":"CURRENCY"}]}
  ]}}"#).unwrap();
  let diff = compute_semantic_diff(&old, &new);
  let plan = generate_migration_plan(&new, &diff, SqlDialect::Sqlite, false, true).unwrap();
  let db = Connection::open_in_memory().unwrap();
  db.execute_batch("CREATE TABLE clients(title TEXT); CREATE UNIQUE INDEX idx_clients_title ON clients(title); INSERT INTO clients VALUES ('Müller'), ('Bauer');").unwrap();
  for _ in 0..2 {
    db.execute_batch(&plan.up_sql).unwrap();
    assert_eq!(db.query_row("SELECT SUM(fee) FROM customers", [], |r| r.get::<_, i64>(0)).unwrap(), 24600);
    assert_eq!(db.query_row("SELECT COUNT(*) FROM pragma_index_list('customers')", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
    db.execute_batch(&plan.down_sql).unwrap();
    assert_eq!(db.query_row("SELECT group_concat(title) FROM clients", [], |r| r.get::<_, String>(0)).unwrap(), "Müller,Bauer");
    assert_eq!(db.query_row("SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table','index')", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
    assert!(db.execute("INSERT INTO clients VALUES ('Bauer')", []).is_err());
  }
  // A conflicting index must permit transaction rollback without partial renames.
  db.execute_batch("CREATE INDEX idx_customers_fee ON clients(title)").unwrap();
  assert!(db.execute_batch(&plan.up_sql).is_err());
  db.execute_batch("ROLLBACK").unwrap();
  assert_eq!(db.query_row("SELECT COUNT(title) FROM clients", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
}

#[test]
fn sqlite_money_migration_scales_defaults_for_existing_and_new_tables() {
  let v1 = parse_dbsp_str(r#"{"id":"p","name":"Shop","data":{"tables":[
    {"id":"a","name":"orders","fields":[{"id":"id","name":"id","type":"INTEGER"}]}
  ]}}"#).unwrap();
  let v2 = parse_dbsp_str(r#"{"id":"p","name":"Shop","data":{"tables":[
    {"id":"a","name":"orders","fields":[{"id":"id","name":"id","type":"INTEGER"},
      {"id":"m","name":"price","type":"SMALLMONEY","scale":2,"defaultValue":12.34,"allowNull":false}]},
    {"id":"b","name":"fees","fields":[{"id":"f","name":"fee","type":"CURRENCY","defaultValue":"-0.0001"}]}
  ]}}"#).unwrap();
  let diff = compute_semantic_diff(&v1, &v2);
  let plan = generate_migration_plan(&v2, &diff, SqlDialect::Sqlite, false, true).unwrap();
  let dir = tempdir().unwrap();
  let path = dir.path().join("prices.sqlite");
  let db = Connection::open(&path).unwrap();
  db.execute_batch("CREATE TABLE orders(id INTEGER); INSERT INTO orders VALUES (1);").unwrap();
  db.execute_batch(&plan.up_sql).unwrap();
  assert!(detect_sqlite_schema_drift(&v2, &path).unwrap().in_sync);
  db.execute_batch("INSERT INTO fees DEFAULT VALUES").unwrap();
  assert_eq!(
    db.query_row("SELECT price, fee FROM orders, fees", [], |r| {
      Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
    })
    .unwrap(),
    (1234, -1)
  );
  assert!(db.execute_batch("UPDATE orders SET price = 1.23").is_err());
  db.execute_batch(&plan.down_sql).unwrap();
  db.execute_batch("ALTER TABLE orders ADD COLUMN price NUMERIC").unwrap();
  let report = detect_sqlite_schema_drift(&v2, &path).unwrap();
  assert!(report.items.iter().any(|item| item.kind == "money_scale"));
}

#[test]
fn migration_plan_is_100_percent_deterministic_and_uses_fixed_point_for_sqlite_currency() {
  let v1 = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_det",
    "name": "DetShop",
    "data": {
      "tables": [
        { "id": "t_a", "name": "Kunden", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] },
        { "id": "t_b", "name": "Alt", "fields": [{ "id": "f2", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] }
      ]
    }
  }"#).unwrap();

  let v2 = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_det",
    "name": "DetShop",
    "data": {
      "tables": [
        {
          "id": "t_a",
          "name": "Kunden",
          "fields": [
            { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f3", "name": "guthaben_eur", "type": "CURRENCY" },
            { "id": "f4", "name": "rabatt_pct", "type": "DECIMAL" }
          ]
        },
        {
          "id": "t_c",
          "name": "Bestellungen",
          "fields": [
            { "id": "f5", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f6", "name": "kunde_id", "type": "INTEGER", "isIndexed": true },
            { "id": "f7", "name": "betrag", "type": "CURRENCY" }
          ]
        }
      ],
      "relationships": [
        { "id": "r1", "fromTableId": "t_a", "fromFieldId": "f1", "toTableId": "t_c", "toFieldId": "f6", "type": "1:N" }
      ]
    }
  }"#).unwrap();

  let baseline_diff = compute_semantic_diff(&v1, &v2);
  let baseline_plan = generate_migration_plan(&v2, &baseline_diff, SqlDialect::Sqlite, false, true).unwrap();

  assert!(baseline_plan.up_sql.contains("\"guthaben_eur\" INTEGER /* scale=4 */"));
  assert!(baseline_plan.up_sql.contains("\"rabatt_pct\" NUMERIC"));
  assert!(baseline_plan.up_sql.contains("\"betrag\" INTEGER /* scale=4 */"));
  assert!(!baseline_plan.up_sql.contains("REAL"));

  // B4: 50 consecutive runs must produce byte-identical up_sql & down_sql
  for _ in 0..50 {
    let d = compute_semantic_diff(&v1, &v2);
    let p = generate_migration_plan(&v2, &d, SqlDialect::Sqlite, false, true).unwrap();
    assert_eq!(p.up_sql, baseline_plan.up_sql);
    assert_eq!(p.down_sql, baseline_plan.down_sql);
  }
}

#[test]
fn composite_primary_key_executes_on_live_sqlite_and_dialects_match_syntax() {
  let v2 = parse_dbsp_str(r#"{
    "formatVersion":"2.0", "id":"p1", "name":"Mitglieder",
    "data":{"tables":[{"id":"t_join","name":"MitgliedGruppe","fields":[
      {"id":"f1","name":"mitglied_id","type":"INTEGER","isPrimaryKey":true},
      {"id":"f2","name":"gruppe_id","type":"INTEGER","isPrimaryKey":true},
      {"id":"f3","name":"rolle","type":"VARCHAR"}
    ]}]}
  }"#).unwrap();
  let mut empty = v2.clone();
  empty.data.tables.clear();
  let diff = compute_semantic_diff(&empty, &v2);

  // SQLite: composite PK must execute cleanly on a live SQLite connection
  let sqlite_plan = generate_migration_plan(&v2, &diff, SqlDialect::Sqlite, false, false).unwrap();
  assert!(sqlite_plan.up_sql.contains("PRIMARY KEY (\"mitglied_id\", \"gruppe_id\")"));
  assert_eq!(sqlite_plan.up_sql.matches("PRIMARY KEY").count(), 1);
  let conn = Connection::open_in_memory().unwrap();
  conn.execute_batch(&sqlite_plan.up_sql).unwrap();
  conn.execute_batch("INSERT INTO mitglied_gruppe (mitglied_id, gruppe_id) VALUES (1,1), (1,2)").unwrap();
  assert!(conn.execute_batch("INSERT INTO mitglied_gruppe (mitglied_id, gruppe_id) VALUES (1,1)").is_err());
  conn.execute_batch(&sqlite_plan.down_sql).unwrap();
  let remaining: i64 = conn.query_row(
    "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='mitglied_gruppe'",
    [], |row| row.get(0),
  ).unwrap();
  assert_eq!(remaining, 0);

  let pg = generate_migration_plan(&v2, &diff, SqlDialect::Postgres, false, false).unwrap();
  assert!(pg.up_sql.contains(r#"PRIMARY KEY ("mitglied_id", "gruppe_id")"#));
  assert!(pg.down_sql.contains(r#"DROP TABLE IF EXISTS "mitglied_gruppe""#));

  // MySQL / MariaDB: must use START TRANSACTION; and backtick composite PK
  let mysql_plan = generate_migration_plan(&v2, &diff, SqlDialect::Mysql, false, false).unwrap();
  assert!(mysql_plan.up_sql.contains("START TRANSACTION;"));
  assert!(mysql_plan.down_sql.contains("START TRANSACTION;"));
  assert!(!mysql_plan.up_sql.contains("BEGIN TRANSACTION;"));
  assert!(mysql_plan.up_sql.contains("PRIMARY KEY (`mitglied_id`, `gruppe_id`)"));

  // MSSQL: ADD column must omit COLUMN keyword
  let mut v3 = v2.clone();
  let mut added = v2.data.tables[0].fields[2].clone();
  added.id = "f4".into();
  added.name = "notiz".into();
  v3.data.tables[0].fields.push(added);
  let add_diff = compute_semantic_diff(&v2, &v3);
  let mssql_plan = generate_migration_plan(&v3, &add_diff, SqlDialect::Mssql, false, false).unwrap();
  assert!(mssql_plan.up_sql.contains("ALTER TABLE [mitglied_gruppe] ADD [notiz]"));
  assert!(!mssql_plan.up_sql.contains("ADD COLUMN"));
}
