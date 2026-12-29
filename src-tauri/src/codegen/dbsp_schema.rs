use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbspProject {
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
  #[serde(rename = "type")]
  pub field_type: String,
  pub is_primary_key: Option<bool>,
  pub is_auto_increment: Option<bool>,
  pub allow_null: Option<bool>,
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
  pub extra: HashMap<String, Value>,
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
  pub project_id: String,
  pub project_name: String,
  pub table_count: usize,
  pub relationship_count: usize,
  pub query_count: usize,
  pub form_count: usize,
  pub report_count: usize,
  pub issues: Vec<DbspValidationIssue>,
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

  let valid = !issues.iter().any(|i| i.severity == "error");
  DbspValidationReport {
    valid,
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
