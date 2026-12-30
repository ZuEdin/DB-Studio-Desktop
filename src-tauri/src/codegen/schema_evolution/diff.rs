use super::types::{format_default_literal, SchemaChange, SemanticSchemaDiff};
use crate::codegen::dbsp_schema::{DbspField, DbspProject, DbspTable};
use crate::codegen::money;
use crate::codegen::templates::to_clean_snake;
use std::collections::{BTreeMap, BTreeSet, HashMap};

fn table_lookup_key(t: &DbspTable) -> String {
  if !t.id.trim().is_empty() {
    format!("id:{}", t.id)
  } else {
    format!("name:{}", to_clean_snake(&t.name, "tbl"))
  }
}

fn field_lookup_key(f: &DbspField) -> String {
  if !f.id.trim().is_empty() {
    format!("id:{}", f.id)
  } else {
    format!("name:{}", to_clean_snake(&f.name, "col"))
  }
}

fn change_sort_key(change: &SchemaChange) -> (u8, String, String) {
  match change {
    SchemaChange::DropRelationship { to_table, relationship_id, .. } => (0, to_table.clone(), relationship_id.clone()),
    SchemaChange::DropIndex { table_name, column_name, .. } => (1, table_name.clone(), column_name.clone()),
    SchemaChange::CreateTable { table_name, table_id, .. } => (2, table_name.clone(), table_id.clone()),
    SchemaChange::RenameTable { old_name, new_name, .. } => (3, old_name.clone(), new_name.clone()),
    SchemaChange::AddColumn { table_name, column_name, .. } => (4, table_name.clone(), column_name.clone()),
    SchemaChange::RenameColumn { table_name, old_name, .. } => (5, table_name.clone(), old_name.clone()),
    SchemaChange::AlterColumnType { table_name, column_name, .. } => (6, table_name.clone(), column_name.clone()),
    SchemaChange::AddIndex { table_name, column_name, .. } => (7, table_name.clone(), column_name.clone()),
    SchemaChange::AddRelationship { to_table, to_field, .. } => (8, to_table.clone(), to_field.clone()),
    SchemaChange::DropColumn { table_name, column_name, .. } => (9, table_name.clone(), column_name.clone()),
    SchemaChange::DropTable { table_name, table_id } => (10, table_name.clone(), table_id.clone()),
  }
}

