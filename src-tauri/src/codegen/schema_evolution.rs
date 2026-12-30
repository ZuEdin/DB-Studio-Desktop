use super::money;
use super::dbsp_schema::{DbspField, DbspProject, DbspTable};
use super::templates::to_clean_snake;
use rusqlite::Connection;
use serde::Serialize;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SqlDialect {
  Sqlite,
  Postgres,
  Mysql,
  Mssql,
}

impl SqlDialect {
  pub fn parse(raw: &str) -> Result<Self, String> {
    match raw.trim().to_lowercase().as_str() {
      "sqlite" => Ok(Self::Sqlite),
      "postgres" | "postgresql" | "pg" => Ok(Self::Postgres),
      "mysql" | "mariadb" => Ok(Self::Mysql),
      "mssql" | "sqlserver" | "tsql" => Ok(Self::Mssql),
      other => Err(format!(
        "Unbekannter SQL-Dialekt „{other}“. Unterstützt: sqlite, postgres, mysql, mssql"
      )),
    }
  }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SchemaChange {
  CreateTable {
    table_id: String,
    table_name: String,
    field_count: usize,
  },
  DropTable {
    table_id: String,
    table_name: String,
  },
  RenameTable {
    table_id: String,
    old_name: String,
    new_name: String,
  },
  AddColumn {
    table_name: String,
    field_id: String,
    column_name: String,
    field_type: String,
    nullable: bool,
    has_default: bool,
  },
  DropColumn {
    table_name: String,
    field_id: String,
    column_name: String,
  },
  RenameColumn {
    table_name: String,
    field_id: String,
    old_name: String,
    new_name: String,
  },
  AlterColumnType {
    table_name: String,
    field_id: String,
    column_name: String,
    old_type: String,
    new_type: String,
  },
  AddIndex {
    table_name: String,
    column_name: String,
    unique: bool,
  },
  DropIndex {
    table_name: String,
    column_name: String,
    unique: bool,
  },
  AddRelationship {
    relationship_id: String,
    from_table: String,
    from_field: String,
    to_table: String,
    to_field: String,
  },
  DropRelationship {
    relationship_id: String,
    from_table: String,
    to_table: String,
  },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticSchemaDiff {
  pub changes: Vec<SchemaChange>,
  pub destructive_count: usize,
  pub warning_count: usize,
  pub warnings: Vec<String>,
  pub summary: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrationPlan {
  pub dialect: SqlDialect,
  pub dry_run: bool,
  pub allow_destructive: bool,
  pub blocked_destructive: bool,
  pub change_count: usize,
  pub warnings: Vec<String>,
  pub up_sql: String,
  pub down_sql: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaDriftItem {
  pub kind: String, // "missing_table" | "extra_table" | "missing_column" | "extra_column"
  pub table_name: String,
  pub column_name: Option<String>,
  pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaDriftReport {
  pub in_sync: bool,
  pub sqlite_path: String,
  pub items: Vec<SchemaDriftItem>,
}

fn quote_ident(ident: &str, dialect: SqlDialect) -> String {
  match dialect {
    SqlDialect::Mysql => format!("`{}`", ident.replace('`', "``")),
    SqlDialect::Mssql => format!("[{}]", ident.replace(']', "]]")),
    SqlDialect::Sqlite | SqlDialect::Postgres => format!("\"{}\"", ident.replace('"', "\"\"")),
  }
}

fn map_sql_type(field: &DbspField, dialect: SqlDialect) -> String {
  let upper = field.field_type.trim().to_uppercase();
  match dialect {
    SqlDialect::Sqlite => match upper.as_str() {
      "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" | "BOOLEAN" | "BOOL" => "INTEGER".into(),
      "DECIMAL" | "NUMERIC" => "NUMERIC".into(),
      "CURRENCY" | "MONEY" | "SMALLMONEY" => "INTEGER".into(),
      "DOUBLE" | "FLOAT" | "REAL" => "REAL".into(),
      "BLOB" | "BINARY" | "VARBINARY" => "BLOB".into(),
      _ => "TEXT".into(),
    },
    SqlDialect::Postgres => match upper.as_str() {
      "INTEGER" | "INT" => "INTEGER".into(),
      "BIGINT" => "BIGINT".into(),
      "SMALLINT" | "TINYINT" => "SMALLINT".into(),
      "BOOLEAN" | "BOOL" => "BOOLEAN".into(),
      "CURRENCY" => "NUMERIC(19,4)".into(),
      "DECIMAL" | "NUMERIC" => {
        format!("NUMERIC({},{})", field.precision.unwrap_or(18), field.scale.unwrap_or(2))
      }
      "DOUBLE" | "FLOAT" | "REAL" => "DOUBLE PRECISION".into(),
      "DATE" => "DATE".into(),
      "DATETIME" | "TIMESTAMP" => "TIMESTAMP".into(),
      "VARCHAR" | "NVARCHAR" | "STRING" => format!("VARCHAR({})", field.length.unwrap_or(255)),
      _ => "TEXT".into(),
    },
    SqlDialect::Mysql => match upper.as_str() {
      "INTEGER" | "INT" => "INT".into(),
      "BIGINT" => "BIGINT".into(),
      "SMALLINT" | "TINYINT" => "SMALLINT".into(),
      "BOOLEAN" | "BOOL" => "TINYINT(1)".into(),
      "CURRENCY" => "DECIMAL(19,4)".into(),
      "DECIMAL" | "NUMERIC" => {
        format!("DECIMAL({},{})", field.precision.unwrap_or(18), field.scale.unwrap_or(2))
      }
      "DOUBLE" | "FLOAT" | "REAL" => "DOUBLE".into(),
      "DATE" => "DATE".into(),
      "DATETIME" | "TIMESTAMP" => "DATETIME".into(),
      "VARCHAR" | "NVARCHAR" | "STRING" => format!("VARCHAR({})", field.length.unwrap_or(255)),
      _ => "TEXT".into(),
    },
    SqlDialect::Mssql => match upper.as_str() {
      "INTEGER" | "INT" => "INT".into(),
      "BIGINT" => "BIGINT".into(),
      "SMALLINT" | "TINYINT" => "SMALLINT".into(),
      "BOOLEAN" | "BOOL" => "BIT".into(),
      "CURRENCY" => "DECIMAL(19,4)".into(),
      "DECIMAL" | "NUMERIC" => {
        format!("DECIMAL({},{})", field.precision.unwrap_or(18), field.scale.unwrap_or(2))
      }
      "DOUBLE" | "FLOAT" | "REAL" => "FLOAT".into(),
      "DATE" => "DATE".into(),
      "DATETIME" | "TIMESTAMP" => "DATETIME2".into(),
      "VARCHAR" | "NVARCHAR" | "STRING" => format!("NVARCHAR({})", field.length.unwrap_or(255)),
      _ => "NVARCHAR(MAX)".into(),
    },
  }
}

fn format_default_literal(val: &Value) -> Option<String> {
  match val {
    Value::Null => None,
    Value::Bool(b) => Some(if *b { "1".into() } else { "0".into() }),
    Value::Number(n) => Some(n.to_string()),
    Value::String(s) => Some(format!("'{}'", s.replace('\'', "''"))),
    _ => None,
  }
}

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
              let rebuild = t1_name != t2_name || c1_name != c2_name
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

pub fn generate_migration_plan(
  v2: &DbspProject,
  diff: &SemanticSchemaDiff,
  dialect: SqlDialect,
  allow_destructive: bool,
  dry_run: bool,
) -> Result<MigrationPlan, String> {
  let blocked_destructive = diff.destructive_count > 0 && !allow_destructive;
  let mut up_lines = vec![
    format!("-- DB Studio Schema Evolution Migration ({:?})", dialect),
    format!("-- Summary: {}", diff.summary),
    if dry_run {
      "-- Mode: DRY-RUN (keine Datenbank wurde verändert)".to_string()
    } else {
      "-- Mode: APPLY".to_string()
    },
    "BEGIN TRANSACTION;".to_string(),
  ];
  let mut down_lines = vec![
    format!("-- DB Studio Rollback Plan ({:?})", dialect),
    "BEGIN TRANSACTION;".to_string(),
  ];

  let v2_by_id: HashMap<&str, &DbspTable> =
    v2.data.tables.iter().map(|t| (t.id.as_str(), t)).collect();

  for change in &diff.changes {
    match change {
      SchemaChange::CreateTable { table_id, table_name, .. } => {
        let qt = quote_ident(table_name, dialect);
        if let Some(tbl) = v2_by_id.get(table_id.as_str()) {
          let cols: Vec<String> = tbl
            .fields
            .iter()
            .map(|f| {
              let qc = quote_ident(&to_clean_snake(&f.name, "col"), dialect);
              if dialect == SqlDialect::Sqlite {
                if let Some(scale) = money::scale(f) {
                  return money::column(f, &qc, scale).map(|sql| format!("  {sql}"));
                }
              }
              let st = map_sql_type(f, dialect);
              let pk = if f.is_primary_key.unwrap_or(false) { " PRIMARY KEY" } else { "" };
              let nn = if !f.allow_null.unwrap_or(true) && !f.is_primary_key.unwrap_or(false) {
                " NOT NULL"
              } else {
                ""
              };
              let def = f
                .default_value
                .as_ref()
                .and_then(format_default_literal)
                .map(|d| format!(" DEFAULT {d}"))
                .unwrap_or_default();
              Ok(format!("  {qc} {st}{pk}{nn}{def}"))
            })
            .collect::<Result<_, String>>()?;
          up_lines.push(format!("CREATE TABLE {qt} (\n{}\n);", cols.join(",\n")));
        }
        down_lines.push(format!("DROP TABLE IF EXISTS {qt};"));
      }
      SchemaChange::DropTable { table_name, .. } => {
        let qt = quote_ident(table_name, dialect);
        if allow_destructive {
          up_lines.push(format!("DROP TABLE IF EXISTS {qt};"));
        } else {
          up_lines.push(format!(
            "-- BLOCKED (erfordert --allow-destructive): DROP TABLE IF EXISTS {qt};"
          ));
        }
        down_lines.push(format!(
          "-- MANUELLES ROLLBACK: Tabelle {qt} aus Pre-Migration-Backup wiederherstellen."
        ));
      }
      SchemaChange::RenameTable { old_name, new_name, .. } => {
        let q_old = quote_ident(old_name, dialect);
        let q_new = quote_ident(new_name, dialect);
        match dialect {
          SqlDialect::Mssql => {
            up_lines.push(format!("EXEC sp_rename '{old_name}', '{new_name}';"));
            down_lines.push(format!("EXEC sp_rename '{new_name}', '{old_name}';"));
          }
          _ => {
            up_lines.push(format!("ALTER TABLE {q_old} RENAME TO {q_new};"));
            down_lines.push(format!("ALTER TABLE {q_new} RENAME TO {q_old};"));
          }
        }
      }
      SchemaChange::AddColumn {
        table_name,
        column_name,
        field_id,
        nullable,
        ..
      } => {
        let qt = quote_ident(table_name, dialect);
        let qc = quote_ident(column_name, dialect);
        let field_opt = v2
          .data
          .tables
          .iter()
          .find(|t| to_clean_snake(&t.name, "tbl") == *table_name)
          .and_then(|t| t.fields.iter().find(|f| f.id == *field_id));
        if dialect == SqlDialect::Sqlite {
          if let Some((f, scale)) = field_opt.and_then(|f| money::scale(f).map(|scale| (f, scale))) {
            let column = money::column(f, &qc, scale)?;
            up_lines.push(format!("ALTER TABLE {qt} ADD COLUMN {column};"));
            down_lines.push(format!("ALTER TABLE {qt} DROP COLUMN {qc};"));
            continue;
          }
        }
        let st = field_opt
          .map(|f| map_sql_type(f, dialect))
          .unwrap_or_else(|| "TEXT".into());
        let def = field_opt
          .and_then(|f| f.default_value.as_ref())
          .and_then(format_default_literal)
          .map(|d| format!(" DEFAULT {d}"))
          .unwrap_or_default();
        let nn = if !nullable && !def.is_empty() { " NOT NULL" } else { "" };
        up_lines.push(format!("ALTER TABLE {qt} ADD COLUMN {qc} {st}{nn}{def};"));
        down_lines.push(format!("ALTER TABLE {qt} DROP COLUMN {qc};"));
      }
      SchemaChange::DropColumn { table_name, column_name, .. } => {
        let qt = quote_ident(table_name, dialect);
        let qc = quote_ident(column_name, dialect);
        if allow_destructive {
          up_lines.push(format!("ALTER TABLE {qt} DROP COLUMN {qc};"));
        } else {
          up_lines.push(format!(
            "-- BLOCKED (erfordert --allow-destructive): ALTER TABLE {qt} DROP COLUMN {qc};"
          ));
        }
        down_lines.push(format!(
          "-- MANUELLES ROLLBACK: Spalte {qt}.{qc} aus Pre-Migration-Backup wiederherstellen."
        ));
      }
      SchemaChange::RenameColumn { table_name, old_name, new_name, .. } => {
        let qt = quote_ident(table_name, dialect);
        let q_old = quote_ident(old_name, dialect);
        let q_new = quote_ident(new_name, dialect);
        match dialect {
          SqlDialect::Mssql => {
            up_lines.push(format!(
              "EXEC sp_rename '{table_name}.{old_name}', '{new_name}', 'COLUMN';"
            ));
            down_lines.push(format!(
              "EXEC sp_rename '{table_name}.{new_name}', '{old_name}', 'COLUMN';"
            ));
          }
          _ => {
            up_lines.push(format!(
              "ALTER TABLE {qt} RENAME COLUMN {q_old} TO {q_new};"
            ));
            down_lines.push(format!(
              "ALTER TABLE {qt} RENAME COLUMN {q_new} TO {q_old};"
            ));
          }
        }
      }
      SchemaChange::AlterColumnType {
        table_name,
        column_name,
        old_type,
        new_type,
        field_id,
      } => {
        let qt = quote_ident(table_name, dialect);
        let qc = quote_ident(column_name, dialect);
        let new_sql = v2
          .data
          .tables
          .iter()
          .find(|t| to_clean_snake(&t.name, "tbl") == *table_name)
          .and_then(|t| t.fields.iter().find(|f| f.id == *field_id))
          .map(|f| map_sql_type(f, dialect))
          .unwrap_or_else(|| new_type.clone());
        match dialect {
          SqlDialect::Postgres => {
            up_lines.push(format!(
              "ALTER TABLE {qt} ALTER COLUMN {qc} TYPE {new_sql} USING {qc}::{new_sql};"
            ));
          }
          SqlDialect::Mysql => {
            up_lines.push(format!("ALTER TABLE {qt} MODIFY COLUMN {qc} {new_sql};"));
          }
          SqlDialect::Mssql => {
            up_lines.push(format!("ALTER TABLE {qt} ALTER COLUMN {qc} {new_sql};"));
          }
          SqlDialect::Sqlite => {
            up_lines.push(format!(
              "-- SQLite Typänderung ({old_type} -> {new_type}): Tabelle {qt} neu erstellen, Daten vor dem Kopieren prüfen und Geldbeträge exakt auf die Zielskala umrechnen ({qc}, {new_sql})."
            ));
          }
        }
        down_lines.push(format!(
          "-- ROLLBACK Typänderung {qt}.{qc}: zurück auf {old_type} konvertieren."
        ));
      }
      SchemaChange::AddIndex { table_name, column_name, unique } => {
        let idx_name = format!("idx_{table_name}_{column_name}");
        let qi = quote_ident(&idx_name, dialect);
        let qt = quote_ident(table_name, dialect);
        let qc = quote_ident(column_name, dialect);
        let uniq = if *unique { "UNIQUE " } else { "" };
        up_lines.push(format!("CREATE {uniq}INDEX {qi} ON {qt} ({qc});"));
        let on = if matches!(dialect, SqlDialect::Mysql | SqlDialect::Mssql) {
          format!(" ON {qt}")
        } else { String::new() };
        let guard = if dialect == SqlDialect::Mysql { "" } else { "IF EXISTS " };
        down_lines.push(format!("DROP INDEX {guard}{qi}{on};"));
      }
      SchemaChange::DropIndex { table_name, column_name, unique } => {
        let idx_name = format!("idx_{table_name}_{column_name}");
        let qi = quote_ident(&idx_name, dialect);
        let qt = quote_ident(table_name, dialect);
        let qc = quote_ident(column_name, dialect);
        let uniq = if *unique { "UNIQUE " } else { "" };
        let on = if matches!(dialect, SqlDialect::Mysql | SqlDialect::Mssql) {
          format!(" ON {qt}")
        } else { String::new() };
        let guard = if dialect == SqlDialect::Mysql { "" } else { "IF EXISTS " };
        up_lines.push(format!("DROP INDEX {guard}{qi}{on};"));
        down_lines.push(format!("CREATE {uniq}INDEX {qi} ON {qt} ({qc});"));
      }
      SchemaChange::AddRelationship {
        from_table,
        from_field,
        to_table,
        to_field,
        ..
      } => {
        let fk_name = format!("fk_{to_table}_{to_field}");
        let qfk = quote_ident(&fk_name, dialect);
        let q_to = quote_ident(to_table, dialect);
        let q_to_f = quote_ident(to_field, dialect);
        let q_from = quote_ident(from_table, dialect);
        let q_from_f = quote_ident(from_field, dialect);
        up_lines.push(format!(
          "-- Bestandsdaten-Check: SELECT COUNT(*) FROM {q_to} WHERE {q_to_f} IS NOT NULL AND {q_to_f} NOT IN (SELECT {q_from_f} FROM {q_from});"
        ));
        if dialect != SqlDialect::Sqlite {
          up_lines.push(format!(
            "ALTER TABLE {q_to} ADD CONSTRAINT {qfk} FOREIGN KEY ({q_to_f}) REFERENCES {q_from} ({q_from_f});"
          ));
          down_lines.push(format!("ALTER TABLE {q_to} DROP CONSTRAINT {qfk};"));
        }
      }
      SchemaChange::DropRelationship { relationship_id, to_table, .. } => {
        up_lines.push(format!(
          "-- Beziehung {relationship_id} auf Tabelle {to_table} entfernt."
        ));
      }
    }
  }

  up_lines.push("COMMIT;".to_string());
  // Undo the operations in reverse order, keeping the header and BEGIN first.
  down_lines[2..].reverse();
  down_lines.push("COMMIT;".to_string());

  Ok(MigrationPlan {
    dialect,
    dry_run,
    allow_destructive,
    blocked_destructive,
    change_count: diff.changes.len(),
    warnings: diff.warnings.clone(),
    up_sql: up_lines.join("\n"),
    down_sql: down_lines.join("\n"),
  })
}

/// Generic model-vs-live-schema comparison reusable across SQLite, PostgreSQL, MySQL and MSSQL.
pub fn compare_model_against_live_schema(
  project: &DbspProject,
  source_label: &str,
  live_tables: &HashMap<String, HashSet<String>>,
) -> SchemaDriftReport {
  let mut items = Vec::new();
  let mut model_table_names = HashSet::new();

  for tbl in &project.data.tables {
    let tname = to_clean_snake(&tbl.name, "tbl");
    model_table_names.insert(tname.clone());
    match live_tables.get(&tname) {
      None => items.push(SchemaDriftItem {
        kind: "missing_table".into(),
        table_name: tname.clone(),
        column_name: None,
        detail: format!("Tabelle „{tname}“ existiert im .dbsp-Modell, fehlt aber in der Zieldatenbank."),
      }),
      Some(live_cols) => {
        let mut model_cols = HashSet::new();
        for f in &tbl.fields {
          let cname = to_clean_snake(&f.name, "col");
          model_cols.insert(cname.clone());
          if !live_cols.contains(&cname) {
            items.push(SchemaDriftItem {
              kind: "missing_column".into(),
              table_name: tname.clone(),
              column_name: Some(cname.clone()),
              detail: format!("Spalte „{tname}.{cname}“ fehlt in der Live-Tabelle."),
            });
          }
        }
        for lc in live_cols {
          if !model_cols.contains(lc) {
            items.push(SchemaDriftItem {
              kind: "extra_column".into(),
              table_name: tname.clone(),
              column_name: Some(lc.clone()),
              detail: format!("Unerwartete Spalte „{tname}.{lc}“ existiert in der Live-Datenbank, aber nicht im .dbsp-Modell."),
            });
          }
        }
      }
    }
  }

  for lt in live_tables.keys() {
    if !model_table_names.contains(lt) {
      items.push(SchemaDriftItem {
        kind: "extra_table".into(),
        table_name: lt.clone(),
        column_name: None,
        detail: format!("Unerwartete Tabelle „{lt}“ existiert in der Live-Datenbank, aber nicht im .dbsp-Modell."),
      });
    }
  }

  SchemaDriftReport {
    in_sync: items.is_empty(),
    sqlite_path: source_label.to_string(),
    items,
  }
}

/// Builds the dialect-specific `information_schema.columns` introspection query for PostgreSQL, MySQL and MSSQL.
pub fn build_information_schema_drift_query(dialect: SqlDialect, schema_name: &str) -> String {
  let safe_schema = schema_name.replace('\'', "''");
  match dialect {
    SqlDialect::Postgres => format!(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = '{safe_schema}' AND table_name NOT LIKE '_dbstudio_%' ORDER BY table_name, ordinal_position;"
    ),
    SqlDialect::Mysql => format!(
      "SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME NOT LIKE '_dbstudio_%' ORDER BY TABLE_NAME, ORDINAL_POSITION;"
    ),
    SqlDialect::Mssql => format!(
      "SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = '{safe_schema}' AND TABLE_NAME NOT LIKE '_dbstudio_%' ORDER BY TABLE_NAME, ORDINAL_POSITION;"
    ),
    SqlDialect::Sqlite => "SELECT m.name AS table_name, p.name AS column_name FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%' AND m.name NOT LIKE '_dbstudio_%';".to_string(),
  }
}

/// Computes a SchemaDriftReport from `(table_name, column_name)` pairs fetched from `information_schema.columns`.
pub fn detect_drift_from_information_schema_rows(
  project: &DbspProject,
  dialect: SqlDialect,
  rows: &[(String, String)],
) -> SchemaDriftReport {
  let mut live_tables: HashMap<String, HashSet<String>> = HashMap::new();
  for (tbl, col) in rows {
    let t = tbl.trim().to_lowercase();
    let c = col.trim().to_lowercase();
    if t.is_empty() || t.starts_with("_dbstudio_") {
      continue;
    }
    live_tables.entry(t).or_default().insert(c);
  }
  compare_model_against_live_schema(project, &format!("live:{:?}", dialect).to_lowercase(), &live_tables)
}

/// Detects schema drift between a .dbsp project model and a live SQLite database file.
pub fn detect_sqlite_schema_drift(
  project: &DbspProject,
  sqlite_path: &Path,
) -> Result<SchemaDriftReport, String> {
  let conn = Connection::open(sqlite_path)
    .map_err(|e| format!("Konnte SQLite-Datenbank nicht öffnen ({}): {e}", sqlite_path.display()))?;

  let mut live_tables: HashMap<String, HashSet<String>> = HashMap::new();
  {
    let mut stmt = conn
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_dbstudio_%'")
      .map_err(|e| e.to_string())?;
    let names: Vec<String> = stmt
      .query_map([], |row| row.get::<_, String>(0))
      .map_err(|e| e.to_string())?
      .filter_map(Result::ok)
      .collect();

    for name in names {
      let mut cols = HashSet::new();
      let pragma = format!("PRAGMA table_info(\"{}\")", name.replace('"', "\"\""));
      let mut p_stmt = conn.prepare(&pragma).map_err(|e| e.to_string())?;
      let col_names = p_stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?;
      for c in col_names.flatten() {
        cols.insert(c.to_lowercase());
      }
      live_tables.insert(name.to_lowercase(), cols);
    }
  }

  let mut report = compare_model_against_live_schema(project, &sqlite_path.display().to_string(), &live_tables);
  // Identical column names can hide legacy NUMERIC amounts or a different unit.
  for table in &project.data.tables {
    let name = to_clean_snake(&table.name, "tbl");
    let Some(cols) = live_tables.get(&name) else { continue };
    if !table.fields.iter().any(|f| money::scale(f).is_some()) {
      continue;
    }
    let ddl: String = conn.query_row(
      "SELECT sql FROM sqlite_master WHERE type='table' AND name=?1 COLLATE NOCASE",
      [&name], |row| row.get(0),
    ).map_err(|e| e.to_string())?;
    for field in &table.fields {
      let Some(scale) = money::scale(field) else { continue };
      let col = to_clean_snake(&field.name, "col");
      let marker = money::declaration(&format!(r#""{col}""#), scale);
      if cols.contains(&col) && !ddl.contains(&marker) {
        report.items.push(SchemaDriftItem {
          kind: "money_scale".into(),
          table_name: name.clone(),
          column_name: Some(col.clone()),
          detail: format!("„{name}.{col}“: INTEGER mit Skala {scale} nicht bestätigt. Bestehende Beträge vor Verwendung prüfen und umrechnen."),
        });
      }
    }
  }
  report.in_sync = report.items.is_empty();
  Ok(report)
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::codegen::dbsp_schema::parse_dbsp_str;
  use tempfile::tempdir;

  #[test]
  fn semantic_diff_preserves_renames_via_stable_ids_and_guards_destructive_drops() {
    let v1 = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p1",
      "name": "Shop",
      "data": {
        "tables": [
          {
            "id": "t_cust",
            "name": "Kunden",
            "fields": [
              { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f_name", "name": "Vorname", "type": "VARCHAR", "length": 80 },
              { "id": "f_old", "name": "AltFeld", "type": "TEXT" }
            ]
          }
        ]
      }
    }"#).unwrap();

    let v2 = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p1",
      "name": "Shop",
      "data": {
        "tables": [
          {
            "id": "t_cust",
            "name": "KundenStamm",
            "fields": [
              { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f_name", "name": "Rufname", "type": "VARCHAR", "length": 80 },
              { "id": "f_req", "name": "Steuernummer", "type": "VARCHAR", "allowNull": false, "isIndexed": true }
            ]
          }
        ]
      }
    }"#).unwrap();

    let diff = compute_semantic_diff(&v1, &v2);
    assert_eq!(diff.destructive_count, 1); // f_old dropped
    assert!(diff.changes.iter().any(|c| matches!(
      c,
      SchemaChange::RenameTable { old_name, new_name, .. }
      if old_name == "kunden" && new_name == "kunden_stamm"
    )));
    assert!(diff.changes.iter().any(|c| matches!(
      c,
      SchemaChange::RenameColumn { old_name, new_name, .. }
      if old_name == "vorname" && new_name == "rufname"
    )));
    assert!(diff.warnings.iter().any(|w| w.contains("PFLICHTFELD")));

    let safe_plan = generate_migration_plan(&v2, &diff, SqlDialect::Postgres, false, true).unwrap();
    assert!(safe_plan.blocked_destructive);
    assert!(safe_plan.up_sql.contains("ALTER TABLE \"kunden\" RENAME TO \"kunden_stamm\";"));
    assert!(safe_plan.up_sql.contains("ALTER TABLE \"kunden_stamm\" RENAME COLUMN \"vorname\" TO \"rufname\";"));
    assert!(safe_plan.up_sql.contains("-- BLOCKED (erfordert --allow-destructive): ALTER TABLE \"kunden_stamm\" DROP COLUMN \"alt_feld\";"));
    assert!(safe_plan.up_sql.contains("CREATE INDEX \"idx_kunden_stamm_steuernummer\""));

    let forced_plan = generate_migration_plan(&v2, &diff, SqlDialect::Postgres, true, true).unwrap();
    assert!(!forced_plan.blocked_destructive);
    assert!(forced_plan.up_sql.contains("\nALTER TABLE \"kunden_stamm\" DROP COLUMN \"alt_feld\";"));
  }

  #[test]
  fn detects_drift_against_live_sqlite_database() {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("live.sqlite");
    let conn = Connection::open(&db_path).unwrap();
    conn
      .execute_batch(
        "CREATE TABLE kunden (id INTEGER PRIMARY KEY, extra_col TEXT);
         CREATE TABLE schatten_tabelle (id INTEGER PRIMARY KEY);",
      )
      .unwrap();
    drop(conn);

    let project = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_drift",
      "name": "DriftTest",
      "data": {
        "tables": [
          {
            "id": "t1",
            "name": "Kunden",
            "fields": [
              { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f2", "name": "email", "type": "VARCHAR" }
            ]
          },
          {
            "id": "t2",
            "name": "Rechnungen",
            "fields": [
              { "id": "f3", "name": "id", "type": "INTEGER", "isPrimaryKey": true }
            ]
          }
        ]
      }
    }"#).unwrap();

    let report = detect_sqlite_schema_drift(&project, &db_path).unwrap();
    assert!(!report.in_sync);
    assert!(report.items.iter().any(|i| i.kind == "missing_column" && i.column_name.as_deref() == Some("email")));
    assert!(report.items.iter().any(|i| i.kind == "extra_column" && i.column_name.as_deref() == Some("extra_col")));
    assert!(report.items.iter().any(|i| i.kind == "missing_table" && i.table_name == "rechnungen"));
    assert!(report.items.iter().any(|i| i.kind == "extra_table" && i.table_name == "schatten_tabelle"));
  }

  #[test]
  fn detects_drift_from_postgres_mysql_mssql_information_schema_rows() {
    let project = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_pg",
      "name": "PgDrift",
      "data": {
        "tables": [
          {
            "id": "t1",
            "name": "Kunden",
            "fields": [
              { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f2", "name": "email", "type": "VARCHAR" }
            ]
          }
        ]
      }
    }"#).unwrap();

    assert!(build_information_schema_drift_query(SqlDialect::Postgres, "public").contains("information_schema.columns"));
    assert!(build_information_schema_drift_query(SqlDialect::Mysql, "app_db").contains("TABLE_SCHEMA = 'app_db'"));
    assert!(build_information_schema_drift_query(SqlDialect::Mssql, "dbo").contains("INFORMATION_SCHEMA.COLUMNS"));

    let rows = vec![
      ("kunden".to_string(), "id".to_string()),
      ("kunden".to_string(), "legacy_code".to_string()),
    ];
    let drift = detect_drift_from_information_schema_rows(&project, SqlDialect::Postgres, &rows);
    assert!(!drift.in_sync);
    assert!(drift.items.iter().any(|i| i.kind == "missing_column" && i.column_name.as_deref() == Some("email")));
    assert!(drift.items.iter().any(|i| i.kind == "extra_column" && i.column_name.as_deref() == Some("legacy_code")));
  }

  #[test]
  fn sqlite_rollback_reverses_dependent_changes_and_preserves_rows() {
    let old = parse_dbsp_str(r#"{"id":"p","name":"Demo","data":{"tables":[
      {"id":"t","name":"clients","fields":[{"id":"a","name":"title","type":"TEXT","isUnique":true}]}
    ]}}"#).unwrap();
    let new = parse_dbsp_str(r#"{"id":"p","name":"Demo","data":{"tables":[
      {"id":"t","name":"customers","fields":[
        {"id":"a","name":"label","type":"TEXT","isIndexed":true},
        {"id":"b","name":"fee","type":"MONEY","isIndexed":true,"defaultValue":"1.23"}]},
      {"id":"u","name":"payments","fields":[{"id":"c","name":"amount","type":"CURRENCY"}]}
    ]}}"#).unwrap();
    let diff = compute_semantic_diff(&old, &new);
    let plan = generate_migration_plan(&new, &diff, SqlDialect::Sqlite, false, true).unwrap();
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch("CREATE TABLE clients(title TEXT); CREATE UNIQUE INDEX idx_clients_title ON clients(title); INSERT INTO clients VALUES ('Müller'), ('Bauer');").unwrap();
    for _ in 0..2 {
      db.execute_batch(&plan.up_sql).unwrap();
      assert_eq!(db.query_row("SELECT SUM(fee) FROM customers", [], |r| r.get::<_, i64>(0)).unwrap(), 24600);
      assert_eq!(db.query_row("SELECT COUNT(*) FROM pragma_index_list('customers')", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
      db.execute_batch(&plan.down_sql).unwrap();
      assert_eq!(db.query_row("SELECT group_concat(title) FROM clients", [], |r| r.get::<_, String>(0)).unwrap(), "Müller,Bauer");
      assert_eq!(db.query_row("SELECT COUNT(*) FROM sqlite_master WHERE type IN ('table','index')", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
      assert!(db.execute("INSERT INTO clients VALUES ('Bauer')", []).is_err());
    }
    // A conflicting index must permit transaction rollback without partial renames.
    db.execute_batch("CREATE INDEX idx_customers_fee ON clients(title)").unwrap();
    assert!(db.execute_batch(&plan.up_sql).is_err());
    db.execute_batch("ROLLBACK").unwrap();
    assert_eq!(db.query_row("SELECT COUNT(title) FROM clients", [], |r| r.get::<_, i64>(0)).unwrap(), 2);
  }

  #[test]
  fn sqlite_money_migration_scales_defaults_for_existing_and_new_tables() {
    let v1 = parse_dbsp_str(r#"{"id":"p","name":"Shop","data":{"tables":[
      {"id":"a","name":"orders","fields":[{"id":"id","name":"id","type":"INTEGER"}]}
    ]}}"#).unwrap();
    let v2 = parse_dbsp_str(r#"{"id":"p","name":"Shop","data":{"tables":[
      {"id":"a","name":"orders","fields":[{"id":"id","name":"id","type":"INTEGER"},
        {"id":"m","name":"price","type":"SMALLMONEY","scale":2,"defaultValue":12.34,"allowNull":false}]},
      {"id":"b","name":"fees","fields":[{"id":"f","name":"fee","type":"CURRENCY","defaultValue":"-0.0001"}]}
    ]}}"#).unwrap();
    let diff = compute_semantic_diff(&v1, &v2);
    let plan = generate_migration_plan(&v2, &diff, SqlDialect::Sqlite, false, true).unwrap();
    let dir = tempdir().unwrap();
    let path = dir.path().join("prices.sqlite");
    let db = Connection::open(&path).unwrap();
    db.execute_batch("CREATE TABLE orders(id INTEGER); INSERT INTO orders VALUES (1);").unwrap();
    db.execute_batch(&plan.up_sql).unwrap();
    assert!(detect_sqlite_schema_drift(&v2, &path).unwrap().in_sync);
    db.execute_batch("INSERT INTO fees DEFAULT VALUES").unwrap();
    assert_eq!(db.query_row("SELECT price, fee FROM orders, fees", [], |r|
      Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).unwrap(), (1234, -1));
    assert!(db.execute_batch("UPDATE orders SET price = 1.23").is_err());
    db.execute_batch(&plan.down_sql).unwrap();
    db.execute_batch("ALTER TABLE orders ADD COLUMN price NUMERIC").unwrap();
    let report = detect_sqlite_schema_drift(&v2, &path).unwrap();
    assert!(report.items.iter().any(|item| item.kind == "money_scale"));
  }

  #[test]
  fn migration_plan_is_100_percent_deterministic_and_uses_fixed_point_for_sqlite_currency() {
    let v1 = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_det",
      "name": "DetShop",
      "data": {
        "tables": [
          { "id": "t_a", "name": "Kunden", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] },
          { "id": "t_b", "name": "Alt", "fields": [{ "id": "f2", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] }
        ]
      }
    }"#).unwrap();

    let v2 = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_det",
      "name": "DetShop",
      "data": {
        "tables": [
          {
            "id": "t_a",
            "name": "Kunden",
            "fields": [
              { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f3", "name": "guthaben_eur", "type": "CURRENCY" },
              { "id": "f4", "name": "rabatt_pct", "type": "DECIMAL" }
            ]
          },
          {
            "id": "t_c",
            "name": "Bestellungen",
            "fields": [
              { "id": "f5", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f6", "name": "kunde_id", "type": "INTEGER", "isIndexed": true },
              { "id": "f7", "name": "betrag", "type": "CURRENCY" }
            ]
          }
        ],
        "relationships": [
          { "id": "r1", "fromTableId": "t_a", "fromFieldId": "f1", "toTableId": "t_c", "toFieldId": "f6", "type": "1:N" }
        ]
      }
    }"#).unwrap();

    let baseline_diff = compute_semantic_diff(&v1, &v2);
    let baseline_plan = generate_migration_plan(&v2, &baseline_diff, SqlDialect::Sqlite, false, true).unwrap();

    assert!(baseline_plan.up_sql.contains("\"guthaben_eur\" INTEGER /* scale=4 */"));
    assert!(baseline_plan.up_sql.contains("\"rabatt_pct\" NUMERIC"));
    assert!(baseline_plan.up_sql.contains("\"betrag\" INTEGER /* scale=4 */"));
    assert!(!baseline_plan.up_sql.contains("REAL"));

    // B4: 50 consecutive runs must produce byte-identical up_sql & down_sql
    for _ in 0..50 {
      let d = compute_semantic_diff(&v1, &v2);
      let p = generate_migration_plan(&v2, &d, SqlDialect::Sqlite, false, true).unwrap();
      assert_eq!(p.up_sql, baseline_plan.up_sql);
      assert_eq!(p.down_sql, baseline_plan.down_sql);
    }
  }
}
