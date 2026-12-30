use super::*;
use crate::codegen::dbsp_schema::parse_dbsp_str;
use crate::codegen::templates::{generate_stack_files, StackTarget};

#[test]
fn all_five_stacks_pass_clean_code_quality_gate_threshold() {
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
    assert_eq!(
      report.passed_count, 15,
      "Stack {} scored only {}/15: {:?}",
      stack.as_str(),
      report.passed_count,
      report.criteria.iter().filter(|c| !c.passed).collect::<Vec<_>>()
    );
    assert!(files.iter().any(|f| f.path == "frontend/src/generated/apiClient.ts"));
    let md = render_quality_report_markdown(&report);
    assert!(md.contains("Generated Code Quality Report"));
  }
}