pub fn compute_semantic_diff(v1: &DbspProject, v2: &DbspProject) -> SemanticSchemaDiff {
  let mut changes: Vec<SchemaChange> = Vec::new();
  let mut warnings: Vec<String> = Vec::new();
  let mut destructive_count = 0usize;

  let v1_tables: BTreeMap<String, &DbspTable> =
    v1.data.tables.iter().map(|t| (table_lookup_key(t), t)).collect();
  let v2_tables: BTreeMap<String, &DbspTable> =
    v2.data.tables.iter().map(|t| (table_lookup_key(t), t)).collect();

  // 1. Removed tables
  for (key, t1) in &v1_tables {
    if !v2_tables.contains_key(key) {
      let tname = to_clean_snake(&t1.name, "tbl");
      destructive_count += 1;
      warnings.push(format!(
        "DESTRUKTIV: Tabelle „{tname}“ wird entfernt. Explizite Freigabe (--allow-destructive) erforderlich."
      ));
      changes.push(SchemaChange::DropTable {
        table_id: t1.id.clone(),
        table_name: tname,
      });
    }
  }

  // 2. Added & modified tables
  for (key, t2) in &v2_tables {
    let t2_name = to_clean_snake(&t2.name, "tbl");
    match v1_tables.get(key) {
      None => {
        changes.push(SchemaChange::CreateTable {
          table_id: t2.id.clone(),
          table_name: t2_name.clone(),
          field_count: t2.fields.len(),
        });
        for f in &t2.fields {
          if f.is_indexed.unwrap_or(false) || f.is_unique.unwrap_or(false) {
            changes.push(SchemaChange::AddIndex {
              table_name: t2_name.clone(),
              column_name: to_clean_snake(&f.name, "col"),
              unique: f.is_unique.unwrap_or(false),
            });
          }
        }
      }
      Some(t1) => {
        let t1_name = to_clean_snake(&t1.name, "tbl");
        if t1_name != t2_name {
          changes.push(SchemaChange::RenameTable {
            table_id: t2.id.clone(),
            old_name: t1_name.clone(),
            new_name: t2_name.clone(),
          });
        }

        let f1_map: BTreeMap<String, &DbspField> =
          t1.fields.iter().map(|f| (field_lookup_key(f), f)).collect();
        let f2_map: BTreeMap<String, &DbspField> =
          t2.fields.iter().map(|f| (field_lookup_key(f), f)).collect();

        for (fkey, f1) in &f1_map {
          if !f2_map.contains_key(fkey) {
            let cname = to_clean_snake(&f1.name, "col");
            destructive_count += 1;
            warnings.push(format!(
              "DESTRUKTIV: Spalte „{t2_name}.{cname}“ wird entfernt. Explizite Freigabe (--allow-destructive) erforderlich."
            ));
            changes.push(SchemaChange::DropColumn {
              table_name: t2_name.clone(),
              field_id: f1.id.clone(),
              column_name: cname,
            });
          }
        }

        for (fkey, f2) in &f2_map {
          let c2_name = to_clean_snake(&f2.name, "col");
          match f1_map.get(fkey) {
            None => {
              let nullable = f2.allow_null.unwrap_or(true);
              let has_default = f2
                .default_value
                .as_ref()
                .and_then(format_default_literal)
                .is_some();
              if !nullable && !has_default && !f2.is_primary_key.unwrap_or(false) {
                warnings.push(format!(
                  "PFLICHTFELD: Neues Feld „{t2_name}.{c2_name}“ ist NOT NULL ohne Defaultwert – Migrationsstrategie/Backfill vor Produktiveinsatz festlegen."
                ));
              }
              changes.push(SchemaChange::AddColumn {
                table_name: t2_name.clone(),
                field_id: f2.id.clone(),
                column_name: c2_name.clone(),
                field_type: f2.field_type.clone(),
                nullable,
                has_default,
              });
              if f2.is_indexed.unwrap_or(false) || f2.is_unique.unwrap_or(false) {
                changes.push(SchemaChange::AddIndex {
                  table_name: t2_name.clone(),
                  column_name: c2_name,
                  unique: f2.is_unique.unwrap_or(false),
                });
              }
            }
            Some(f1) => {
              let c1_name = to_clean_snake(&f1.name, "col");
              if c1_name != c2_name {
                changes.push(SchemaChange::RenameColumn {
                  table_name: t2_name.clone(),
                  field_id: f2.id.clone(),
                  old_name: c1_name.clone(),
                  new_name: c2_name.clone(),
                });
              }
              if !f1.field_type.eq_ignore_ascii_case(&f2.field_type) || money::scale(f1) != money::scale(f2) {
                warnings.push(format!(
                  "TYPÄNDERUNG: „{t2_name}.{c2_name}“ ändert Typ von {} zu {} – bestehende Daten vor Migration validieren.",
                  f1.field_type, f2.field_type
                ));
                changes.push(SchemaChange::AlterColumnType {
                  table_name: t2_name.clone(),
                  field_id: f2.id.clone(),
                  column_name: c2_name.clone(),
                  old_type: f1.field_type.clone(),
                  new_type: f2.field_type.clone(),
                });
              }
              let idx1 = f1.is_indexed.unwrap_or(false) || f1.is_unique.unwrap_or(false);
              let idx2 = f2.is_indexed.unwrap_or(false) || f2.is_unique.unwrap_or(false);
              let rebuild = t1_name != t2_name
                || c1_name != c2_name
                || f1.is_unique.unwrap_or(false) != f2.is_unique.unwrap_or(false);
              if idx1 && (!idx2 || rebuild) {
                changes.push(SchemaChange::DropIndex {
                  table_name: t1_name.clone(),
                  column_name: c1_name,
                  unique: f1.is_unique.unwrap_or(false),
                });
              }
              if idx2 && (!idx1 || rebuild) {
                changes.push(SchemaChange::AddIndex {
                  table_name: t2_name.clone(),
                  column_name: c2_name,
                  unique: f2.is_unique.unwrap_or(false),
                });
              }
            }
          }
        }
      }
    }
  }

  // 3. Relationships
  let t2_name_by_id: HashMap<&str, String> = v2
    .data
    .tables
    .iter()
    .map(|t| (t.id.as_str(), to_clean_snake(&t.name, "tbl")))
    .collect();
  let t1_name_by_id: HashMap<&str, String> = v1
    .data
    .tables
    .iter()
    .map(|t| (t.id.as_str(), to_clean_snake(&t.name, "tbl")))
    .collect();
  let f2_name_by_id: HashMap<(&str, &str), String> = v2
    .data
    .tables
    .iter()
    .flat_map(|t| {
      t.fields
        .iter()
        .map(move |f| ((t.id.as_str(), f.id.as_str()), to_clean_snake(&f.name, "col")))
    })
    .collect();

  let r1_ids: BTreeSet<&str> = v1.data.relationships.iter().map(|r| r.id.as_str()).collect();
  let r2_ids: BTreeSet<&str> = v2.data.relationships.iter().map(|r| r.id.as_str()).collect();

  for r1 in &v1.data.relationships {
    if !r2_ids.contains(r1.id.as_str()) {
      changes.push(SchemaChange::DropRelationship {
        relationship_id: r1.id.clone(),
        from_table: t1_name_by_id
          .get(r1.from_table_id.as_str())
          .cloned()
          .unwrap_or_else(|| r1.from_table_id.clone()),
        to_table: t1_name_by_id
          .get(r1.to_table_id.as_str())
          .cloned()
          .unwrap_or_else(|| r1.to_table_id.clone()),
      });
    }
  }
  for r2 in &v2.data.relationships {
    if !r1_ids.contains(r2.id.as_str()) {
      let from_table = t2_name_by_id
        .get(r2.from_table_id.as_str())
        .cloned()
        .unwrap_or_else(|| r2.from_table_id.clone());
      let to_table = t2_name_by_id
        .get(r2.to_table_id.as_str())
        .cloned()
        .unwrap_or_else(|| r2.to_table_id.clone());
      let from_field = f2_name_by_id
        .get(&(r2.from_table_id.as_str(), r2.from_field_id.as_str()))
        .cloned()
        .unwrap_or_else(|| r2.from_field_id.clone());
      let to_field = f2_name_by_id
        .get(&(r2.to_table_id.as_str(), r2.to_field_id.as_str()))
        .cloned()
        .unwrap_or_else(|| r2.to_field_id.clone());
      warnings.push(format!(
        "BEZIEHUNG: Neue FK-Beziehung {to_table}.{to_field} -> {from_table}.{from_field} – Bestandsdaten vor Aktivierung auf verwaiste Fremdschlüssel prüfen."
      ));
      changes.push(SchemaChange::AddRelationship {
        relationship_id: r2.id.clone(),
        from_table,
        from_field,
        to_table,
        to_field,
      });
    }
  }

  // Guarantee 100% deterministic, dependency-ordered output across runs
  changes.sort_by_key(change_sort_key);
  warnings.sort();

  let warning_count = warnings.len();
  let summary = format!(
    "{} semantische Änderung(en), {} destruktiv, {} Warnung(en)",
    changes.len(),
    destructive_count,
    warning_count
  );

  SemanticSchemaDiff {
    changes,
    destructive_count,
    warning_count,
    warnings,
    summary,
  }
}
