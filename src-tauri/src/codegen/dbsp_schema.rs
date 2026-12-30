use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

fn unix_timestamp_secs() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_secs())
    .unwrap_or(0)
}

pub const CURRENT_DBSP_FORMAT_VERSION: &str = "2.0";
pub const CURRENT_GENERATOR_VERSION: &str = "2.6.0";
pub const CURRENT_TEMPLATE_VERSION: &str = "2.6.0";

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspMigrationEntry {
  pub from_version: String,
  pub to_version: String,
  pub migrated_at: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub backup_path: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspProject {
  #[serde(skip_serializing_if = "Option::is_none")]
  pub format_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub generator_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub template_version: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub checksum_sha256: Option<String>,
  #[serde(default, skip_serializing_if = "Vec::is_empty")]
  pub migration_history: Vec<DbspMigrationEntry>,
  pub id: String,
  pub name: String,
  pub last_modified: Option<f64>,
  pub is_cloud: Option<bool>,
  pub data: DbspProjectData,
}

#[derive(Debug, Clone, Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DbspProjectData {
  #[serde(default)]
  pub tables: Vec<DbspTable>,
  #[serde(default)]
  pub relationships: Vec<DbspRelationship>,
  #[serde(default)]
  pub queries: Vec<DbspQuery>,
  #[serde(default)]
  pub forms: Vec<Value>,
  #[serde(default)]
  pub reports: Vec<Value>,
  #[serde(default)]
  pub layout: Vec<Value>,
  #[serde(default)]
  pub table_groups: Vec<Value>,
  pub backend_config: Option<DbspBackendConfig>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspTable {
  pub id: String,
  pub name: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub caption: Option<String>,
  #[serde(default)]
  pub fields: Vec<DbspField>,
  #[serde(default)]
  pub data: Vec<Value>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspField {
  pub id: String,
  pub name: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub caption: Option<String>,
  #[serde(rename = "type")]
  pub field_type: String,
  pub is_primary_key: Option<bool>,
  pub is_auto_increment: Option<bool>,
  pub allow_null: Option<bool>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub default_value: Option<Value>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub is_unique: Option<bool>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub is_indexed: Option<bool>,
  pub length: Option<u32>,
  pub precision: Option<u32>,
  pub scale: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspRelationship {
  pub id: String,
  pub from_table_id: String,
  pub from_field_id: String,
  pub to_table_id: String,
  pub to_field_id: String,
  #[serde(rename = "type")]
  pub rel_type: Option<String>,
  pub on_delete: Option<String>,
  pub on_update: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspQuery {
  pub id: String,
  pub name: String,
  #[serde(rename = "type")]
  pub query_type: String,
  pub target_table_name: Option<String>,
  pub sql: Option<String>,
  pub raw_sql: Option<String>,
  #[serde(flatten)]
  pub extra: BTreeMap<String, Value>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspBackendConfig {
  pub project_name: Option<String>,
  pub language: Option<String>,
  pub db_type: Option<String>,
  pub port: Option<u16>,
  pub frontend_framework: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspValidationIssue {
  pub severity: String, // "error" | "warning"
  pub path: String,
  pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspValidationReport {
  pub valid: bool,
  pub format_version: String,
  pub checksum_status: String, // "verified" | "missing" | "mismatch"
  pub project_id: String,
  pub project_name: String,
  pub table_count: usize,
  pub relationship_count: usize,
  pub query_count: usize,
  pub form_count: usize,
  pub report_count: usize,
  pub issues: Vec<DbspValidationIssue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspFormatMigrationReport {
  pub upgraded: bool,
  pub from_version: String,
  pub to_version: String,
  pub backup_path: Option<String>,
  pub checksum_sha256: String,
  pub assigned_missing_ids: usize,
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

pub fn validate_dbsp_project(project: &DbspProject) -> DbspValidationReport {
  let mut issues: Vec<DbspValidationIssue> = Vec::new();

  if project.id.trim().is_empty() {
    issues.push(DbspValidationIssue {
      severity: "error".into(),
      path: "id".into(),
      message: "Projekt-ID darf nicht leer sein.".into(),
    });
  }
  if project.name.trim().is_empty() {
    issues.push(DbspValidationIssue {
      severity: "error".into(),
      path: "name".into(),
      message: "Projektname darf nicht leer sein.".into(),
    });
  }

  let mut table_names = HashSet::new();
  let mut table_fields: HashMap<String, HashSet<String>> = HashMap::new();

  for (idx, table) in project.data.tables.iter().enumerate() {
    let base = format!("data.tables[{idx}]");
    if table.name.trim().is_empty() {
      issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.name"),
        message: "Tabellenname darf nicht leer sein.".into(),
      });
    } else if !table_names.insert(table.name.to_lowercase()) {
      issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.name"),
        message: format!("Doppelter Tabellenname „{}“.", table.name),
      });
    }

    if table.fields.is_empty() {
      issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.fields"),
        message: format!("Tabelle „{}“ besitzt keine Felder.", table.name),
      });
    }

    let mut field_ids = HashSet::new();
    let mut field_names = HashSet::new();
    let mut has_pk = false;
    for (fidx, field) in table.fields.iter().enumerate() {
      if field.name.trim().is_empty() {
        issues.push(DbspValidationIssue {
          severity: "error".into(),
          path: format!("{base}.fields[{fidx}].name"),
          message: "Feldname darf nicht leer sein.".into(),
        });
      } else if !field_names.insert(field.name.to_lowercase()) {
        issues.push(DbspValidationIssue {
          severity: "error".into(),
          path: format!("{base}.fields[{fidx}].name"),
          message: format!("Doppelter Feldname „{}“ in Tabelle „{}“.", field.name, table.name),
        });
      }
      if field.is_primary_key.unwrap_or(false) {
        has_pk = true;
      }
      field_ids.insert(field.id.clone());
    }
    if !table.fields.is_empty() && !has_pk {
      issues.push(DbspValidationIssue {
        severity: "warning".into(),
        path: format!("{base}.fields"),
        message: format!("Tabelle „{}“ hat keinen expliziten Primärschlüssel.", table.name),
      });
    }
    table_fields.insert(table.id.clone(), field_ids);
  }

  for (ridx, rel) in project.data.relationships.iter().enumerate() {
    let base = format!("data.relationships[{ridx}]");
    match table_fields.get(&rel.from_table_id) {
      None => issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.fromTableId"),
        message: format!("Quelltabelle „{}“ existiert nicht.", rel.from_table_id),
      }),
      Some(fields) if !fields.contains(&rel.from_field_id) => issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.fromFieldId"),
        message: format!("Quellfeld „{}“ existiert nicht in Tabelle „{}“.", rel.from_field_id, rel.from_table_id),
      }),
      _ => {}
    }
    match table_fields.get(&rel.to_table_id) {
      None => issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.toTableId"),
        message: format!("Zieltabelle „{}“ existiert nicht.", rel.to_table_id),
      }),
      Some(fields) if !fields.contains(&rel.to_field_id) => issues.push(DbspValidationIssue {
        severity: "error".into(),
        path: format!("{base}.toFieldId"),
        message: format!("Zielfeld „{}“ existiert nicht in Tabelle „{}“.", rel.to_field_id, rel.to_table_id),
      }),
      _ => {}
    }
  }

  let allowed_query_types = ["SELECT", "MAKE_TABLE", "INSERT", "UPDATE", "DELETE", "CROSSTAB", "RAW_SQL"];
  for (qidx, q) in project.data.queries.iter().enumerate() {
    if !allowed_query_types.contains(&q.query_type.to_uppercase().as_str()) {
      issues.push(DbspValidationIssue {
        severity: "warning".into(),
        path: format!("data.queries[{qidx}].type"),
        message: format!("Unbekannter Abfragetyp „{}“.", q.query_type),
      });
    }
  }

  if let Some(cfg) = &project.data.backend_config {
    if let Some(port) = cfg.port {
      if port == 0 {
        issues.push(DbspValidationIssue {
          severity: "error".into(),
          path: "data.backendConfig.port".into(),
          message: "Port muss zwischen 1 und 65535 liegen.".into(),
        });
      }
    }
  }

  let format_version = effective_format_version(project);
  if format_version != "1.0" && format_version != CURRENT_DBSP_FORMAT_VERSION {
    issues.push(DbspValidationIssue {
      severity: "warning".into(),
      path: "formatVersion".into(),
      message: format!(
        "Unbekannte Formatversion „{format_version}“ (unterstützt: 1.0, {CURRENT_DBSP_FORMAT_VERSION})."
      ),
    });
  }

  let checksum_status = match project.checksum_sha256.as_deref() {
    None => "missing".to_string(),
    Some(expected) => {
      let actual = compute_data_checksum(&project.data);
      if expected.eq_ignore_ascii_case(&actual) {
        "verified".to_string()
      } else {
        issues.push(DbspValidationIssue {
          severity: "error".into(),
          path: "checksumSha256".into(),
          message: format!(
            "SHA-256-Prüfsumme stimmt nicht überein (erwartet {expected}, berechnet {actual}). Datei könnte beschädigt sein."
          ),
        });
        "mismatch".to_string()
      }
    }
  };

  let valid = !issues.iter().any(|i| i.severity == "error");
  DbspValidationReport {
    valid,
    format_version,
    checksum_status,
    project_id: project.id.clone(),
    project_name: project.name.clone(),
    table_count: project.data.tables.len(),
    relationship_count: project.data.relationships.len(),
    query_count: project.data.queries.len(),
    form_count: project.data.forms.len(),
    report_count: project.data.reports.len(),
    issues,
  }
}

