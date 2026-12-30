use super::migration::{compute_data_checksum, effective_format_version};
use super::types::{
  DbspProject, DbspValidationIssue, DbspValidationReport, CURRENT_DBSP_FORMAT_VERSION,
};
use std::collections::{HashMap, HashSet};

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
