use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FieldDiffEntry {
  pub table_name: String,
  pub field_name: String,
  pub status: String,
  pub left_type: Option<String>,
  pub right_type: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSchemaDiffResult {
  pub added_tables: Vec<String>,
  pub removed_tables: Vec<String>,
  pub unchanged_tables: Vec<String>,
  pub modified_tables: Vec<String>,
  pub field_diffs: Vec<FieldDiffEntry>,
  pub summary: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectMergeResult {
  pub merged_project: Value,
  pub added_tables: usize,
  pub updated_tables: usize,
  pub conflicts: Vec<String>,
}

fn extract_tables(project: &Value) -> Vec<Value> {
  project
    .get("data")
    .and_then(|d| d.get("tables"))
    .or_else(|| project.get("tables"))
    .and_then(|t| t.as_array())
    .cloned()
    .unwrap_or_default()
}

fn table_name(tbl: &Value) -> String {
  tbl
    .get("name")
    .and_then(|n| n.as_str())
    .unwrap_or("")
    .to_string()
}

fn extract_fields(tbl: &Value) -> HashMap<String, String> {
  let mut map = HashMap::new();
  if let Some(arr) = tbl.get("fields").and_then(|f| f.as_array()) {
    for f in arr {
      if let Some(name) = f.get("name").and_then(|n| n.as_str()) {
        let ftype = f.get("type").and_then(|t| t.as_str()).unwrap_or("TEXT");
        map.insert(name.to_string(), ftype.to_string());
      }
    }
  }
  map
}

#[tauri::command]
pub fn compute_project_schema_diff(
  left_project: Value,
  right_project: Value,
) -> ProjectSchemaDiffResult {
  let left_tables = extract_tables(&left_project);
  let right_tables = extract_tables(&right_project);

  let left_map: HashMap<String, Value> = left_tables
    .into_iter()
    .filter_map(|t| {
      let n = table_name(&t);
      if n.is_empty() { None } else { Some((n, t)) }
    })
    .collect();

  let right_map: HashMap<String, Value> = right_tables
    .into_iter()
    .filter_map(|t| {
      let n = table_name(&t);
      if n.is_empty() { None } else { Some((n, t)) }
    })
    .collect();

  let mut added_tables = Vec::new();
  let mut removed_tables = Vec::new();
  let mut modified_tables = Vec::new();
  let mut unchanged_tables = Vec::new();
  let mut field_diffs = Vec::new();

  for r_name in right_map.keys() {
    if !left_map.contains_key(r_name) {
      added_tables.push(r_name.clone());
    }
  }
  for (l_name, l_tbl) in &left_map {
    match right_map.get(l_name) {
      None => removed_tables.push(l_name.clone()),
      Some(r_tbl) => {
        let l_fields = extract_fields(l_tbl);
        let r_fields = extract_fields(r_tbl);
        let all_keys: HashSet<String> =
          l_fields.keys().chain(r_fields.keys()).cloned().collect();
        let mut table_changed = false;

        for fk in all_keys {
          match (l_fields.get(&fk), r_fields.get(&fk)) {
            (None, Some(rt)) => {
              table_changed = true;
              field_diffs.push(FieldDiffEntry {
                table_name: l_name.clone(),
                field_name: fk,
                status: "added".to_string(),
                left_type: None,
                right_type: Some(rt.clone()),
              });
            }
            (Some(lt), None) => {
              table_changed = true;
              field_diffs.push(FieldDiffEntry {
                table_name: l_name.clone(),
                field_name: fk,
                status: "removed".to_string(),
                left_type: Some(lt.clone()),
                right_type: None,
              });
            }
            (Some(lt), Some(rt)) if lt != rt => {
              table_changed = true;
              field_diffs.push(FieldDiffEntry {
                table_name: l_name.clone(),
                field_name: fk,
                status: "type_changed".to_string(),
                left_type: Some(lt.clone()),
                right_type: Some(rt.clone()),
              });
            }
            _ => {}
          }
        }

        if table_changed {
          modified_tables.push(l_name.clone());
        } else {
          unchanged_tables.push(l_name.clone());
        }
      }
    }
  }

  added_tables.sort();
  removed_tables.sort();
  modified_tables.sort();
  unchanged_tables.sort();

  let summary = format!(
    "+{} neu, -{} entfernt, ~{} geändert, {} unverändert ({} Feld-Unterschiede)",
    added_tables.len(),
    removed_tables.len(),
    modified_tables.len(),
    unchanged_tables.len(),
    field_diffs.len()
  );

  ProjectSchemaDiffResult {
    added_tables,
    removed_tables,
    unchanged_tables,
    modified_tables,
    field_diffs,
    summary,
  }
}

#[tauri::command]
pub fn merge_projects_three_way(
  base_project: Value,
  left_project: Value,
  right_project: Value,
) -> ProjectMergeResult {
  let base_tables = extract_tables(&base_project);
  let left_tables = extract_tables(&left_project);
  let right_tables = extract_tables(&right_project);

  let base_names: HashSet<String> = base_tables.iter().map(table_name).collect();
  let mut merged_map: HashMap<String, Value> = left_tables
    .into_iter()
    .filter_map(|t| {
      let n = table_name(&t);
      if n.is_empty() { None } else { Some((n, t)) }
    })
    .collect();

  let mut added_tables = 0usize;
  let mut updated_tables = 0usize;
  let mut conflicts = Vec::new();

  for r_tbl in right_tables {
    let r_name = table_name(&r_tbl);
    if r_name.is_empty() {
      continue;
    }
    if let Some(l_tbl) = merged_map.get_mut(&r_name) {
      let l_fields = extract_fields(l_tbl);
      let r_fields_arr = r_tbl
        .get("fields")
        .and_then(|f| f.as_array())
        .cloned()
        .unwrap_or_default();

      let mut changed = false;
      if let Some(l_arr) = l_tbl.get_mut("fields").and_then(|f| f.as_array_mut()) {
        for rf in r_fields_arr {
          let fname = rf.get("name").and_then(|n| n.as_str()).unwrap_or("");
          if fname.is_empty() {
            continue;
          }
          if let Some(l_type) = l_fields.get(fname) {
            let r_type = rf.get("type").and_then(|t| t.as_str()).unwrap_or("TEXT");
            if l_type != r_type && base_names.contains(&r_name) {
              conflicts.push(format!(
                "Tabelle '{r_name}', Feld '{fname}': Typkonflikt ({l_type} vs {r_type}) – linke Version behalten."
              ));
            }
          } else {
            l_arr.push(rf);
            changed = true;
          }
        }
      }
      if changed {
        updated_tables += 1;
      }
    } else {
      merged_map.insert(r_name, r_tbl);
      added_tables += 1;
    }
  }

  let mut merged_project = left_project.clone();
  let merged_vec: Vec<Value> = merged_map.into_values().collect();
  if let Some(data_obj) = merged_project.get_mut("data").and_then(|d| d.as_object_mut()) {
    data_obj.insert("tables".to_string(), json!(merged_vec));
  } else if let Some(root_obj) = merged_project.as_object_mut() {
    root_obj.insert("tables".to_string(), json!(merged_vec));
  }

  ProjectMergeResult {
    merged_project,
    added_tables,
    updated_tables,
    conflicts,
  }
}


#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn schema_diff_detects_added_removed_and_type_changes() {
    let left = json!({
      "tables": [
        { "name": "Users", "fields": [{ "name": "id", "type": "INTEGER" }, { "name": "name", "type": "TEXT" }] },
        { "name": "Legacy", "fields": [{ "name": "id", "type": "INTEGER" }] }
      ]
    });
    let right = json!({
      "tables": [
        { "name": "Users", "fields": [{ "name": "id", "type": "INTEGER" }, { "name": "name", "type": "VARCHAR" }, { "name": "email", "type": "TEXT" }] },
        { "name": "Orders", "fields": [{ "name": "id", "type": "INTEGER" }] }
      ]
    });
    let diff = compute_project_schema_diff(left, right);
    assert_eq!(diff.added_tables, vec!["Orders"]);
    assert_eq!(diff.removed_tables, vec!["Legacy"]);
    assert_eq!(diff.modified_tables, vec!["Users"]);
    assert_eq!(diff.field_diffs.len(), 2);
  }

  #[test]
  fn three_way_merge_merges_tables_and_reports_conflicts() {
    let base = json!({ "tables": [{ "name": "Users", "fields": [{ "name": "age", "type": "INTEGER" }] }] });
    let left = json!({ "tables": [{ "name": "Users", "fields": [{ "name": "age", "type": "INTEGER" }] }] });
    let right = json!({
      "tables": [
        { "name": "Users", "fields": [{ "name": "age", "type": "TEXT" }, { "name": "role", "type": "TEXT" }] },
        { "name": "Invoices", "fields": [{ "name": "id", "type": "INTEGER" }] }
      ]
    });
    let res = merge_projects_three_way(base, left, right);
    assert_eq!(res.added_tables, 1);
    assert_eq!(res.updated_tables, 1);
    assert_eq!(res.conflicts.len(), 1);
  }
}
