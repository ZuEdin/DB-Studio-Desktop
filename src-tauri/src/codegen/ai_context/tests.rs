use super::*;
use crate::codegen::dbsp_schema::parse_dbsp_str;
use crate::codegen::templates::{generate_stack_files, StackTarget};
use serde_json::Value;
use std::fs;

#[test]
fn generates_complete_ai_context_pack_with_openapi_and_entity_map() {
  let project = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_ai",
    "name": "WerkzeugVerleih",
    "data": {
      "tables": [
        { "id": "t1", "name": "Kunden", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] },
        { "id": "t2", "name": "Vermietungen", "fields": [{ "id": "f2", "name": "id", "type": "INTEGER", "isPrimaryKey": true }, { "id": "f3", "name": "kunde_id", "type": "INTEGER" }] }
      ],
      "relationships": [
        { "id": "r1", "fromTableId": "t1", "fromFieldId": "f1", "toTableId": "t2", "toFieldId": "f3", "type": "1:N", "onDelete": "RESTRICT" }
      ]
    }
  }"#).unwrap();

  let app_files = generate_stack_files(&project, StackTarget::DotnetReact).unwrap();
  let ctx_files = generate_ai_context_files(&project, StackTarget::DotnetReact, &app_files);

  let paths: Vec<&str> = ctx_files.iter().map(|f| f.path.as_str()).collect();
  for expected in [
    "AGENTS.md",
    "ARCHITECTURE.md",
    "DATABASE_SCHEMA.md",
    "API_CONTRACT.json",
    "openapi.json",
    "BUSINESS_RULES.md",
    "GENERATED_FILES.json",
    "CUSTOMIZATION_GUIDE.md",
    "TESTING_GUIDE.md",
    ".dbstudio/project-context.json",
    ".dbstudio/entity-map.json",
    ".dbstudio/dependency-graph.json",
  ] {
    assert!(paths.contains(&expected), "Missing AI context file: {expected}");
  }

  let openapi_raw = &ctx_files.iter().find(|f| f.path == "openapi.json").unwrap().content;
  let openapi: Value = serde_json::from_str(openapi_raw).unwrap();
  assert_eq!(openapi["openapi"], "3.1.0");
  assert!(openapi["paths"]["/api/kunden"].is_object());
  assert!(openapi["paths"]["/api/vermietungen"].is_object());
}

#[test]
fn refresh_context_scans_custom_dirs_and_updates_agents_md() {
  let dir = tempfile::tempdir().unwrap();
  fs::create_dir_all(dir.path().join("backend/Custom/Services")).unwrap();
  fs::write(
    dir.path().join("backend/Custom/Services/DiscountService.cs"),
    "public class DiscountService { public decimal Calc() => 10m; }\n",
  )
  .unwrap();
  fs::write(dir.path().join("AGENTS.md"), "# AGENTS.md\n\nManual team note.\n").unwrap();

  let report = refresh_custom_context_in_dir(dir.path()).unwrap();
  assert_eq!(report.custom_files_found, 1);
  assert!(report.agents_md_updated);
  assert!(dir.path().join(".dbstudio/custom-inventory.json").exists());

  let agents = fs::read_to_string(dir.path().join("AGENTS.md")).unwrap();
  assert!(agents.contains("Manual team note."));
  assert!(agents.contains("backend/Custom/Services/DiscountService.cs"));
}
