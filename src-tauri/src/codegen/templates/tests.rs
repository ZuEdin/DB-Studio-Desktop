use super::stacks::generate_schema_sql;
use super::*;
use crate::codegen::dbsp_schema::{parse_dbsp_str, validate_dbsp_project};
use crate::codegen::writer::write_project_tree_core;
use tempfile::tempdir;

const SAMPLE_DBSP: &str = r#"{
  "id": "proj_verein",
  "name": "Vereinsverwaltung",
  "data": {
    "tables": [
      {
        "id": "t_mitglieder",
        "name": "Mitglieder",
        "fields": [
          { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true, "isAutoIncrement": true },
          { "id": "f_name", "name": "nachname", "type": "VARCHAR", "allowNull": false }
        ]
      },
      {
        "id": "t_beitraege",
        "name": "Mitgliedsbeitraege",
        "fields": [
          { "id": "fb_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true, "isAutoIncrement": true },
          { "id": "fb_mid", "name": "mitglied_id", "type": "INTEGER", "allowNull": false },
          { "id": "fb_eur", "name": "bezahlt_eur", "type": "CURRENCY" }
        ]
      }
    ],
    "relationships": [
      {
        "id": "r1",
        "fromTableId": "t_mitglieder",
        "fromFieldId": "f_id",
        "toTableId": "t_beitraege",
        "toFieldId": "fb_mid",
        "type": "1:N"
      }
    ],
    "queries": [
      { "id": "q_mt1", "name": "Monatsarchiv", "type": "MAKE_TABLE", "targetTableName": "Archiv_2026" }
    ],
    "backendConfig": { "projectName": "Vereinsverwaltung", "language": "python", "port": 8000 }
  }
}"#;

#[test]
fn sqlite_money_sum_and_api_projection_are_exact() {
  let project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
  let db = rusqlite::Connection::open_in_memory().unwrap();
  db.execute_batch(&generate_schema_sql(&project).unwrap()).unwrap();
  db.execute("INSERT INTO mitglieder(id, nachname) VALUES (1, 'Muster')", []).unwrap();
  let insert = "INSERT INTO mitgliedsbeitraege(mitglied_id, bezahlt_eur) VALUES (1, ?1)";
  for value in [1000, 2000, -1, 1] {
    db.execute(insert, [value]).unwrap();
  }
  let sum: i64 = db.query_row("SELECT SUM(bezahlt_eur) FROM mitgliedsbeitraege", [], |r| r.get(0)).unwrap();
  assert_eq!(sum, 3000);
  assert!(db.execute(insert, [1.25]).is_err());
  assert!(db.execute(insert, ["9223372036854775808"]).is_err());
  db.execute(insert, [i64::MIN]).unwrap();
  db.execute(insert, [i64::MAX]).unwrap();
  db.execute(insert, [None::<i64>]).unwrap();
  let columns = select_columns(&project.data.tables[1]);
  let query = format!("SELECT {columns} FROM mitgliedsbeitraege ORDER BY id");
  let mut stmt = db.prepare(&query).unwrap();
  let rows = stmt
    .query_map([], |r| r.get::<_, Option<String>>("bezahlt_eur"))
    .unwrap()
    .collect::<Result<Vec<_>, _>>()
    .unwrap();
  assert_eq!(
    rows.iter().map(Option::as_deref).collect::<Vec<_>>(),
    [
      Some("0.1000"),
      Some("0.2000"),
      Some("-0.0001"),
      Some("0.0001"),
      Some("-922337203685477.5808"),
      Some("922337203685477.5807"),
      None,
    ]
  );
}

#[test]
fn money_defaults_are_scaled_or_rejected_without_rounding() {
  let mut project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
  for (raw, expected) in [
    ("-12.340", Some(-1234)),
    ("0.001", None),
    ("92233720368547758.07", Some(i64::MAX)),
    ("92233720368547758.08", None),
  ] {
    let f = &mut project.data.tables[1].fields[2];
    f.field_type = "money".into();
    f.scale = Some(2);
    f.default_value = Some(raw.into());
    let sql = generate_schema_sql(&project);
    match expected {
      Some(n) => assert!(sql.unwrap().contains(&format!("DEFAULT {n} CHECK"))),
      None => assert!(sql.is_err()),
    }
  }
}

