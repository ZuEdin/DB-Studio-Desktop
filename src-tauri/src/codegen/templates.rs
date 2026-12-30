use super::money;
use super::dbsp_schema::{DbspField, DbspProject};
use super::frontend_ui::generate_frontend_ui_files;
use super::writer::GeneratedFileEntry;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StackTarget {
  PythonReact,
  LaravelReact,
  DotnetReact,
  NodeAngular,
  NodeVue,
}

impl StackTarget {
  pub fn parse(raw: &str) -> Result<Self, String> {
    match raw.trim().to_lowercase().as_str() {
      "python-react" | "python" | "fastapi" => Ok(Self::PythonReact),
      "laravel-react" | "laravel" | "php" => Ok(Self::LaravelReact),
      "dotnet-react" | "dotnet" | "csharp" | "blazor" => Ok(Self::DotnetReact),
      "node-angular" | "angular" => Ok(Self::NodeAngular),
      "node-vue" | "vue" | "node" => Ok(Self::NodeVue),
      other => Err(format!(
        "Unbekannter Stack „{other}“. Unterstützt: python-react, laravel-react, dotnet-react, node-angular, node-vue"
      )),
    }
  }

  pub fn as_str(&self) -> &'static str {
    match self {
      Self::PythonReact => "python-react",
      Self::LaravelReact => "laravel-react",
      Self::DotnetReact => "dotnet-react",
      Self::NodeAngular => "node-angular",
      Self::NodeVue => "node-vue",
    }
  }
}

const RESERVED_IDENTIFIERS: &[&str] = &[
  // SQL reserved keywords
  "select", "from", "where", "order", "group", "having", "limit", "offset", "join", "inner", "left", "right",
  "outer", "on", "as", "and", "or", "not", "in", "is", "null", "true", "false", "table", "column", "index",
  "view", "trigger", "create", "alter", "drop", "insert", "into", "values", "update", "set", "delete",
  "primary", "foreign", "key", "references", "constraint", "check", "default", "unique", "distinct", "union",
  "case", "when", "then", "else", "end", "user", "role", "grant", "revoke", "begin", "commit", "rollback",
  // Programming language keywords (C#, TypeScript, Python, PHP)
  "class", "interface", "struct", "enum", "namespace", "function", "def", "return", "import", "export",
  "public", "private", "protected", "static", "void", "const", "let", "var", "new", "this", "super",
  "switch", "break", "continue", "for", "while", "do", "try", "catch", "finally", "throw", "async", "await",
  "yield", "lambda", "pass", "with", "global", "nonlocal", "typeof", "instanceof", "package",
];

fn is_reserved_identifier(name: &str) -> bool {
  RESERVED_IDENTIFIERS.contains(&name)
}

fn transliterate_german(input: &str) -> String {
  let mut out = String::with_capacity(input.len());
  for ch in input.chars() {
    match ch {
      'Ä' => out.push_str("Ae"),
      'Ö' => out.push_str("Oe"),
      'Ü' => out.push_str("Ue"),
      'ä' => out.push_str("ae"),
      'ö' => out.push_str("oe"),
      'ü' => out.push_str("ue"),
      'ß' => out.push_str("ss"),
      other => out.push(other),
    }
  }
  out
}

pub fn to_clean_snake(input: &str, fallback_prefix: &str) -> String {
  let transliterated = transliterate_german(input);
  let trimmed = transliterated.trim();
  if trimmed.is_empty() {
    return fallback_prefix.to_string();
  }

  let chars: Vec<char> = trimmed.chars().collect();
  let mut with_boundaries = String::with_capacity(chars.len() + 8);
  for i in 0..chars.len() {
    let ch = chars[i];
    if i > 0 && ch.is_ascii_uppercase() {
      let prev = chars[i - 1];
      let next_is_lower = chars.get(i + 1).is_some_and(|c| c.is_ascii_lowercase());
      if prev.is_ascii_lowercase()
        || prev.is_ascii_digit()
        || (prev.is_ascii_uppercase() && next_is_lower)
      {
        with_boundaries.push('_');
      }
    }
    with_boundaries.push(ch);
  }

  let mut out = String::with_capacity(with_boundaries.len());
  for ch in with_boundaries.chars() {
    if ch.is_ascii_alphanumeric() {
      out.push(ch.to_ascii_lowercase());
    } else if !out.ends_with('_') {
      out.push('_');
    }
  }
  let cleaned = out.trim_matches('_').to_string();
  if cleaned.is_empty() {
    return fallback_prefix.to_string();
  }
  if cleaned.chars().next().is_some_and(|c| c.is_ascii_digit()) || is_reserved_identifier(&cleaned) {
    format!("{fallback_prefix}_{cleaned}")
  } else {
    cleaned
  }
}

