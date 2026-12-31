//! Compile the same allowlisted SQLite operations for all generated HTTP adapters.
//! Only values are supplied at request time, as one bound JSON parameter.
use super::dbsp_schema::{DbspField, DbspProject, DbspQuery, DbspTable};
use super::money;
use super::templates::{to_clean_snake, select_columns};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};

type Routes = BTreeMap<String, Value>;

fn table(t: &DbspTable) -> String { to_clean_snake(&t.name, "tbl") }
fn col(f: &DbspField) -> String { to_clean_snake(&f.name, "col") }
fn literal(s: &str) -> String { format!("'{}'", s.replace('\'', "''")) }

fn endpoint(status: u16, steps: Vec<String>) -> Value {
  json!({"status":status,"steps":steps})
}

fn response(body: Value, status: u16) -> Value {
  endpoint(status, vec![format!("SELECT {}", literal(&body.to_string()))])
}

fn record(t: &DbspTable) -> String {
  let pairs = t.fields.iter().map(|f| {
    let c = col(f);
    format!("'{c}', \"{c}\"")
  }).collect::<Vec<_>>().join(", ");
  format!("json_object({pairs})")
}

// Decimal strings must be converted without passing through a REAL. Invalid
// input deliberately fails the generated integer-storage CHECK constraint.
fn input(f: &DbspField) -> String {
  let key = col(f);
  let v = format!("json_extract(:input,'$.data.{key}')");
  let Some(scale) = money::scale(f) else { return v };
  format!(r#"(SELECT CASE
    WHEN raw IS NULL THEN NULL
    WHEN typeof(raw) NOT IN ('text','integer') OR whole='' OR whole GLOB '*[^0-9]*'
      OR frac GLOB '*[^0-9]*' OR instr(raw,char(0)) OR length(rtrim(frac,'0'))>{scale}
      OR CAST(CAST(units AS INTEGER) AS TEXT) != units THEN 'invalid money'
    ELSE CAST(units AS INTEGER) END
    FROM (SELECT *, CASE WHEN digits='' THEN '0' ELSE sign||digits END AS units
    FROM (SELECT *, ltrim(whole||substr(frac||'000000000000000000',1,{scale}),'0') AS digits
    FROM (SELECT *, substr(num,1,instr(num||'.','.')-1) AS whole,
          CASE WHEN instr(num,'.') THEN substr(num,instr(num,'.')+1) ELSE '' END AS frac
    FROM (SELECT *, CASE WHEN substr(raw,1,1)='-' THEN '-' ELSE '' END AS sign,
          CASE WHEN substr(raw,1,1) IN ('-','+') THEN substr(raw,2) ELSE raw END AS num
    FROM (SELECT {v} AS raw))))))"#)
}

fn entities(t: &DbspTable, routes: &mut Routes) -> Result<(), String> {
  let name = table(t);
  let path = format!("/api/{name}");
  let select = select_columns(t);
  let row = record(t);
  let keys: Vec<_> = t.fields.iter().map(col).collect();
  if keys.iter().collect::<HashSet<_>>().len() != keys.len() {
    return Err(format!("Doppelte Spaltennamen nach Normalisierung: {name}"));
  }
  let search = keys.iter().map(|k| format!("instr(lower(CAST(\"{k}\" AS TEXT)),lower(json_extract(:input,'$.search'))) > 0"))
    .collect::<Vec<_>>().join(" OR ");
  routes.insert(format!("GET {path}"), endpoint(200, vec![format!(
    "SELECT json_group_array({row}) FROM (SELECT {select} FROM \"{name}\" WHERE coalesce(json_extract(:input,'$.search'),'')='' OR {search} LIMIT 500)"
  )]));
  let pk = t.fields.iter().find(|f| f.is_primary_key == Some(true)).map(col);
  let fields = keys.iter().map(|c| format!("\"{c}\"")).collect::<Vec<_>>().join(",");
  let values = t.fields.iter().map(|f| {
    let v = input(f);
    if let Some(default) = f.default_value.as_ref().and_then(|d| constant(f, d)) {
      format!("CASE WHEN json_type(:input,'$.data.{}') IS NULL THEN {default} ELSE {v} END", col(f))
    } else { v }
  }).collect::<Vec<_>>().join(",");
  let returned = t.fields.iter().map(|f| {
    let k = col(f);
    let quoted = format!("\"{k}\"");
    let expr = match money::scale(f) {
      Some(scale) => money::projection(&quoted, scale).trim_end_matches(&format!(" AS {quoted}")).to_string(),
      None => quoted,
    };
    format!("'{k}',{expr}")
  }).collect::<Vec<_>>().join(",");
  let allowed = keys.iter().map(|k| literal(k)).collect::<Vec<_>>().join(",");
  let guard = format!("SELECT 'invalid_fields' WHERE json_type(:input,'$.data')!='object' OR EXISTS(SELECT 1 FROM json_each(:input,'$.data') WHERE key NOT IN ({allowed}) OR type IN ('array','object'))");
  let mut create = endpoint(201, vec![format!("INSERT INTO \"{name}\" ({fields}) VALUES ({values}) RETURNING json_object({returned})")]);
  create["guard"] = json!(guard);
  routes.insert(format!("POST {path}"), create);
  let Some(pk) = pk else { return Ok(()) };
  let predicate = format!("\"{pk}\"=json_extract(:input,'$.id')");
  routes.insert(format!("GET {path}/:id"), endpoint(200, vec![format!(
    "SELECT {row} FROM (SELECT {select} FROM \"{name}\" WHERE {predicate})"
  )]));
  let assignments = t.fields.iter().filter(|f| col(f)!=pk).map(|f| {
    let k = col(f);
    format!("\"{k}\"=CASE WHEN json_type(:input,'$.data.{k}') IS NULL THEN \"{k}\" ELSE {} END", input(f))
  }).collect::<Vec<_>>().join(",");
  if !assignments.is_empty() {
    let mut update = endpoint(200, vec![format!("UPDATE \"{name}\" SET {assignments} WHERE {predicate} RETURNING json_object({returned})")]);
    update["guard"] = json!(format!("{guard} OR (json_type(:input,'$.data.{pk}') IS NOT NULL AND CAST(json_extract(:input,'$.data.{pk}') AS TEXT) IS NOT json_extract(:input,'$.id'))"));
    routes.insert(format!("PUT {path}/:id"), update);
  }
  routes.insert(format!("DELETE {path}/:id"), endpoint(204, vec![format!("DELETE FROM \"{name}\" WHERE {predicate} RETURNING 'true'")]));
  Ok(())
}

