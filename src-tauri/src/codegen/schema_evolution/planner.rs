use super::types::{
  format_default_literal, map_sql_type, quote_ident, MigrationPlan, SchemaChange,
  SemanticSchemaDiff, SqlDialect,
};
use crate::codegen::dbsp_schema::{DbspProject, DbspTable};
use crate::codegen::money;
use crate::codegen::templates::to_clean_snake;
use std::collections::HashMap;

pub fn generate_migration_plan(
  v2: &DbspProject,
  diff: &SemanticSchemaDiff,
  dialect: SqlDialect,
  allow_destructive: bool,
  dry_run: bool,
) -> Result<MigrationPlan, String> {
  let blocked_destructive = diff.destructive_count > 0 && !allow_destructive;
  let begin_tx = match dialect {
    SqlDialect::Mysql => "START TRANSACTION;",
    SqlDialect::Sqlite | SqlDialect::Postgres | SqlDialect::Mssql => "BEGIN TRANSACTION;",
  };
  let mut up_lines = vec![
    format!("-- DB Studio Schema Evolution Migration ({:?})", dialect),
    format!("-- Summary: {}", diff.summary),
    if dry_run {
      "-- Mode: DRY-RUN (keine Datenbank wurde verändert)".to_string()
    } else {
      "-- Mode: APPLY".to_string()
    },
    begin_tx.to_string(),
  ];
  let mut down_lines = vec![
    format!("-- DB Studio Rollback Plan ({:?})", dialect),
    begin_tx.to_string(),
  ];

  let v2_by_id: HashMap<&str, &DbspTable> =
    v2.data.tables.iter().map(|t| (t.id.as_str(), t)).collect();

  for change in &diff.changes {
    match change {
      SchemaChange::CreateTable { table_id, table_name, .. } => {
        let qt = quote_ident(table_name, dialect);
        if let Some(tbl) = v2_by_id.get(table_id.as_str()) {
          let pk_cols: Vec<String> = tbl
            .fields
            .iter()
            .filter(|f| f.is_primary_key.unwrap_or(false))
            .map(|f| quote_ident(&to_clean_snake(&f.name, "col"), dialect))
            .collect();
          let is_composite_pk = pk_cols.len() > 1;
          let mut cols: Vec<String> = tbl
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
              let is_pk = f.is_primary_key.unwrap_or(false);
              let pk = if is_pk && !is_composite_pk { " PRIMARY KEY" } else { "" };
              let nn = if (is_pk && is_composite_pk) || (!f.allow_null.unwrap_or(true) && !is_pk) {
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
          if is_composite_pk {
            cols.push(format!("  PRIMARY KEY ({})", pk_cols.join(", ")));
          }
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
        match dialect {
          SqlDialect::Mssql => {
            up_lines.push(format!("ALTER TABLE {qt} ADD {qc} {st}{nn}{def};"));
          }
          _ => {
            up_lines.push(format!("ALTER TABLE {qt} ADD COLUMN {qc} {st}{nn}{def};"));
          }
        }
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
        } else {
          String::new()
        };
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
        } else {
          String::new()
        };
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
          match dialect {
            SqlDialect::Mysql => {
              down_lines.push(format!("ALTER TABLE {q_to} DROP FOREIGN KEY {qfk};"));
            }
            _ => {
              down_lines.push(format!("ALTER TABLE {q_to} DROP CONSTRAINT {qfk};"));
            }
          }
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