fn to_snake(input: &str) -> String {
  to_clean_snake(input, "tbl")
}

fn to_col_snake(input: &str) -> String {
  to_clean_snake(input, "col")
}

fn to_pascal(input: &str) -> String {
  to_snake(input)
    .split('_')
    .filter(|s| !s.is_empty())
    .map(|part| {
      let mut chars = part.chars();
      match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
        None => String::new(),
      }
    })
    .collect()
}

fn sql_type(field: &DbspField) -> &'static str {
  match field.field_type.trim().to_uppercase().as_str() {
    "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" => "INTEGER",
    "DECIMAL" | "NUMERIC" => "NUMERIC",
    "CURRENCY" | "MONEY" | "SMALLMONEY" => "INTEGER",
    "DOUBLE" | "FLOAT" | "REAL" => "REAL",
    "BOOLEAN" | "BOOL" => "INTEGER",
    _ => "TEXT",
  }
}

fn generate_schema_sql(project: &DbspProject) -> Result<String, String> {
  let mut sql = format!(
    "-- Generated by DB Studio Pro Rust Codegen (Phase H4)\n-- Project: {}\n\n",
    project.name.replace(['\r', '\n'], " ")
  );
  for table in &project.data.tables {
    let tname = to_snake(&table.name);
    sql.push_str(&format!("CREATE TABLE IF NOT EXISTS \"{tname}\" (\n"));
    let mut cols: Vec<String> = table
      .fields
      .iter()
      .map(|f| {
        let cname = to_col_snake(&f.name);
        if let Some(scale) = money::scale(f) {
          return money::column(f, &format!(r#""{cname}""#), scale).map(|sql| format!("  {sql}"));
        }
        let stype = sql_type(f);
        let pk = if f.is_primary_key.unwrap_or(false) { " PRIMARY KEY" } else { "" };
        let ai = if f.is_auto_increment.unwrap_or(false) && stype == "INTEGER" { " AUTOINCREMENT" } else { "" };
        let nn = if !f.allow_null.unwrap_or(true) && !f.is_primary_key.unwrap_or(false) { " NOT NULL" } else { "" };
        Ok(format!("  \"{cname}\" {stype}{pk}{ai}{nn}"))
      })
      .collect::<Result<_, String>>()?;
    for rel in project.data.relationships.iter().filter(|r| r.to_table_id == table.id) {
      let parent = project.data.tables.iter().find(|t| t.id == rel.from_table_id)
        .ok_or_else(|| format!("Unbekannte Elterntabelle: {}", rel.id))?;
      let parent_key = parent.fields.iter().find(|f| f.id == rel.from_field_id)
        .ok_or_else(|| format!("Unbekannter Elternschlüssel: {}", rel.id))?;
      let fk = table.fields.iter().find(|f| f.id == rel.to_field_id)
        .ok_or_else(|| format!("Unbekannter Fremdschlüssel: {}", rel.id))?;
      let rule = |action: Option<&str>| match action {
        Some("CASCADE") => "CASCADE",
        Some("SET NULL") => "SET NULL",
        Some("NO ACTION") => "NO ACTION",
        _ => "RESTRICT",
      };
      cols.push(format!("  FOREIGN KEY (\"{}\") REFERENCES \"{}\"(\"{}\") ON DELETE {} ON UPDATE {}",
        to_col_snake(&fk.name), to_snake(&parent.name), to_col_snake(&parent_key.name),
        rule(rel.on_delete.as_deref()), rule(rel.on_update.as_deref())));
    }
    sql.push_str(&cols.join(",\n"));
    sql.push_str("\n);\n\n");
  }
  // Phase 4A Make-Table & Action-Query system tables
  sql.push_str(
    "CREATE TABLE IF NOT EXISTS \"_dbstudio_make_table_ownership\" (\n  \"target_table\" TEXT PRIMARY KEY,\n  \"query_id\" TEXT NOT NULL,\n  \"created_at\" TEXT NOT NULL\n);\n\n\
     CREATE TABLE IF NOT EXISTS \"_dbstudio_make_table_backups\" (\n  \"id\" TEXT PRIMARY KEY,\n  \"query_id\" TEXT NOT NULL,\n  \"backup_table\" TEXT NOT NULL,\n  \"row_count\" INTEGER NOT NULL,\n  \"created_at\" TEXT NOT NULL\n);\n\n\
     CREATE TABLE IF NOT EXISTS \"_dbstudio_make_table_audit\" (\n  \"id\" TEXT PRIMARY KEY,\n  \"query_id\" TEXT NOT NULL,\n  \"trigger\" TEXT NOT NULL,\n  \"status\" TEXT NOT NULL,\n  \"reason_code\" TEXT,\n  \"affected_rows\" INTEGER DEFAULT 0,\n  \"executed_at\" TEXT NOT NULL\n);\n",
  );
  sql.push_str("CREATE TABLE IF NOT EXISTS _dbstudio_dry_runs (token TEXT PRIMARY KEY, query_id TEXT NOT NULL, fingerprint TEXT NOT NULL, affected INTEGER NOT NULL, expires INTEGER NOT NULL);\n");
  Ok(sql)
}

pub(super) fn select_columns(table: &super::dbsp_schema::DbspTable) -> String {
  table.fields.iter().map(|f| {
    let name = to_col_snake(&f.name);
    match money::scale(f) {
      Some(scale) => money::projection(&format!(r#""{name}""#), scale),
      None => format!(r#""{name}""#),
    }
  }).collect::<Vec<_>>().join(", ")
}

fn generate_python_fastapi(project: &DbspProject, files: &mut Vec<GeneratedFileEntry>) {
  files.push(GeneratedFileEntry::generated(
    "backend/generated/routes.py", include_str!("runtime/routes.py"),
  ));
  files.push(GeneratedFileEntry::custom_scaffold(
    "backend/custom/business_rules.py",
    "# Custom business rules (NEVER overwritten by DB Studio incremental regeneration).\n\
     from fastapi import APIRouter\n\n\
     custom_router = APIRouter()\n\n\
     def before_create(entity: str, payload: dict) -> dict:\n    return payload\n",
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/main.py",
    format!(
      "from fastapi import FastAPI\nfrom generated.routes import router as generated_router\nfrom custom.business_rules import custom_router\n\n\
       app = FastAPI(title={})\napp.include_router(generated_router)\napp.include_router(custom_router)\n",
      serde_json::Value::String(project.name.clone())
    ),
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/requirements.txt",
    "fastapi>=0.115.0\nuvicorn>=0.32.0\n",
  ));
}

fn generate_laravel(files: &mut Vec<GeneratedFileEntry>) {
  files.push(GeneratedFileEntry::generated(
    "backend/generated/routes_api.php", include_str!("runtime/routes_api.php"),
  ));
  files.push(GeneratedFileEntry::generated("backend/composer.json", r#"{
    "name": "dbstudio/generated-api",
    "require": { "php": "^8.2", "ext-pdo_sqlite": "*", "laravel/framework": "^12.0" }
  }"#));
  files.push(GeneratedFileEntry::generated("backend/bootstrap/app.php", r#"<?php
use Illuminate\Foundation\Application;
return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(api: __DIR__.'/../routes/api.php')
    ->withMiddleware()
    ->withExceptions()
    ->create();
"#));
  files.push(GeneratedFileEntry::generated("backend/public/index.php", r#"<?php
use Illuminate\Http\Request;
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->handleRequest(Request::capture());
"#));
  for dir in ["bootstrap/cache", "storage/framework/views", "storage/framework/cache", "storage/framework/sessions", "storage/logs"] {
    files.push(GeneratedFileEntry::generated(format!("backend/{dir}/.gitignore"), "*\n!.gitignore\n"));
  }
  files.push(GeneratedFileEntry::custom_scaffold(
    "backend/Custom/routes_custom.php",
    "<?php\n// Custom Laravel routes & overrides (NEVER overwritten by DB Studio incremental regeneration).\n",
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/routes/api.php",
    "<?php\nrequire __DIR__ . '/../generated/routes_api.php';\nif (file_exists(__DIR__ . '/../Custom/routes_custom.php')) { require __DIR__ . '/../Custom/routes_custom.php'; }\n",
  ));
}

fn generate_dotnet(project: &DbspProject, files: &mut Vec<GeneratedFileEntry>) {
  files.push(GeneratedFileEntry::generated(
    "backend/App.csproj",
    r#"<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.Data.Sqlite" Version="10.0.0" />
    <PackageReference Include="SQLitePCLRaw.bundle_e_sqlite3" Version="3.0.5" />
    <PackageReference Include="SourceGear.sqlite3" Version="3.55.0" />
  </ItemGroup>
</Project>
"#,
  ));
  for table in &project.data.tables {
    let pascal = to_pascal(&table.name);
    let props: String = table
      .fields
      .iter()
      .map(|f| {
        let fp = to_pascal(&f.name);
        let cs_type = match sql_type(f) {
          _ if money::scale(f).is_some() && f.allow_null.unwrap_or(true) => "long?",
          "INTEGER" => "long",
          "NUMERIC" | "REAL" => "decimal",
          _ => "string?",
        };
        format!("    public {cs_type} {fp} {{ get; set; }}\n")
      })
      .collect();

    files.push(GeneratedFileEntry::generated(
      format!("backend/Generated/Models/{pascal}.g.cs"),
      format!(
        "// AUTO-GENERATED by DB Studio Pro — extend via partial class in Custom/Models/{pascal}.cs\n\
         #nullable enable\nnamespace App.Generated.Models;\n\n\
         public partial class {pascal}\n{{\n{props}}}\n"
      ),
    ));
    files.push(GeneratedFileEntry::custom_scaffold(
      format!("backend/Custom/Services/{pascal}Service.cs"),
      format!(
        "// Custom domain service for {pascal} (NEVER overwritten by DB Studio incremental regeneration).\n\
         namespace App.Custom.Services;\n\n\
         public interface I{pascal}Service {{ }}\n\
         public class {pascal}Service : I{pascal}Service {{ }}\n"
      ),
    ));
  }
  files.push(GeneratedFileEntry::generated(
    "backend/Generated/Endpoints/GeneratedEndpoints.g.cs", include_str!("runtime/GeneratedEndpoints.g.cs"),
  ));
  files.push(GeneratedFileEntry::custom_scaffold(
    "backend/Custom/Extensions/CustomAppExtensions.cs",
    "// Custom DI & endpoint registrations (NEVER overwritten by DB Studio incremental regeneration).\n\
     namespace App.Custom.Extensions;\n\n\
     public static class CustomAppExtensions\n{\n\
         public static void MapCustomApi(WebApplication app) { }\n\
     }\n",
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/Program.cs",
    "using App.Generated.Endpoints;\nusing App.Custom.Extensions;\n\n\
     var builder = WebApplication.CreateBuilder(args);\nvar app = builder.Build();\n\
     GeneratedEndpoints.MapGeneratedApi(app);\nCustomAppExtensions.MapCustomApi(app);\napp.Run();\n",
  ));
}

fn generate_node_express(files: &mut Vec<GeneratedFileEntry>) {
  files.push(GeneratedFileEntry::generated(
    "backend/package.json",
    r#"{"type":"module","engines":{"node":">=24"},"scripts":{"start":"node server.js"},"dependencies":{"express":"^5.1.0"}}"#,
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/generated/routes.js", include_str!("runtime/routes.js"),
  ));
  files.push(GeneratedFileEntry::custom_scaffold(
    "backend/custom/businessRules.js",
    "// Custom Express routes & business rules (NEVER overwritten by DB Studio incremental regeneration).\n\
     export function registerCustomRoutes(_app) {}\n",
  ));
  files.push(GeneratedFileEntry::generated(
    "backend/server.js",
    "import express from 'express';\nimport { registerGeneratedRoutes } from './generated/routes.js';\nimport { registerCustomRoutes } from './custom/businessRules.js';\n\n\
     const app = express();\napp.use(express.json());\nregisterGeneratedRoutes(app);\nregisterCustomRoutes(app);\napp.listen(process.env.PORT || 3001, process.env.HOST || '127.0.0.1');\n",
  ));
}

pub fn generate_stack_files(project: &DbspProject, stack: StackTarget) -> Result<Vec<GeneratedFileEntry>, String> {
  let mut files = Vec::new();
  files.push(GeneratedFileEntry::generated(
    "database/schema.sql",
    generate_schema_sql(project)?,
  ));
  files.push(GeneratedFileEntry::generated("backend/api.json", super::api::compile(project)?));
  files.push(GeneratedFileEntry::generated(
    ".env.example", "# Set a random bearer token in the server environment. Never commit it.\nDBSTUDIO_API_TOKEN=\n",
  ));
  files.push(GeneratedFileEntry::generated(
    "README.md",
    format!(
      "# {}\n\nGenerated deterministically by DB Studio Pro Rust Codegen (`{}`).\n- Tables: {}\n- Queries: {}\n- Forms: {}\n- Reports: {}\n\n## Running the API\nInitialize backend/database.sqlite from database/schema.sql before starting. Set DBSTUDIO_API_TOKEN in the server environment and use Authorization: Bearer TOKEN. This is a private single-operator API. Demo login is disabled. Start in backend/ using the matching command below.\n\n## SQLite money\nCURRENCY, MONEY and SMALLMONEY store signed 64-bit integers. See scale in schema.sql. At scale 4, 12.34 is stored as 123400. Bind scaled integers, sum in SQLite and expose decimal strings in JSON. Rebuild and explicitly convert legacy databases before use. CREATE TABLE IF NOT EXISTS does not upgrade existing columns.\n\n## Layer Separation\n- `Generated/` / `generated/`: Owned by DB Studio (safely updated via `--incremental`).\n- `Custom/` / `custom/`: Owned by your team (never overwritten on regeneration).\n",
      project.name,
      stack.as_str(),
      project.data.tables.len(),
      project.data.queries.len(),
      project.data.forms.len(),
      project.data.reports.len()
    ),
  ));

  match stack {
    StackTarget::PythonReact => generate_python_fastapi(project, &mut files),
    StackTarget::LaravelReact => generate_laravel(&mut files),
    StackTarget::DotnetReact => generate_dotnet(project, &mut files),
    StackTarget::NodeAngular | StackTarget::NodeVue => generate_node_express(&mut files),
  }
  generate_frontend_ui_files(project, stack, &mut files);
  Ok(files)
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::codegen::dbsp_schema::{parse_dbsp_str, validate_dbsp_project};
  use crate::codegen::writer::write_project_tree_core;
  use tempfile::tempdir;

  const SAMPLE_DBSP: &str = r#"{
    "id": "proj_verein",
    "name": "Vereinsverwaltung",
    "data": {
      "tables": [
        {
          "id": "t_mitglieder",
          "name": "Mitglieder",
          "fields": [
            { "id": "f_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true, "isAutoIncrement": true },
            { "id": "f_name", "name": "nachname", "type": "VARCHAR", "allowNull": false }
          ]
        },
        {
          "id": "t_beitraege",
          "name": "Mitgliedsbeitraege",
          "fields": [
            { "id": "fb_id", "name": "id", "type": "INTEGER", "isPrimaryKey": true, "isAutoIncrement": true },
            { "id": "fb_mid", "name": "mitglied_id", "type": "INTEGER", "allowNull": false },
            { "id": "fb_eur", "name": "bezahlt_eur", "type": "CURRENCY" }
          ]
        }
      ],
      "relationships": [
        {
          "id": "r1",
          "fromTableId": "t_mitglieder",
          "fromFieldId": "f_id",
          "toTableId": "t_beitraege",
          "toFieldId": "fb_mid",
          "type": "1:N"
        }
      ],
      "queries": [
        { "id": "q_mt1", "name": "Monatsarchiv", "type": "MAKE_TABLE", "targetTableName": "Archiv_2026" }
      ],
      "backendConfig": { "projectName": "Vereinsverwaltung", "language": "python", "port": 8000 }
    }
  }"#;

  #[test]
  fn sqlite_money_sum_and_api_projection_are_exact() {
    let project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
    let db = rusqlite::Connection::open_in_memory().unwrap();
    db.execute_batch(&generate_schema_sql(&project).unwrap()).unwrap();
    db.execute("INSERT INTO mitglieder(id, nachname) VALUES (1, 'Muster')", []).unwrap();
    let insert = "INSERT INTO mitgliedsbeitraege(mitglied_id, bezahlt_eur) VALUES (1, ?1)";
    for value in [1000, 2000, -1, 1] {
      db.execute(insert, [value]).unwrap();
    }
    let sum: i64 = db.query_row("SELECT SUM(bezahlt_eur) FROM mitgliedsbeitraege", [], |r| r.get(0)).unwrap();
    assert_eq!(sum, 3000);
    assert!(db.execute(insert, [1.25]).is_err());
    assert!(db.execute(insert, ["9223372036854775808"]).is_err());
    db.execute(insert, [i64::MIN]).unwrap();
    db.execute(insert, [i64::MAX]).unwrap();
    db.execute(insert, [None::<i64>]).unwrap();
    let columns = select_columns(&project.data.tables[1]);
    let query = format!("SELECT {columns} FROM mitgliedsbeitraege ORDER BY id");
    let mut stmt = db.prepare(&query).unwrap();
    let rows = stmt.query_map([], |r| r.get::<_, Option<String>>("bezahlt_eur")).unwrap()
      .collect::<Result<Vec<_>, _>>().unwrap();
    assert_eq!(rows.iter().map(Option::as_deref).collect::<Vec<_>>(), [
      Some("0.1000"), Some("0.2000"), Some("-0.0001"), Some("0.0001"),
      Some("-922337203685477.5808"), Some("922337203685477.5807"), None,
    ]);
  }

  #[test]
  fn money_defaults_are_scaled_or_rejected_without_rounding() {
    let mut project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
    for (raw, expected) in [("-12.340", Some(-1234)), ("0.001", None),
      ("92233720368547758.07", Some(i64::MAX)), ("92233720368547758.08", None)] {
      let f = &mut project.data.tables[1].fields[2];
      f.field_type = "money".into();
      f.scale = Some(2);
      f.default_value = Some(raw.into());
      let sql = generate_schema_sql(&project);
      match expected {
        Some(n) => assert!(sql.unwrap().contains(&format!("DEFAULT {n} CHECK"))),
        None => assert!(sql.is_err()),
      }
    }
  }

  #[test]
  fn validates_dbsp_and_generates_all_four_stacks_with_sha256_skip() {
    let project = parse_dbsp_str(SAMPLE_DBSP).unwrap();
    let report = validate_dbsp_project(&project);
    assert!(report.valid, "Expected valid DBSP, got issues: {:?}", report.issues);
    assert_eq!(report.table_count, 2);
    assert_eq!(report.relationship_count, 1);

    for stack in [
      StackTarget::PythonReact,
      StackTarget::LaravelReact,
      StackTarget::DotnetReact,
      StackTarget::NodeAngular,
      StackTarget::NodeVue,
    ] {
      let dir = tempdir().unwrap();
      let files = generate_stack_files(&project, stack).unwrap();
      assert!(files.iter().any(|f| f.path == "database/schema.sql"));
      assert!(files.iter().any(|f| f.path == ".env.example"));
      assert!(files.iter().any(|f| f.ownership == crate::codegen::writer::FileOwnership::CustomScaffold));

      // First write: all files written
      let first = write_project_tree_core(dir.path(), &files, false).unwrap();
      assert_eq!(first.written_files, files.len());
      assert_eq!(first.skipped_unchanged, 0);

      // Second write: 100% deterministic SHA-256 skip + CustomScaffold preservation
      let second = write_project_tree_core(dir.path(), &files, false).unwrap();
      assert_eq!(second.written_files, 0);
      assert_eq!(second.skipped_unchanged + second.preserved_custom_files, files.len());
      assert!(second.preserved_custom_files >= 2);
    }
  }

  #[test]
  fn clean_snake_matches_frontend_clean_code_naming_rules() {
    assert_eq!(to_clean_snake("KundenÜbersicht", "tbl"), "kunden_uebersicht");
    assert_eq!(to_clean_snake("Straße & Hausnr.", "col"), "strasse_hausnr");
    assert_eq!(to_clean_snake("HTTPResponse", "col"), "http_response");
    assert_eq!(to_clean_snake("123Kunden", "tbl"), "tbl_123_kunden");
    assert_eq!(to_clean_snake("Select", "col"), "col_select");
    assert_eq!(to_clean_snake("Order", "tbl"), "tbl_order");
    assert_eq!(to_clean_snake("class", "col"), "col_class");
    assert_eq!(to_clean_snake("return", "col"), "col_return");
  }
}
