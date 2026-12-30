use super::dbsp_schema::{effective_format_version, DbspProject};
use super::templates::{to_clean_snake, StackTarget};
use super::writer::{FileOwnership, GeneratedFileEntry};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomFileInventoryItem {
  pub path: String,
  pub lines: usize,
  pub sha256: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RefreshContextReport {
  pub app_dir: String,
  pub custom_files_found: usize,
  pub inventory_path: String,
  pub agents_md_updated: bool,
  pub custom_files: Vec<CustomFileInventoryItem>,
}

fn to_pascal(input: &str) -> String {
  to_clean_snake(input, "tbl")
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

/// Generates a compact, machine-readable AI context pack (AGENTS.md, ARCHITECTURE.md,
/// DATABASE_SCHEMA.md, API_CONTRACT.json, openapi.json, BUSINESS_RULES.md, GENERATED_FILES.json,
/// CUSTOMIZATION_GUIDE.md, TESTING_GUIDE.md and .dbstudio/{project-context,entity-map,dependency-graph}.json).
pub fn generate_ai_context_files(
  project: &DbspProject,
  stack: StackTarget,
  app_files: &[GeneratedFileEntry],
) -> Vec<GeneratedFileEntry> {
  let mut out: Vec<GeneratedFileEntry> = Vec::with_capacity(12);
  let stack_str = stack.as_str();
  let format_ver = effective_format_version(project);

  // Build entity map & dependency graph
  let mut entity_map = Vec::new();
  let mut schema_md = format!("# Database Schema – {}\n\n", project.name);
  let mut openapi_paths = serde_json::Map::new();
  openapi_paths.insert(
    "/api/health".into(),
    json!({ "get": { "summary": "Health check", "responses": { "200": { "description": "OK" } } } }),
  );
  openapi_paths.insert(
    "/api/make-table".into(),
    json!({ "get": { "summary": "List saved Make-Table queries", "responses": { "200": { "description": "OK" } } } }),
  );
  openapi_paths.insert(
    "/api/action-queries".into(),
    json!({ "get": { "summary": "List Action Queries (INSERT/UPDATE/DELETE)", "responses": { "200": { "description": "OK" } } } }),
  );

  let mut endpoints = vec![
    json!({ "method": "GET", "path": "/api/health", "auth": false }),
    json!({ "method": "GET", "path": "/api/make-table", "auth": true }),
    json!({ "method": "GET", "path": "/api/action-queries", "auth": true }),
  ];

  for tbl in &project.data.tables {
    let snake = to_clean_snake(&tbl.name, "tbl");
    let pascal = to_pascal(&tbl.name);
    schema_md.push_str(&format!("## `{snake}` (ID: `{}`)\n\n| Column | Type | PK | Nullable |\n| --- | --- | :---: | :---: |\n", tbl.id));
    let mut fields_json = Vec::new();
    for f in &tbl.fields {
      let col = to_clean_snake(&f.name, "col");
      let pk = f.is_primary_key.unwrap_or(false);
      let nullable = f.allow_null.unwrap_or(true);
      schema_md.push_str(&format!(
        "| `{col}` | `{}` | {} | {} |\n",
        f.field_type,
        if pk { "YES" } else { "" },
        if nullable { "YES" } else { "NO" }
      ));
      fields_json.push(json!({
        "id": f.id,
        "name": col,
        "caption": f.caption.as_deref().unwrap_or(&f.name),
        "type": f.field_type,
        "primaryKey": pk,
        "nullable": nullable
      }));
    }
    schema_md.push('\n');

    entity_map.push(json!({
      "id": tbl.id,
      "tableName": snake,
      "pascalName": pascal,
      "caption": tbl.caption.as_deref().unwrap_or(&tbl.name),
      "fields": fields_json
    }));

    let api_path = format!("/api/{snake}");
    endpoints.push(json!({ "method": "GET", "path": api_path, "entity": snake, "auth": true }));
    openapi_paths.insert(
      api_path,
      json!({
        "get": {
          "summary": format!("List {snake} records"),
          "responses": {
            "200": { "description": "JSON list of records" },
            "401": { "description": "Unauthorized" },
            "503": { "description": "Fail-closed auth not configured" }
          }
        }
      }),
    );
  }

  let dep_edges: Vec<Value> = project
    .data
    .relationships
    .iter()
    .map(|r| {
      json!({
        "id": r.id,
        "fromTableId": r.from_table_id,
        "fromFieldId": r.from_field_id,
        "toTableId": r.to_table_id,
        "toFieldId": r.to_field_id,
        "type": r.rel_type.as_deref().unwrap_or("1:N"),
        "onDelete": r.on_delete.as_deref().unwrap_or("RESTRICT"),
        "onUpdate": r.on_update.as_deref().unwrap_or("NO ACTION")
      })
    })
    .collect();

  let generated_files_manifest: Vec<Value> = app_files
    .iter()
    .map(|f| {
      json!({
        "path": f.path,
        "ownership": f.ownership,
        "editableByHumanOrAi": f.ownership == FileOwnership::CustomScaffold
      })
    })
    .collect();

  // 1. AGENTS.md
  let agents_md = format!(
    "# AGENTS.md – {}\n\n\
     This application was deterministically generated by **DB Studio Pro** (`{stack_str}`, `.dbsp` format `{format_ver}`).\n\n\
     ## Golden Rules for Coding Agents\n\
     1. **Never edit `Generated/` or `generated/` files directly** — they are regenerated via `dbstudio-cli generate --incremental`.\n\
     2. **Put all custom business logic, services, routes and UI hooks in `Custom/` or `custom/`** — those files are marked `custom_scaffold` and are never overwritten.\n\
     3. **Read `.dbstudio/project-context.json` and `API_CONTRACT.json` first** instead of scanning all source files.\n\
     4. **Auth is Fail-Closed:** Never hardcode `JWT_SECRET` or bypass auth in production.\n\
     5. **Schema changes belong in the `.dbsp` model** and should be verified with `dbstudio-cli diff` and `dbstudio-cli migrate --dry-run`.\n",
    project.name
  );
  out.push(GeneratedFileEntry::generated("AGENTS.md", agents_md));

  // 2. ARCHITECTURE.md
  let arch_md = format!(
    "# Architecture – {}\n\n\
     - **Stack:** `{stack_str}`\n\
     - **Tables:** {}\n\
     - **Relationships:** {}\n\
     - **Queries:** {}\n\
     - **Forms / Reports:** {} / {}\n\n\
     ## Layer Separation\n\
     - `Generated/` / `generated/`: Deterministic models, routes, auth guards and frontend entity metadata.\n\
     - `Custom/` / `custom/`: Team-owned domain services, hooks and custom endpoints preserved across regenerations.\n\
     - `.dbstudio/`: Manifest, generation history, schema snapshot, entity map and dependency graph.\n",
    project.name,
    project.data.tables.len(),
    project.data.relationships.len(),
    project.data.queries.len(),
    project.data.forms.len(),
    project.data.reports.len()
  );
  out.push(GeneratedFileEntry::generated("ARCHITECTURE.md", arch_md));

  // 3. DATABASE_SCHEMA.md
  out.push(GeneratedFileEntry::generated("DATABASE_SCHEMA.md", schema_md));

  // 4. API_CONTRACT.json
  let api_contract = json!({
    "project": project.name,
    "stack": stack_str,
    "authModel": "fail-closed-jwt-bearer",
    "errorCodes": {
      "400": "Validation error",
      "401": "Missing or invalid Bearer token",
      "403": "Insufficient role",
      "409": "Referential integrity conflict",
      "503": "JWT_SECRET not configured (fail-closed)"
    },
    "endpoints": endpoints
  });
  out.push(GeneratedFileEntry::generated(
    "API_CONTRACT.json",
    serde_json::to_string_pretty(&api_contract).unwrap_or_default(),
  ));

  // 5. openapi.json
  let openapi = json!({
    "openapi": "3.1.0",
    "info": {
      "title": format!("{} API", project.name),
      "version": "2.6.0"
    },
    "paths": openapi_paths
  });
  out.push(GeneratedFileEntry::generated(
    "openapi.json",
    serde_json::to_string_pretty(&openapi).unwrap_or_default(),
  ));

  // 6. BUSINESS_RULES.md
  let mut rules_md = format!("# Business Rules – {}\n\n", project.name);
  if dep_edges.is_empty() {
    rules_md.push_str("- No foreign-key relationships defined yet.\n");
  } else {
    rules_md.push_str("## Referential Integrity\n");
    for r in &project.data.relationships {
      rules_md.push_str(&format!(
        "- `{}` -> `{}` (`{}`, `ON DELETE {}`)\n",
        r.to_table_id,
        r.from_table_id,
        r.rel_type.as_deref().unwrap_or("1:N"),
        r.on_delete.as_deref().unwrap_or("RESTRICT")
      ));
    }
  }
  out.push(GeneratedFileEntry::generated("BUSINESS_RULES.md", rules_md));

  // 7. GENERATED_FILES.json
  out.push(GeneratedFileEntry::generated(
    "GENERATED_FILES.json",
    serde_json::to_string_pretty(&generated_files_manifest).unwrap_or_default(),
  ));

  // 8. CUSTOMIZATION_GUIDE.md
  let custom_guide = format!(
    "# Customization Guide – {}\n\n\
     1. Add custom domain logic inside `Custom/` (C#/Laravel) or `custom/` (Python/Node/Frontend).\n\
     2. In C#/.NET, extend generated entities via `public partial class` in `backend/Custom/Models/`.\n\
     3. Preview regeneration impacts before applying:\n\
        ```bash\n\
        dbstudio-cli generate project.dbsp --stack {stack_str} --out . --incremental --dry-run\n\
        ```\n",
    project.name
  );
  out.push(GeneratedFileEntry::generated("CUSTOMIZATION_GUIDE.md", custom_guide));

  // 9. TESTING_GUIDE.md
  let testing_guide = format!(
    "# Testing Guide – {}\n\n\
     ```bash\n\
     # 1. Static Clean Code 2.0 Quality Gate\n\
     dbstudio-cli quality-check project.dbsp --stack {stack_str}\n\n\
     # 2. Live HTTP Contract Tests\n\
     node scripts/run-contract-tests.mjs --base-url http://127.0.0.1:5050\n\
     ```\n",
    project.name
  );
  out.push(GeneratedFileEntry::generated("TESTING_GUIDE.md", testing_guide));

  // 10-12. .dbstudio/{project-context, entity-map, dependency-graph}.json
  let project_context = json!({
    "projectId": project.id,
    "projectName": project.name,
    "formatVersion": format_ver,
    "stack": stack_str,
    "tableCount": project.data.tables.len(),
    "relationshipCount": project.data.relationships.len(),
    "queryCount": project.data.queries.len(),
    "customEditablePaths": app_files
      .iter()
      .filter(|f| f.ownership == FileOwnership::CustomScaffold)
      .map(|f| f.path.clone())
      .collect::<Vec<_>>()
  });
  out.push(GeneratedFileEntry::generated(
    ".dbstudio/project-context.json",
    serde_json::to_string_pretty(&project_context).unwrap_or_default(),
  ));
  out.push(GeneratedFileEntry::generated(
    ".dbstudio/entity-map.json",
    serde_json::to_string_pretty(&entity_map).unwrap_or_default(),
  ));
  out.push(GeneratedFileEntry::generated(
    ".dbstudio/dependency-graph.json",
    serde_json::to_string_pretty(&dep_edges).unwrap_or_default(),
  ));

  out
}

fn collect_custom_files_recursive(
  root: &Path,
  current: &Path,
  inside_custom_dir: bool,
  out: &mut Vec<CustomFileInventoryItem>,
) {
  let entries = match fs::read_dir(current) {
    Ok(e) => e,
    Err(_) => return,
  };
  let mut paths: Vec<_> = entries.flatten().map(|e| e.path()).collect();
  paths.sort();

  for p in paths {
    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if matches!(name, "node_modules" | ".git" | "bin" | "obj" | "target" | ".dbstudio") {
      continue;
    }
    if p.is_dir() {
      let is_custom = inside_custom_dir || name.eq_ignore_ascii_case("custom");
      collect_custom_files_recursive(root, &p, is_custom, out);
    } else if inside_custom_dir && p.is_file() {
      if let Ok(bytes) = fs::read(&p) {
        let rel = p
          .strip_prefix(root)
          .unwrap_or(&p)
          .to_string_lossy()
          .replace('\\', "/");
        let lines = String::from_utf8_lossy(&bytes).lines().count();
        let sha256 = format!("{:x}", Sha256::digest(&bytes));
        out.push(CustomFileInventoryItem { path: rel, lines, sha256 });
      }
    }
  }
}

/// B9: Scans Custom/ directories in an existing generated application, writes `.dbstudio/custom-inventory.json`,
/// and updates the bounded Custom Inventory section in `AGENTS.md` without overwriting manual notes.
pub fn refresh_custom_context_in_dir(app_dir: &Path) -> Result<RefreshContextReport, String> {
  if !app_dir.exists() || !app_dir.is_dir() {
    return Err(format!("Anwendungsverzeichnis nicht gefunden: {}", app_dir.display()));
  }

  let mut custom_files = Vec::new();
  collect_custom_files_recursive(app_dir, app_dir, false, &mut custom_files);
  custom_files.sort_by(|a, b| a.path.cmp(&b.path));

  let meta_dir = app_dir.join(".dbstudio");
  fs::create_dir_all(&meta_dir)
    .map_err(|e| format!("Konnte .dbstudio-Ordner nicht anlegen: {e}"))?;
  let inventory_path = meta_dir.join("custom-inventory.json");
  let inv_json = serde_json::to_string_pretty(&json!({
    "customFileCount": custom_files.len(),
    "files": custom_files
  }))
  .map_err(|e| e.to_string())?;
  fs::write(&inventory_path, inv_json)
    .map_err(|e| format!("Konnte custom-inventory.json nicht schreiben: {e}"))?;

  let start_marker = "<!-- DBSTUDIO:CUSTOM_INVENTORY_START -->";
  let end_marker = "<!-- DBSTUDIO:CUSTOM_INVENTORY_END -->";
  let mut block = String::from(start_marker);
  block.push_str("\n## Custom Code Inventory (auto-refreshed)\n");
  if custom_files.is_empty() {
    block.push_str("- No custom files detected yet.\n");
  } else {
    for f in &custom_files {
      block.push_str(&format!("- `{}` ({} lines)\n", f.path, f.lines));
    }
  }
  block.push_str(end_marker);

  let agents_path = app_dir.join("AGENTS.md");
  let mut agents_md_updated = false;
  if agents_path.exists() {
    if let Ok(existing) = fs::read_to_string(&agents_path) {
      let updated = if let (Some(s_idx), Some(e_idx)) = (existing.find(start_marker), existing.find(end_marker)) {
        let after = &existing[e_idx + end_marker.len()..];
        format!("{}{block}{after}", &existing[..s_idx])
      } else {
        format!("{}\n\n{block}\n", existing.trim_end())
      };
      if fs::write(&agents_path, updated).is_ok() {
        agents_md_updated = true;
      }
    }
  }

  Ok(RefreshContextReport {
    app_dir: app_dir.display().to_string(),
    custom_files_found: custom_files.len(),
    inventory_path: inventory_path.display().to_string(),
    agents_md_updated,
    custom_files,
  })
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::codegen::dbsp_schema::parse_dbsp_str;
  use crate::codegen::templates::generate_stack_files;

  #[test]
  fn generates_complete_ai_context_pack_with_openapi_and_entity_map() {
    let project = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_ai",
      "name": "WerkzeugVerleih",
      "data": {
        "tables": [
          { "id": "t1", "name": "Kunden", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] },
          { "id": "t2", "name": "Vermietungen", "fields": [{ "id": "f2", "name": "id", "type": "INTEGER", "isPrimaryKey": true }, { "id": "f3", "name": "kunde_id", "type": "INTEGER" }] }
        ],
        "relationships": [
          { "id": "r1", "fromTableId": "t1", "fromFieldId": "f1", "toTableId": "t2", "toFieldId": "f3", "type": "1:N", "onDelete": "RESTRICT" }
        ]
      }
    }"#).unwrap();

    let app_files = generate_stack_files(&project, StackTarget::DotnetReact).unwrap();
    let ctx_files = generate_ai_context_files(&project, StackTarget::DotnetReact, &app_files);

    let paths: Vec<&str> = ctx_files.iter().map(|f| f.path.as_str()).collect();
    for expected in [
      "AGENTS.md",
      "ARCHITECTURE.md",
      "DATABASE_SCHEMA.md",
      "API_CONTRACT.json",
      "openapi.json",
      "BUSINESS_RULES.md",
      "GENERATED_FILES.json",
      "CUSTOMIZATION_GUIDE.md",
      "TESTING_GUIDE.md",
      ".dbstudio/project-context.json",
      ".dbstudio/entity-map.json",
      ".dbstudio/dependency-graph.json",
    ] {
      assert!(paths.contains(&expected), "Missing AI context file: {expected}");
    }

    let openapi_raw = &ctx_files.iter().find(|f| f.path == "openapi.json").unwrap().content;
    let openapi: Value = serde_json::from_str(openapi_raw).unwrap();
    assert_eq!(openapi["openapi"], "3.1.0");
    assert!(openapi["paths"]["/api/kunden"].is_object());
    assert!(openapi["paths"]["/api/vermietungen"].is_object());
  }

  #[test]
  fn refresh_context_scans_custom_dirs_and_updates_agents_md() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("backend/Custom/Services")).unwrap();
    fs::write(
      dir.path().join("backend/Custom/Services/DiscountService.cs"),
      "public class DiscountService { public decimal Calc() => 10m; }\n",
    )
    .unwrap();
    fs::write(dir.path().join("AGENTS.md"), "# AGENTS.md\n\nManual team note.\n").unwrap();

    let report = refresh_custom_context_in_dir(dir.path()).unwrap();
    assert_eq!(report.custom_files_found, 1);
    assert!(report.agents_md_updated);
    assert!(dir.path().join(".dbstudio/custom-inventory.json").exists());

    let agents = fs::read_to_string(dir.path().join("AGENTS.md")).unwrap();
    assert!(agents.contains("Manual team note."));
    assert!(agents.contains("backend/Custom/Services/DiscountService.cs"));
  }
}
