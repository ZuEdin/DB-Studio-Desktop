pub mod ai_context;
pub mod dbsp_schema;
pub mod frontend_ui;
pub mod quality_gate;
pub mod schema_evolution;
pub mod templates;
pub mod writer;

use ai_context::generate_ai_context_files;
use dbsp_schema::{parse_dbsp_file, parse_dbsp_str, validate_dbsp_project, DbspValidationReport};
use quality_gate::{evaluate_generated_quality_gate, GeneratedQualityReport};
use std::path::Path;
use templates::{generate_stack_files, StackTarget};
use writer::{
  preview_project_tree_diff, write_project_tree_core, write_project_tree_incremental,
  GeneratedFileEntry, IncrementalDiffPreview, WriteTreeReport,
};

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
  let snapshot = serde_json::to_value(&project.data).ok();
  write_project_tree_incremental(
    Path::new(&target_dir),
    &files,
    target.as_str(),
    snapshot.as_ref(),
    true,
    false,
    false,
  )
}

#[tauri::command(async)]
pub fn codegen_preview_incremental_diff(
  dbsp_path: String,
  stack: String,
  target_dir: String,
) -> Result<IncrementalDiffPreview, String> {
  let project = parse_dbsp_file(Path::new(&dbsp_path))?;
  let target = StackTarget::parse(&stack)?;
  let files = generate_stack_files(&project, target);
  preview_project_tree_diff(Path::new(&target_dir), &files)
}

#[tauri::command(async)]
pub fn codegen_evaluate_quality_gate(
  dbsp_path: String,
  stack: String,
) -> Result<GeneratedQualityReport, String> {
  let project = parse_dbsp_file(Path::new(&dbsp_path))?;
  let target = StackTarget::parse(&stack)?;
  let files = generate_stack_files(&project, target);
  Ok(evaluate_generated_quality_gate(&project, target, &files))
}

#[tauri::command(async)]
pub fn codegen_generate_ai_context(
  dbsp_path: String,
  stack: String,
  target_dir: String,
) -> Result<WriteTreeReport, String> {
  let project = parse_dbsp_file(Path::new(&dbsp_path))?;
  let target = StackTarget::parse(&stack)?;
  let app_files = generate_stack_files(&project, target);
  let ctx_files = generate_ai_context_files(&project, target, &app_files);
  let snapshot = serde_json::to_value(&project.data).ok();
  write_project_tree_incremental(
    Path::new(&target_dir),
    &ctx_files,
    target.as_str(),
    snapshot.as_ref(),
    true,
    false,
    false,
  )
}
