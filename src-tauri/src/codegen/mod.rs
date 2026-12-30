pub mod dbsp_schema;
pub mod schema_evolution;
pub mod templates;
pub mod writer;

use dbsp_schema::{parse_dbsp_file, parse_dbsp_str, validate_dbsp_project, DbspValidationReport};
use std::path::Path;
use templates::{generate_stack_files, StackTarget};
use writer::{write_project_tree_core, GeneratedFileEntry, WriteTreeReport};

#[tauri::command(async)]
pub fn codegen_validate_dbsp_file(file_path: String) -> Result<DbspValidationReport, String> {
  let project = parse_dbsp_file(Path::new(&file_path))?;
  Ok(validate_dbsp_project(&project))
}

#[tauri::command(async)]
pub fn codegen_validate_dbsp_json(project_json: String) -> Result<DbspValidationReport, String> {
  let project = parse_dbsp_str(&project_json)?;
  Ok(validate_dbsp_project(&project))
}

#[tauri::command(async)]
pub fn codegen_write_project_tree(
  target_dir: String,
  files: Vec<GeneratedFileEntry>,
  clean_stale: Option<bool>,
) -> Result<WriteTreeReport, String> {
  write_project_tree_core(Path::new(&target_dir), &files, clean_stale.unwrap_or(false))
}

#[tauri::command(async)]
pub fn codegen_generate_from_dbsp(
  dbsp_path: String,
  stack: String,
  target_dir: String,
) -> Result<WriteTreeReport, String> {
  let project = parse_dbsp_file(Path::new(&dbsp_path))?;
  let report = validate_dbsp_project(&project);
  if !report.valid {
    let errors = report
      .issues
      .iter()
      .filter(|i| i.severity == "error")
      .map(|i| format!("{}: {}", i.path, i.message))
      .collect::<Vec<_>>()
      .join("; ");
    return Err(format!("Ungültige .dbsp-Datei: {errors}"));
  }
  let target = StackTarget::parse(&stack)?;
  let files = generate_stack_files(&project, target);
  write_project_tree_core(Path::new(&target_dir), &files, false)
}