#[test]
fn validates_dbsp_and_generates_all_four_stacks_with_sha256_skip() {
  let project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
  let report = validate_dbsp_project(&project);
  assert!(report.valid, "Expected valid DBSP, got issues: {:?}", report.issues);
  assert_eq!(report.table_count, 2);
  assert_eq!(report.relationship_count, 1);

  for stack in [
    StackTarget::PythonReact,
    StackTarget::LaravelReact,
    StackTarget::DotnetReact,
    StackTarget::NodeAngular,
    StackTarget::NodeVue,
  ] {
    let dir = tempdir().unwrap();
    let files = generate_stack_files(&project, stack).unwrap();
    assert!(files.iter().any(|f| f.path == "database/schema.sql"));
    assert!(files.iter().any(|f| f.path == ".env.example"));
    assert!(files
      .iter()
      .any(|f| f.ownership == crate::codegen::writer::FileOwnership::CustomScaffold));

    // First write: all files written
    let first = write_project_tree_core(dir.path(), &files, false).unwrap();
    assert_eq!(first.written_files, files.len());
    assert_eq!(first.skipped_unchanged, 0);

    // Second write: 100% deterministic SHA-256 skip + CustomScaffold preservation
    let second = write_project_tree_core(dir.path(), &files, false).unwrap();
    assert_eq!(second.written_files, 0);
    assert_eq!(second.skipped_unchanged + second.preserved_custom_files, files.len());
    assert!(second.preserved_custom_files >= 2);
  }
}

#[test]
fn clean_snake_matches_frontend_clean_code_naming_rules() {
  assert_eq!(to_clean_snake("KundenÜbersicht", "tbl"), "kunden_uebersicht");
  assert_eq!(to_clean_snake("Straße & Hausnr.", "col"), "strasse_hausnr");
  assert_eq!(to_clean_snake("HTTPResponse", "col"), "http_response");
  assert_eq!(to_clean_snake("123Kunden", "tbl"), "tbl_123_kunden");
  assert_eq!(to_clean_snake("Select", "col"), "col_select");
  assert_eq!(to_clean_snake("Order", "tbl"), "tbl_order");
  assert_eq!(to_clean_snake("class", "col"), "col_class");
  assert_eq!(to_clean_snake("return", "col"), "col_return");
}

#[test]
fn make_table_client_matches_the_compiled_contract() {
  let mut input: serde_json::Value = serde_json::from_str(SAMPLE_DBSP).unwrap();
  input["data"]["queries"] = serde_json::json!([{
    "id":"mt_7", "type":"MAKE_TABLE", "name":"Preview", "sourceType":"table",
    "sourceId":"t_mitglieder", "targetName":"archive"
  }]);
  let project = parse_dbsp_str(&input.to_string()).unwrap();
  for stack in [StackTarget::PythonReact, StackTarget::LaravelReact, StackTarget::DotnetReact,
                StackTarget::NodeAngular, StackTarget::NodeVue] {
    let files = generate_stack_files(&project, stack).unwrap();
    let content = |path: &str| files.iter().find(|f| f.path == path).unwrap().content.as_str();
    let routes: serde_json::Value = serde_json::from_str(content("backend/api.json")).unwrap();
    let client = content("frontend/src/generated/apiClient.ts");
    let preview = client.lines().find(|line| line.contains("previewMakeTable:")).unwrap();
    let path = preview.split('`').nth(1).unwrap().replace("${encodeURIComponent(queryId)}", "mt_7");
    assert!(preview.contains("method: 'POST'"));
    let endpoint = &routes[format!("POST {path}")];
    assert_eq!(endpoint["status"], 200);
    let db = rusqlite::Connection::open_in_memory().unwrap();
    db.execute_batch(content("database/schema.sql")).unwrap();
    db.execute("INSERT INTO mitglieder(id, nachname) VALUES (1, 'Muster')", []).unwrap();
    let body: String = db.query_row(endpoint["steps"][0].as_str().unwrap(), [], |row| row.get(0)).unwrap();
    let response: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(response["incoming"], 1);
    assert!(routes.get("GET /api/make-table").is_some());
    assert!(!client.contains("executeMakeTable"));
    if stack == StackTarget::PythonReact {
      let console = content("frontend/src/generated/components/MakeTableConsole.tsx");
      assert!(console.contains("apiClient.previewMakeTable(q.id)"));
      assert!(!console.contains("Executed"));
    }
  }
}