fn constant(f: &DbspField, v: &Value) -> Option<String> {
  let raw = match v {
    Value::String(s) => s.clone(),
    Value::Number(n) => n.to_string(),
    Value::Bool(b) => i32::from(*b).to_string(),
    _ => return None,
  };
  if let Some(scale) = money::scale(f) {
    return money::units(&raw, scale).map(|n| n.to_string());
  }
  Some(literal(&raw))
}

fn find_table<'a>(project: &'a DbspProject, id: &str) -> Option<&'a DbspTable> {
  project.data.tables.iter().find(|t| t.id == id)
}

fn find_field<'a>(t: &'a DbspTable, id: &str) -> Option<&'a DbspField> {
  t.fields.iter().find(|f| f.id == id)
}

fn make_preview(project: &DbspProject, q: &DbspQuery) -> Option<Value> {
  let source = q.extra.get("sourceId")?.as_str()?;
  let t = if q.extra.get("sourceType")?.as_str()? == "table" {
    find_table(project, source)?.clone()
  } else {
    let select = project.data.queries.iter().find(|s| s.id == source && s.query_type == "SELECT")?;
    if select.raw_sql.is_some() || select.sql.is_some() || select.extra.get("nodes")?.as_array()?.len() != 1 {
      return None;
    }
    let mut t = find_table(project, select.extra["nodes"][0]["tableId"].as_str()?)?.clone();
    let mut fields = vec![];
    for c in select.extra.get("columns")?.as_array()? {
      if c["criteria"].as_array().is_some_and(|a| !a.is_empty()) || c["expression"].is_string()
        || c["aggregate"].is_string() || c["tableId"] != t.id { return None; }
      if c["show"] != false {
        fields.push(find_field(&t, c["fieldId"].as_str()?)?.clone());
      }
    }
    t.fields = fields;
    t
  };
  if t.fields.is_empty() { return None; }
  let name = table(&t);
  let sql = format!("SELECT json_object('incoming',(SELECT count(*) FROM \"{name}\"),'rows',json_group_array({})) FROM (SELECT {} FROM \"{name}\" LIMIT 20)",record(&t), select_columns(&t));
  Some(endpoint(200, vec![sql]))
}

