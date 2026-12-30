mod api;
pub mod ai_context;
pub mod dbsp_schema;
pub mod frontend_ui;
mod money;
pub mod quality_gate;
pub mod schema_evolution;
pub mod templates;
pub mod writer;

use ai_context::generate_ai_context_files;
use dbsp_schema::{
  migrate_dbsp_file_with_backup, parse_dbsp_file, parse_dbsp_str, validate_dbsp_project,
  DbspFormatMigrationReport, DbspValidationReport,
};
use quality_gate::{
  evaluate_generated_quality_gate, render_quality_report_markdown, GeneratedQualityReport,
};
use schema_evolution::{
  compute_semantic_diff, detect_sqlite_schema_drift, generate_migration_plan, MigrationPlan,
  SchemaDriftReport, SemanticSchemaDiff, SqlDialect,
};
use serde::Serialize;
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
  let files = generate_stack_files(&project, target)?;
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
  let files = generate_stack_files(&project, target)?;
  preview_project_tree_diff(Path::new(&target_dir), &files)
}

#[tauri::command(async)]
pub fn codegen_evaluate_quality_gate(
  dbsp_path: String,
  stack: String,
) -> Result<GeneratedQualityReport, String> {
  let project = parse_dbsp_file(Path::new(&dbsp_path))?;
  let target = StackTarget::parse(&stack)?;
  let files = generate_stack_files(&project, target)?;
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
  let app_files = generate_stack_files(&project, target)?;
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

pub fn assemble_project_files(
  project: &dbsp_schema::DbspProject,
  target: StackTarget,
  include_ai_context: bool,
  include_quality_report: bool,
) -> Result<Vec<GeneratedFileEntry>, String> {
  let validation = validate_dbsp_project(project);
  if !validation.valid {
    return Err(validation.issues.iter().filter(|i| i.severity == "error")
      .map(|i| format!("{}: {}", i.path, i.message)).collect::<Vec<_>>().join("; "));
  }
  let mut files = generate_stack_files(project, target)?;
  if include_ai_context {
    let ctx_files = generate_ai_context_files(project, target, &files);
    files.extend(ctx_files);
  }
  if include_quality_report {
    let report = evaluate_generated_quality_gate(project, target, &files);
    files.push(GeneratedFileEntry::generated(
      ".dbstudio/quality-report.json",
      serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?,
    ));
    files.push(GeneratedFileEntry::generated(
      "QUALITY_REPORT.md",
      render_quality_report_markdown(&report),
    ));
  }
  Ok(files)
}

#[tauri::command(async)]
pub fn codegen_evaluate_quality_gate_json(
  project_json: String,
  stack: String,
) -> Result<GeneratedQualityReport, String> {
  let project = parse_dbsp_str(&project_json)?;
  let target = StackTarget::parse(&stack)?;
  let files = generate_stack_files(&project, target)?;
  Ok(evaluate_generated_quality_gate(&project, target, &files))
}

#[tauri::command(async)]
pub fn codegen_preview_incremental_diff_json(
  project_json: String,
  stack: String,
  target_dir: String,
  include_ai_context: Option<bool>,
  include_quality_report: Option<bool>,
) -> Result<IncrementalDiffPreview, String> {
  let project = parse_dbsp_str(&project_json)?;
  let target = StackTarget::parse(&stack)?;
  let files = assemble_project_files(
    &project,
    target,
    include_ai_context.unwrap_or(false),
    include_quality_report.unwrap_or(false),
  )?;
  preview_project_tree_diff(Path::new(&target_dir), &files)
}

#[tauri::command(async)]
pub fn codegen_generate_from_json(
  project_json: String,
  stack: String,
  target_dir: String,
  include_ai_context: Option<bool>,
  include_quality_report: Option<bool>,
  incremental: Option<bool>,
) -> Result<WriteTreeReport, String> {
  let project = parse_dbsp_str(&project_json)?;
  let target = StackTarget::parse(&stack)?;
  let files = assemble_project_files(
    &project,
    target,
    include_ai_context.unwrap_or(false),
    include_quality_report.unwrap_or(false),
  )?;
  let snapshot = serde_json::to_value(&project.data).ok();
  write_project_tree_incremental(
    Path::new(&target_dir),
    &files,
    target.as_str(),
    snapshot.as_ref(),
    incremental.unwrap_or(true),
    false,
    false,
  )
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaEvolutionPlanResponse {
  pub diff: SemanticSchemaDiff,
  pub plan: MigrationPlan,
}

#[tauri::command(async)]
pub fn codegen_plan_schema_migration_json(
  old_project_json: String,
  new_project_json: String,
  dialect: String,
  allow_destructive: Option<bool>,
) -> Result<SchemaEvolutionPlanResponse, String> {
  let v1 = parse_dbsp_str(&old_project_json)?;
  let v2 = parse_dbsp_str(&new_project_json)?;
  let sql_dialect = SqlDialect::parse(&dialect)?;
  let diff = compute_semantic_diff(&v1, &v2);
  let plan = generate_migration_plan(&v2, &diff, sql_dialect, allow_destructive.unwrap_or(false), true)?;
  Ok(SchemaEvolutionPlanResponse { diff, plan })
}

#[tauri::command(async)]
pub fn codegen_detect_sqlite_drift_json(
  project_json: String,
  sqlite_path: String,
) -> Result<SchemaDriftReport, String> {
  let project = parse_dbsp_str(&project_json)?;
  detect_sqlite_schema_drift(&project, Path::new(&sqlite_path))
}

#[tauri::command(async)]
pub fn codegen_upgrade_dbsp_file(dbsp_path: String) -> Result<DbspFormatMigrationReport, String> {
  migrate_dbsp_file_with_backup(Path::new(&dbsp_path))
}
