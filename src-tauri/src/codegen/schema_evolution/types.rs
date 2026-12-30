use crate::codegen::dbsp_schema::DbspField;
use serde::Serialize;
use serde_json::Value;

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

pub(super) fn quote_ident(ident: &str, dialect: SqlDialect) -> String {
  match dialect {
    SqlDialect::Mysql => format!("`{}`", ident.replace('`', "``")),
    SqlDialect::Mssql => format!("[{}]", ident.replace(']', "]]")),
    SqlDialect::Sqlite | SqlDialect::Postgres => format!("\"{}\"", ident.replace('"', "\"\"")),
  }
}

pub(super) fn map_sql_type(field: &DbspField, dialect: SqlDialect) -> String {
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

pub(super) fn format_default_literal(val: &Value) -> Option<String> {
  match val {
    Value::Null => None,
    Value::Bool(b) => Some(if *b { "1".into() } else { "0".into() }),
    Value::Number(n) => Some(n.to_string()),
    Value::String(s) => Some(format!("'{}'", s.replace('\'', "''"))),
    _ => None,
  }
}
