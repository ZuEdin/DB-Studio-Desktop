use super::*;
use crate::codegen::dbsp_schema::parse_dbsp_str;
use crate::codegen::templates::{generate_stack_files, StackTarget};
use crate::codegen::writer::GeneratedFileEntry;

#[test]
fn incomplete_frontends_fail_even_when_the_generated_code_contains_html() {
  let project = parse_dbsp_str(r#"{
    "formatVersion": "2.0",
    "id": "p_qg",
    "name": "QualityDemo",
    "data": {
      "tables": [
        {
          "id": "t1",
          "name": "Kunden",
          "fields": [
            { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
            { "id": "f2", "name": "Nachname", "type": "VARCHAR", "allowNull": false }
          ]
        }
      ]
    }
  }"#).unwrap();

  for stack in [
    StackTarget::PythonReact,
    StackTarget::LaravelReact,
    StackTarget::DotnetReact,
    StackTarget::NodeAngular,
    StackTarget::NodeVue,
  ] {
    let files = generate_stack_files(&project, stack).unwrap();
    let report = evaluate_generated_quality_gate(&project, stack, &files);
    assert_eq!(report.total_count, 15);
    assert!(report.passed_count <= 13);
    assert!(report.criteria.iter().any(|c| c.id == "frontend_build_start" && !c.passed));
    assert_eq!(report.status, "FAIL", "{}", stack.as_str());
    let (entry, package) = match stack {
      StackTarget::NodeAngular => ("src/main.ts", "@angular/core"),
      StackTarget::NodeVue => ("src/main.ts", "vue"),
      _ => ("src/main.tsx", "react-dom"),
    };
    let issues = report.frontend.issues.join(" ");
    assert!(issues.contains(entry) && issues.contains("frontend/package.json") && issues.contains(package));
    assert_eq!(report.frontend.support, "experimental");
    assert_eq!(report.frontend.build, "not_run");
    assert_eq!(report.frontend.start, "not_run");
    assert!(files.iter().any(|f| f.path == "frontend/src/generated/apiClient.ts"));
    let md = render_quality_report_markdown(&report);
    assert!(md.contains("experimental") && md.contains("NOT_RUN") && md.contains(entry));
  }
}

#[test]
fn malformed_manifest_and_missing_dependencies_have_distinct_diagnostics() {
  let mut files = vec![
    GeneratedFileEntry::generated("frontend/package.json", "{"),
    GeneratedFileEntry::generated("frontend/src/main.ts", " "),
    GeneratedFileEntry::generated("frontend/src/App.vue", "<main><h1>Test</h1></main>"),
    GeneratedFileEntry::generated("frontend/index.html", "<div id='app'></div>"),
  ];
  let assess = |files: &[GeneratedFileEntry]| frontend::assess_frontend(StackTarget::NodeVue, files);
  assert!(assess(&files).issues.iter().any(|issue| issue.contains("JSON-Objekt")));
  files[0].content = r#"{"scripts":{"build":"vite build","dev":"vite"},"dependencies":{"vue":""}}"#.into();
  let issues = assess(&files).issues;
  assert!(issues.iter().any(|issue| issue.contains("main.ts")));
  assert!(issues.iter().any(|issue| issue.contains("vue")));
  files[0].content = r#"{"scripts":{"build":"vite build","dev":"vite"},"dependencies":{"vue":"^3"}}"#.into();
  files[1].content = "// placeholder".into();
  let assessment = assess(&files);
  assert!(assessment.issues.is_empty());
  assert_eq!(assessment.build, "not_run");
  assert_eq!(assessment.start, "not_run");
}
