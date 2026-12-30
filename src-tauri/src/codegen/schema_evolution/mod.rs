mod diff;
mod drift;
mod planner;
mod types;

#[cfg(test)]
mod tests;

pub use diff::compute_semantic_diff;
pub use drift::{
  build_information_schema_drift_query, compare_model_against_live_schema,
  detect_drift_from_information_schema_rows, detect_sqlite_schema_drift,
};
pub use planner::generate_migration_plan;
pub use types::{
  MigrationPlan, SchemaChange, SchemaDriftItem, SchemaDriftReport, SemanticSchemaDiff, SqlDialect,
};
