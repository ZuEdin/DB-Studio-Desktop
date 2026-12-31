use super::commands::run_cli;
use app_lib::codegen::{codegen_generate_from_json, codegen_preview_incremental_diff_json};
use std::fs;
use std::path::Path;

fn tree(root: &Path) -> std::collections::BTreeMap<String, Vec<u8>> {
  let mut files = std::collections::BTreeMap::new();
  for entry in fs::read_dir(root).unwrap() {
    let path = entry.unwrap().path();
    let name = path.file_name().unwrap().to_string_lossy().to_string();
    if path.is_dir() {
      for (child, data) in tree(&path) {
        files.insert(format!("{name}/{child}"), data);
      }
    } else if name != "generation-history.json" {
      files.insert(name, fs::read(path).unwrap());
    }
  }
  files
}

#[test]
fn quality_check_writes_diagnostics_before_rejecting_incomplete_angular() {
  let dir = tempfile::tempdir().unwrap();
  let input = dir.path().join("test.dbsp");
  fs::write(&input, include_str!("../../../docs/education-projects/02_werkzeugvermietung.dbsp")).unwrap();
  let error = run_cli(&[
    "cli".into(), "quality-check".into(), input.display().to_string(),
    "--stack".into(), "node-angular".into(), "--out".into(), dir.path().display().to_string(),
  ]).unwrap_err();
  assert!(error.contains("frontend/src/main.ts") && error.contains("@angular/core"));
  let json = fs::read(dir.path().join(".dbstudio/quality-report.json")).unwrap();
  let report: serde_json::Value = serde_json::from_slice(&json).unwrap();
  assert_eq!(report["status"], "FAIL");
  assert_eq!(report["frontend"]["build"], "not_run");
  assert_eq!(report["frontend"]["start"], "not_run");
  let markdown = fs::read_to_string(dir.path().join("QUALITY_REPORT.md")).unwrap();
  assert!(markdown.contains("frontend/angular.json") && markdown.contains("FAIL"));
}

#[test]
fn desktop_and_cli_reject_invalid_exports_without_writing() {
  let dir = tempfile::tempdir().unwrap();
  let input = dir.path().join("invalid.dbsp");
  let output = dir.path().join("out");
  let json = r#"{"id":"","name":"Bad","data":{"tables":[]}}"#;
  fs::write(&input, json).unwrap();
  let result = run_cli(&[
    "cli".into(),
    "generate".into(),
    input.display().to_string(),
    "--out".into(),
    output.display().to_string(),
  ]);
  assert!(result.is_err());
  assert!(codegen_generate_from_json(
    json.into(),
    "python-react".into(),
    output.display().to_string(),
    None,
    None,
    None
  )
  .is_err());
  assert!(!output.exists());
}

#[test]
fn desktop_and_cli_plan_the_same_migration_in_each_dialect() {
  let dir = tempfile::tempdir().unwrap();
  let old = r#"{"id":"p","name":"Demo","data":{"tables":[]}}"#;
  let new = r#"{"id":"p","name":"Demo","data":{"tables":[{"id":"t","name":"Orders",
    "fields":[{"id":"f","name":"price","type":"CURRENCY","isIndexed":true}]}]}}"#;
  let path = |name| dir.path().join(name).display().to_string();
  fs::write(path("v1.dbsp"), old).unwrap();
  fs::write(path("v2.dbsp"), new).unwrap();
  for dialect in ["sqlite", "mysql", "postgres", "mssql"] {
    let ipc = app_lib::codegen::codegen_plan_schema_migration_json(
      old.into(),
      new.into(),
      dialect.into(),
      Some(false),
    )
    .unwrap();
    run_cli(&[
      "cli".into(),
      "migrate".into(),
      path("v1.dbsp"),
      path("v2.dbsp"),
      "--dialect".into(),
      dialect.into(),
      "--dry-run".into(),
      "--out".into(),
      path("up.sql"),
    ])
    .unwrap();
    assert_eq!(fs::read_to_string(path("up.sql")).unwrap(), ipc.plan.up_sql);
    assert!(ipc.plan.down_sql.find("DROP INDEX").unwrap() < ipc.plan.down_sql.find("DROP TABLE").unwrap());
  }
}

#[test]
fn desktop_ipc_and_cli_export_identical_trees_and_protect_edits() {
  let fixture = tempfile::tempdir().unwrap();
  let path = fixture.path().join("test.dbsp");
  let input = path.to_str().unwrap();
  let mut project: serde_json::Value = serde_json::from_str(include_str!(
    "../../../docs/education-projects/02_werkzeugvermietung.dbsp"
  ))
  .unwrap();
  project["data"]["queries"] = serde_json::json!([{
    "id": "q1", "name": "Archive", "type": "MAKE_TABLE",
    "sourceId": "t_werkzeuge", "targetName": "archive", "backupLimit": 2,
  }]);
  let json = project.to_string();
  fs::write(input, &json).unwrap();
  for stack in ["python-react", "node-angular", "node-vue", "dotnet-react", "laravel-react"] {
    for (ai, quality) in [(false, false), (true, false), (false, true), (true, true)] {
      let gui = tempfile::tempdir().unwrap();
      let cli = tempfile::tempdir().unwrap();
      let output = gui.path().display().to_string();
      let mut args = vec![
        "cli",
        "generate",
        input,
        "--stack",
        stack,
        "--incremental",
        "--out",
        cli.path().to_str().unwrap(),
      ];
      if ai {
        args.push("--ai-context");
      }
      if quality {
        args.push("--quality-report");
      }
      let args: Vec<String> = args.into_iter().map(String::from).collect();
      for edited in [false, true, true] {
        if edited {
          for root in [gui.path(), cli.path()] {
            fs::write(root.join("database/schema.sql"), "manual edit").unwrap();
          }
        }
        let preview = codegen_preview_incremental_diff_json(
          json.clone(),
          stack.into(),
          output.clone(),
          Some(ai),
          Some(quality),
        )
        .unwrap();
        run_cli(&args).unwrap();
        let report = codegen_generate_from_json(
          json.clone(),
          stack.into(),
          output.clone(),
          Some(ai),
          Some(quality),
          Some(true),
        )
        .unwrap();
        let a = tree(gui.path());
        let b = tree(cli.path());
        assert_eq!(a.keys().collect::<Vec<_>>(), b.keys().collect::<Vec<_>>());
        for (path, data) in &a {
          assert!(data == &b[path], "{stack}: {path}");
        }
        assert_eq!(a.contains_key("AGENTS.md"), ai);
        assert_eq!(a.contains_key("QUALITY_REPORT.md"), quality);
        assert_eq!(report.conflict_skipped_files, usize::from(edited));
        if edited {
          assert_eq!(a["database/schema.sql"], b"manual edit");
        }
        assert_eq!(preview.items.len(), report.total_files);
        assert_eq!(preview.conflict_modified_count, report.conflict_skipped_files);
        assert_eq!(preview.create_count + preview.update_count, report.written_files);
        assert_eq!(preview.preserved_custom_count, report.preserved_custom_files);
      }
    }
  }
}