#[cfg(test)]
mod tests {
  use super::*;
  use tempfile::tempdir;

  #[test]
  fn upgrades_legacy_v1_dbsp_with_backup_and_verifies_checksum() {
    let dir = tempdir().unwrap();
    let file_path = dir.path().join("legacy.dbsp");
    let raw = r#"{
      "id": "p_legacy",
      "name": "LegacyApp",
      "data": {
        "tables": [
          {
            "id": "",
            "name": "Kunden",
            "fields": [
              { "id": "", "name": "id", "type": "INTEGER", "isPrimaryKey": true }
            ]
          }
        ]
      }
    }"#;
    fs::write(&file_path, raw).unwrap();

    let report = migrate_dbsp_file_with_backup(&file_path).unwrap();
    assert!(report.upgraded);
    assert_eq!(report.from_version, "1.0");
    assert_eq!(report.to_version, CURRENT_DBSP_FORMAT_VERSION);
    assert_eq!(report.assigned_missing_ids, 2);
    let backup = Path::new(report.backup_path.as_ref().unwrap());
    assert!(backup.exists());

    let upgraded = parse_dbsp_file(&file_path).unwrap();
    let validation = validate_dbsp_project(&upgraded);
    assert!(validation.valid);
    assert_eq!(validation.format_version, "2.0");
    assert_eq!(validation.checksum_status, "verified");
    assert_eq!(upgraded.migration_history.len(), 1);
  }

  #[test]
  fn detects_corrupted_checksum_on_validation() {
    let raw = r#"{
      "formatVersion": "2.0",
      "checksumSha256": "0000000000000000000000000000000000000000000000000000000000000000",
      "id": "p_bad",
      "name": "CorruptApp",
      "data": {
        "tables": [
          { "id": "t1", "name": "items", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] }
        ]
      }
    }"#;
    let project = parse_dbsp_str(raw).unwrap();
    let report = validate_dbsp_project(&project);
    assert!(!report.valid);
    assert_eq!(report.checksum_status, "mismatch");
  }
}