fn action(project: &DbspProject, q: &DbspQuery) -> Option<(Value,Value)> {
  let target = find_table(project,q.extra.get("targetTableId")?.as_str()?)?;
  let source = if q.query_type=="INSERT" { find_table(project,q.extra.get("sourceTableId")?.as_str()?)? } else { target };
  if q.extra.get("joinSource").is_some_and(|v| !v.is_null()) { return None; }
  let mut predicates = vec![];
  for c in q.extra.get("criteria").and_then(Value::as_array).into_iter().flatten() {
    let op = c["operator"].as_str()?;
    if !matches!(op, "=" | "!=" | "<>" | "<" | ">" | "<=" | ">=" | "LIKE") { return None; }
    let f = find_field(source, c["fieldId"].as_str()?)?;
    predicates.push(format!("\"{}\" {op} {}", col(f), constant(f, &c["value"])?));
  }
  let filter = if predicates.is_empty() {
    if q.query_type!="INSERT" && q.extra.get("allowAllRows") != Some(&Value::Bool(true)) { return None; }
    "1".into()
  } else { predicates.join(" AND ") };
  let dest = table(target);
  let from = format!("FROM \"{}\" WHERE {filter}", table(source));
  let command = match q.query_type.as_str() {
    "DELETE" => format!("DELETE {from}"),
    "UPDATE" => {
      let mut pairs = vec![];
      for (key,value) in q.extra.get("updateMap")?.as_object()? {
        let f = find_field(target,key)?;
        if f.is_primary_key == Some(true) { return None; }
        pairs.push(format!("\"{}\"={}",col(f),constant(f,value)?));
      }
      if pairs.is_empty() { return None; }
      format!("UPDATE \"{dest}\" SET {} WHERE {filter}",pairs.join(","))
    }
    "INSERT" => {
      let mut cols = vec![];
      let mut values = vec![];
      for (key,value) in q.extra.get("fieldMapping")?.as_object()? {
        let f = find_field(target,key)?;
        let src = find_field(source,value.as_str()?)?;
        if money::scale(f)!=money::scale(src) { return None; }
        cols.push(format!("\"{}\"",col(f)));
        values.push(format!("\"{}\"",col(src)));
      }
      if cols.is_empty() { return None; }
      format!("INSERT INTO \"{dest}\" ({}) SELECT {} {from}",cols.join(","),values.join(","))
    }
    _ => return None,
  };
  let id = literal(&q.id);
  let kind = literal(&q.query_type);
  let count = format!("(SELECT COUNT(*) {from})");
  let fingerprint = literal(&super::writer::sha256_hex(command.as_bytes()));
  let preview = endpoint(200,vec![
    "DELETE FROM _dbstudio_dry_runs WHERE expires<=unixepoch()".into(),
    format!("INSERT INTO _dbstudio_dry_runs VALUES (lower(hex(randomblob(24))),{id},{fingerprint},{count},unixepoch()+300) RETURNING json_object('id',{id},'type',{kind},'dryRunOk',json('true'),'affectedRows',affected,'dryRunId',token)")
  ]);
  let token = "json_extract(:input,'$.data.dryRunId')";
  let mut execute = endpoint(200,vec![
    format!("DELETE FROM _dbstudio_dry_runs WHERE token={token}"),
    command,
    format!("SELECT json_object('id',{id},'status','done','affectedRows',changes())"),
  ]);
  execute["guard"] = json!(format!("SELECT 'preview_required' WHERE NOT EXISTS (SELECT 1 FROM _dbstudio_dry_runs WHERE token={token} AND query_id={id} AND fingerprint={fingerprint} AND affected={count} AND expires>unixepoch())"));
  Some((preview,execute))
}

pub(super) const MAKE_TABLE_LIST: &str = "/api/make-table";

pub(super) fn make_table_preview_path(id: &str) -> String {
  format!("{MAKE_TABLE_LIST}/{id}/preview")
}

pub fn compile(project: &DbspProject) -> Result<String,String> {
  let mut routes = Routes::new();
  let mut seen = HashSet::new();
  for t in &project.data.tables {
    let name = table(t);
    if !seen.insert(name.clone()) || name=="health" || name.starts_with("dbstudio_") {
      return Err(format!("Reservierter oder doppelter API-Name: {name}"));
    }
    entities(t,&mut routes)?;
  }
  let mut make = vec![];
  let mut actions = vec![];
  let unsupported = response(json!({"reason_code":"unsupported_query"}),422);
  for q in &project.data.queries {
    if !matches!(q.query_type.as_str(),"MAKE_TABLE"|"UPDATE"|"DELETE"|"INSERT") { continue; }
    if q.id.is_empty() || !q.id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c,'-'|'_')) {
      return Err(format!("Ungültige Abfrage-ID: {}",q.id));
    }
    let item = json!({"id":q.id,"name":q.name,"type":q.query_type});
    if q.query_type=="MAKE_TABLE" {
      make.push(item);
      routes.insert(format!("POST {}", make_table_preview_path(&q.id)),make_preview(project,q).unwrap_or_else(||unsupported.clone()));
    } else {
      actions.push(item);
      let (preview,execute) = action(project,q).unwrap_or_else(||(unsupported.clone(),unsupported.clone()));
      routes.insert(format!("POST /api/action-queries/{}/preview",q.id),preview);
      routes.insert(format!("POST /api/action-queries/{}/execute",q.id),execute);
    }
  }
  routes.insert(format!("GET {MAKE_TABLE_LIST}"),response(json!({"items":make}),200));
  routes.insert("GET /api/action-queries".into(),response(json!({"items":actions}),200));
  serde_json::to_string(&routes).map_err(|e|e.to_string())
}
