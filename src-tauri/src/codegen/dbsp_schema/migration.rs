use super::types::{
  DbspFormatMigrationReport, DbspMigrationEntry, DbspProject, DbspProjectData,
  CURRENT_DBSP_FORMAT_VERSION, CURRENT_GENERATOR_VERSION, CURRENT_TEMPLATE_VERSION,
};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

fn unix_timestamp_secs() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0)
}

pub fn compute_data_checksum(data: &DbspProjectData) -> String {
  let bytes = serde_json::to_vec(data).unwrap_or_default();
  let mut hasher = Sha256::new();
  hasher.update(&bytes);
  format!("{:x}", hasher.finalize())
}

pub fn effective_format_version(project: &DbspProject) -> String {
  project
    .format_version
    .as_deref()
    .map(str::trim)
    .filter(|v| !v.is_empty())
    .unwrap_or("1.0")
    .to_string()
}

/// Upgrades a .dbsp project to CURRENT_DBSP_FORMAT_VERSION (2.0), ensures stable internal IDs,
/// stamps generator/template versions, recalculates checksumSha256 and records migrationHistory.
pub fn migrate_dbsp_project(
  project: &DbspProject,
  backup_path: Option<String>,
) -> (DbspProject, DbspFormatMigrationReport) {
  let from_version = effective_format_version(project);
  let mut next = project.clone();
  let mut assigned_missing_ids = 0usize;

  for (t_idx, table) in next.data.tables.iter_mut().enumerate() {
    if table.id.trim().is_empty() {
      table.id = format!("tbl_{}_{}", t_idx + 1, table.name.to_lowercase());
      assigned_missing_ids += 1;
    }
    for (f_idx, field) in table.fields.iter_mut().enumerate() {
      if field.id.trim().is_empty() {
        field.id = format!("{}_fld_{}", table.id, f_idx + 1);
        assigned_missing_ids += 1;
      }
    }
  }

  let needs_upgrade = from_version != CURRENT_DBSP_FORMAT_VERSION
    || next.checksum_sha256.is_none()
    || assigned_missing_ids > 0;

  let checksum = compute_data_checksum(&next.data);
  next.format_version = Some(CURRENT_DBSP_FORMAT_VERSION.to_string());
  if next.generator_version.is_none() {
    next.generator_version = Some(CURRENT_GENERATOR_VERSION.to_string());
  }
  if next.template_version.is_none() {
    next.template_version = Some(CURRENT_TEMPLATE_VERSION.to_string());
  }
  next.checksum_sha256 = Some(checksum.clone());

  if needs_upgrade {
    next.migration_history.push(DbspMigrationEntry {
      from_version: from_version.clone(),
      to_version: CURRENT_DBSP_FORMAT_VERSION.to_string(),
      migrated_at: format!("unix:{}", unix_timestamp_secs()),
      backup_path: backup_path.clone(),
    });
  }

  let report = DbspFormatMigrationReport {
    upgraded: needs_upgrade,
    from_version,
    to_version: CURRENT_DBSP_FORMAT_VERSION.to_string(),
    backup_path,
    checksum_sha256: checksum,
    assigned_missing_ids,
  };
  (next, report)
}

pub fn migrate_dbsp_file_with_backup(path: &Path) -> Result<DbspFormatMigrationReport, String> {
  let raw = fs::read_to_string(path)
    .map_err(|e| format!("Konnte .dbsp-Datei nicht lesen ({}): {e}", path.display()))?;
  let project = parse_dbsp_str(&raw)?;
  let stem = path
    .file_stem()
    .and_then(|s| s.to_str())
    .unwrap_or("project");
  let stamp = unix_timestamp_secs();
  let backup_name = format!("{stem}.bak.{stamp}.dbsp");
  let backup_file = path.with_file_name(backup_name);

  let (migrated, report) = migrate_dbsp_project(&project, Some(backup_file.display().to_string()));
  if !report.upgraded {
    return Ok(DbspFormatMigrationReport {
      backup_path: None,
      ..report
    });
  }

  fs::write(&backup_file, &raw).map_err(|e| {
    format!(
      "Konnte Pre-Migration-Backup nicht schreiben ({}): {e}",
      backup_file.display()
    )
  })?;
  let serialized = serde_json::to_string_pretty(&migrated)
    .map_err(|e| format!("Konnte migriertes .dbsp nicht serialisieren: {e}"))?;
  fs::write(path, serialized)
    .map_err(|e| format!("Konnte migrierte .dbsp-Datei nicht schreiben ({}): {e}", path.display()))?;

  Ok(report)
}

pub fn parse_dbsp_str(raw: &str) -> Result<DbspProject, String> {
  serde_json::from_str::<DbspProject>(raw)
    .map_err(|e| format!("Konnte .dbsp-JSON nicht parsen: {e}"))
}

pub fn parse_dbsp_file(path: &Path) -> Result<DbspProject, String> {
  let content = fs::read_to_string(path)
    .map_err(|e| format!("Konnte .dbsp-Datei nicht lesen ({}): {e}", path.display()))?;
  parse_dbsp_str(&content)
}
