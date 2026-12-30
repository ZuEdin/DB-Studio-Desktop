use app_lib::codegen::ai_context::{generate_ai_context_files, refresh_custom_context_in_dir};
use app_lib::codegen::dbsp_schema::{
  migrate_dbsp_file_with_backup, parse_dbsp_file, parse_dbsp_str, validate_dbsp_project,
};
use app_lib::codegen::quality_gate::{
  evaluate_generated_quality_gate, render_quality_report_markdown, run_level2_static_analyzers,
};
use app_lib::codegen::schema_evolution::{
  compute_semantic_diff, detect_sqlite_schema_drift, generate_migration_plan, SqlDialect,
};
use app_lib::codegen::templates::{generate_stack_files, StackTarget};
use app_lib::codegen::writer::{
  preview_project_tree_diff, write_project_tree_core, write_project_tree_incremental,
};
use app_lib::db::excel_native::export_project_table_to_xlsx_in_dir;
use app_lib::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
use app_lib::db::sqlite::execute_project_sql_in_dir;
use app_lib::db::streaming::{stream_export_project_csv_in_dir, stream_export_project_json_in_dir};
use std::env;
use std::fs;
use std::path::Path;
use std::process;
use std::time::Instant;

fn print_usage() {
  eprintln!(
    "DB Studio Pro Headless CLI\n\n\
     Usage:\n\
       dbstudio-cli validate <project.dbsp>\n\
       dbstudio-cli upgrade-format <project.dbsp>\n\
       dbstudio-cli diff <v1.dbsp> <v2.dbsp>\n\
       dbstudio-cli migrate <v1.dbsp> <v2.dbsp> [--dry-run] [--dialect sqlite|postgres|mysql|mssql] [--allow-destructive] [--out <migration.sql>]\n\
       dbstudio-cli migrate <project.dbsp> --dry-run --db <live.sqlite>\n\
       dbstudio-cli generate <project.dbsp> --stack <python-react|laravel-react|dotnet-react|node-angular|node-vue> --out <dir> [--incremental] [--dry-run] [--force] [--quality-report] [--ai-context]\n\
       dbstudio-cli ai-context <project.dbsp> --stack <python-react|laravel-react|dotnet-react|node-angular|node-vue> --out <dir>\n\
       dbstudio-cli refresh-context <app-dir>\n\
       dbstudio-cli quality-check <project.dbsp> --stack <python-react|laravel-react|dotnet-react|node-angular|node-vue> [--out <dir>] [--run-analyzers]\n\
       dbstudio-cli benchmark [rows]\n\
       dbstudio-cli benchmark-suite [max_rows]\n\
       dbstudio-cli diagnostics [--out <diagnostics.json>]\n"
  );
}

fn run_benchmark(rows: usize) -> Result<(), String> {
  let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
  let fields = vec![
    MockFieldSpec { name: "id".into(), field_type: "INTEGER".into(), length: None, is_auto_increment: Some(true), renderer_type: None },
    MockFieldSpec { name: "vorname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "nachname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "email".into(), field_type: "VARCHAR".into(), length: Some(120), is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "bezahlt_eur".into(), field_type: "CURRENCY".into(), length: None, is_auto_increment: Some(false), renderer_type: None },
    MockFieldSpec { name: "status".into(), field_type: "VARCHAR".into(), length: Some(30), is_auto_increment: Some(false), renderer_type: None },
  ];

  let seeded = seed_mock_rows_in_dir(dir.path(), "bench_proj", "mitglieder", &fields, rows, "de", Some(2026))?;

  let t_sql = Instant::now();
  let sql_res = execute_project_sql_in_dir(
    dir.path(),
    "bench_proj",
    "WITH agg AS (SELECT status, COUNT(*) AS cnt, ROUND(SUM(bezahlt_eur), 2) AS total FROM \"mitglieder\" GROUP BY status) SELECT * FROM agg ORDER BY cnt DESC LIMIT 10",
    Some(100),
  )?;
  let sql_ms = t_sql.elapsed().as_millis();

  let t_xlsx = Instant::now();
  let xlsx_path = dir.path().join("bench.xlsx");
  export_project_table_to_xlsx_in_dir(dir.path(), "bench_proj", "mitglieder", xlsx_path.to_str().unwrap())?;
  let xlsx_ms = t_xlsx.elapsed().as_millis();

  let t_csv = Instant::now();
  let csv_path = dir.path().join("bench.csv");
  stream_export_project_csv_in_dir(dir.path(), "bench_proj", "mitglieder", csv_path.to_str().unwrap(), Some(";".into()))?;
  let csv_ms = t_csv.elapsed().as_millis();

  let t_json = Instant::now();
  let json_path = dir.path().join("bench.json");
  stream_export_project_json_in_dir(dir.path(), "bench_proj", "mitglieder", json_path.to_str().unwrap())?;
  let json_ms = t_json.elapsed().as_millis();

  let sample = r#"{"id":"bench","name":"BenchProject","data":{"tables":[{"id":"t1","name":"mitglieder","fields":[{"id":"f1","name":"id","type":"INTEGER","isPrimaryKey":true}]}]}}"#;
  let proj = parse_dbsp_str(sample)?;
  let t_gen = Instant::now();
  let files = generate_stack_files(&proj, StackTarget::PythonReact)?;
  let out_dir = dir.path().join("gen_out");
  let write_report = write_project_tree_core(&out_dir, &files, false)?;
  let gen_ms = t_gen.elapsed().as_millis();

  let summary = serde_json::json!({
    "rows": rows,
    "sqliteSeedMs": seeded.duration_ms,
    "sqliteCteGroupByMs": sql_ms,
    "sqliteGroupsReturned": sql_res.rows.len(),
    "xlsxExportMs": xlsx_ms,
    "csvStreamMs": csv_ms,
    "jsonStreamMs": json_ms,
    "rustCodegenMs": gen_ms,
    "rustCodegenFiles": write_report.total_files
  });
  println!("{}", serde_json::to_string_pretty(&summary).unwrap());
  Ok(())
}

fn run_cli(args: &[String]) -> Result<(), String> {
  if args.len() < 2 {
    print_usage();
    return Err("Kein Unterbefehl angegeben.".into());
  }

  match args[1].as_str() {
    "validate" => {
      if args.len() < 3 {
        Err("Fehlender Pfad zur .dbsp-Datei.".into())
      } else {
        let project = parse_dbsp_file(Path::new(&args[2]))?;
        let report = validate_dbsp_project(&project);
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
        if report.valid { Ok(()) } else { Err("Projektvalidierung fehlgeschlagen.".into()) }
      }
    }
    "upgrade-format" => {
      if args.len() < 3 {
        Err("Fehlender Pfad zur .dbsp-Datei.".into())
      } else {
        let report = migrate_dbsp_file_with_backup(Path::new(&args[2]))?;
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
        Ok(())
      }
    }
    "diff" => {
      if args.len() < 4 {
        Err("Verwendung: dbstudio-cli diff <v1.dbsp> <v2.dbsp>".into())
      } else {
        let v1 = parse_dbsp_file(Path::new(&args[2]))?;
        let v2 = parse_dbsp_file(Path::new(&args[3]))?;
        let diff = compute_semantic_diff(&v1, &v2);
        println!("{}", serde_json::to_string_pretty(&diff).unwrap());
        Ok(())
      }
    }
    "migrate" => {
      if args.len() < 3 {
        return Err("Fehlender Pfad zur .dbsp-Datei.".into());
      }
      let mut positional: Vec<String> = Vec::new();
      let mut dialect_str = String::from("sqlite");
      let mut dry_run = false;
      let mut allow_destructive = false;
      let mut out_sql: Option<String> = None;
      let mut db_path: Option<String> = None;

      let mut i = 2;
      while i < args.len() {
        match args[i].as_str() {
          "--dry-run" => { dry_run = true; i += 1; }
          "--allow-destructive" => { allow_destructive = true; i += 1; }
          "--dialect" if i + 1 < args.len() => { dialect_str = args[i + 1].clone(); i += 2; }
          "--out" if i + 1 < args.len() => { out_sql = Some(args[i + 1].clone()); i += 2; }
          "--db" if i + 1 < args.len() => { db_path = Some(args[i + 1].clone()); i += 2; }
          other if !other.starts_with("--") => { positional.push(other.to_string()); i += 1; }
          other => return Err(format!("Unbekanntes Flag für migrate: {other}")),
        }
      }

      if positional.len() == 1 {
        let project = parse_dbsp_file(Path::new(&positional[0]))?;
        if let Some(sqlite_file) = db_path {
          let drift = detect_sqlite_schema_drift(&project, Path::new(&sqlite_file))?;
          println!("{}", serde_json::to_string_pretty(&drift).unwrap());
          return if drift.in_sync { Ok(()) } else { Err("Schema-Drift zwischen .dbsp und SQLite erkannt.".into()) };
        }
        let report = validate_dbsp_project(&project);
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
        return if report.valid { Ok(()) } else { Err("Projektvalidierung fehlgeschlagen.".into()) };
      }

      if positional.len() >= 2 {
        let v1 = parse_dbsp_file(Path::new(&positional[0]))?;
        let v2 = parse_dbsp_file(Path::new(&positional[1]))?;
        let dialect = SqlDialect::parse(&dialect_str)?;
        let diff = compute_semantic_diff(&v1, &v2);
        let plan = generate_migration_plan(&v2, &diff, dialect, allow_destructive, dry_run)?;
        if let Some(out_file) = out_sql {
          fs::write(&out_file, &plan.up_sql)
            .map_err(|e| format!("Konnte Migrations-SQL nicht schreiben ({out_file}): {e}"))?;
        }
        println!("{}", serde_json::to_string_pretty(&plan).unwrap());
        if plan.blocked_destructive {
          return Err("Migration enthält destruktive Änderungen. Verwende --allow-destructive zur expliziten Freigabe.".into());
        }
        return Ok(());
      }

      Err("Verwendung: dbstudio-cli migrate <v1.dbsp> <v2.dbsp> --dry-run".into())
    }
    "generate" => {
      if args.len() < 3 {
        Err("Fehlender Pfad zur .dbsp-Datei.".into())
      } else {
        let dbsp_path = &args[2];
        let mut stack = String::from("python-react");
        let mut out_dir = String::from("./generated-app");
        let mut incremental = false;
        let mut dry_run = false;
        let mut force_overwrite = false;
        let mut emit_quality_report = false;
        let mut emit_ai_context = false;
        let mut i = 3;
        while i < args.len() {
          match args[i].as_str() {
            "--stack" if i + 1 < args.len() => { stack = args[i + 1].clone(); i += 2; }
            "--out" if i + 1 < args.len() => { out_dir = args[i + 1].clone(); i += 2; }
            "--incremental" => { incremental = true; i += 1; }
            "--dry-run" => { dry_run = true; i += 1; }
            "--force" => { force_overwrite = true; i += 1; }
            "--quality-report" => { emit_quality_report = true; i += 1; }
            "--ai-context" => { emit_ai_context = true; i += 1; }
            _ => { i += 1; }
          }
        }
        let project = parse_dbsp_file(Path::new(dbsp_path))?;
        let validation = validate_dbsp_project(&project);
        if !validation.valid {
          eprintln!("{}", serde_json::to_string_pretty(&validation).unwrap());
          return Err("Projektvalidierung fehlgeschlagen.".into());
        }
        let target = StackTarget::parse(&stack)?;
        let mut files = generate_stack_files(&project, target)?;
        if emit_ai_context {
          let ctx_files = generate_ai_context_files(&project, target, &files);
          files.extend(ctx_files);
        }
        if dry_run {
          let preview = preview_project_tree_diff(Path::new(&out_dir), &files)?;
          println!("{}", serde_json::to_string_pretty(&preview).unwrap());
          return Ok(());
        }
        let snapshot = serde_json::to_value(&project.data).ok();
        let report = write_project_tree_incremental(
          Path::new(&out_dir),
          &files,
          target.as_str(),
          snapshot.as_ref(),
          incremental,
          force_overwrite,
          false,
        )?;
        if emit_quality_report {
          let q_report = evaluate_generated_quality_gate(&project, target, &files);
          let out_path = Path::new(&out_dir);
          let _ = fs::write(
            out_path.join(".dbstudio").join("quality-report.json"),
            serde_json::to_string_pretty(&q_report).unwrap_or_default(),
          );
          let _ = fs::write(
            out_path.join("QUALITY_REPORT.md"),
            render_quality_report_markdown(&q_report),
          );
        }
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
        Ok(())
      }
    }
    "ai-context" => {
      if args.len() < 3 {
        return Err("Verwendung: dbstudio-cli ai-context <project.dbsp> --stack <...> --out <dir>".into());
      }
      let dbsp_path = &args[2];
      let mut stack = String::from("python-react");
      let mut out_dir = String::from("./generated-app");
      let mut i = 3;
      while i < args.len() {
        match args[i].as_str() {
          "--stack" if i + 1 < args.len() => { stack = args[i + 1].clone(); i += 2; }
          "--out" if i + 1 < args.len() => { out_dir = args[i + 1].clone(); i += 2; }
          _ => { i += 1; }
        }
      }
      let project = parse_dbsp_file(Path::new(dbsp_path))?;
      let target = StackTarget::parse(&stack)?;
      let app_files = generate_stack_files(&project, target)?;
      let ctx_files = generate_ai_context_files(&project, target, &app_files);
      let snapshot = serde_json::to_value(&project.data).ok();
      let report = write_project_tree_incremental(
        Path::new(&out_dir),
        &ctx_files,
        target.as_str(),
        snapshot.as_ref(),
        true,
        false,
        false,
      )?;
      println!("{}", serde_json::to_string_pretty(&report).unwrap());
      Ok(())
    }
    "refresh-context" => {
      if args.len() < 3 {
        return Err("Verwendung: dbstudio-cli refresh-context <app-dir>".into());
      }
      let report = refresh_custom_context_in_dir(Path::new(&args[2]))?;
      println!("{}", serde_json::to_string_pretty(&report).unwrap());
      Ok(())
    }
    "quality-check" => {
      if args.len() < 3 {
        return Err("Verwendung: dbstudio-cli quality-check <project.dbsp> --stack <...> [--out <dir>] [--run-analyzers]".into());
      }
      let dbsp_path = &args[2];
      let mut stack = String::from("python-react");
      let mut out_dir: Option<String> = None;
      let mut run_analyzers = false;
      let mut i = 3;
      while i < args.len() {
        match args[i].as_str() {
          "--stack" if i + 1 < args.len() => { stack = args[i + 1].clone(); i += 2; }
          "--out" if i + 1 < args.len() => { out_dir = Some(args[i + 1].clone()); i += 2; }
          "--run-analyzers" => { run_analyzers = true; i += 1; }
          _ => { i += 1; }
        }
      }
      let project = parse_dbsp_file(Path::new(dbsp_path))?;
      let target = StackTarget::parse(&stack)?;
      let files = generate_stack_files(&project, target)?;
      let mut q_report = evaluate_generated_quality_gate(&project, target, &files);
      if run_analyzers {
        let temp_dir = tempfile::tempdir().map_err(|e| e.to_string())?;
        let analyze_root = match &out_dir {
          Some(d) => Path::new(d).to_path_buf(),
          None => {
            let _ = write_project_tree_core(temp_dir.path(), &files, false)?;
            temp_dir.path().to_path_buf()
          }
        };
        q_report.static_analyzers = run_level2_static_analyzers(&analyze_root, target);
        q_report.gate_level = "Level 1 + Level 2 – Structural & Static Analysis".to_string();
        if q_report.static_analyzers.iter().any(|a| a.status == "failed") {
          q_report.status = "FAIL".to_string();
        }
      }
      if let Some(dir) = out_dir {
        let p = Path::new(&dir);
        let _ = fs::create_dir_all(p.join(".dbstudio"));
        let _ = fs::write(
          p.join(".dbstudio").join("quality-report.json"),
          serde_json::to_string_pretty(&q_report).unwrap_or_default(),
        );
        let _ = fs::write(
          p.join("QUALITY_REPORT.md"),
          render_quality_report_markdown(&q_report),
        );
      }
      println!("{}", serde_json::to_string_pretty(&q_report).unwrap());
      if q_report.status == "FAIL" {
        Err("Generated Code Quality Gate fehlgeschlagen.".into())
      } else {
        Ok(())
      }
    }
    "benchmark" => {
      let rows = args.get(2).and_then(|s| s.parse::<usize>().ok()).unwrap_or(10_000);
      run_benchmark(rows)
    }
    "benchmark-suite" => {
      let max_rows = args.get(2).and_then(|s| s.parse::<usize>().ok()).unwrap_or(100_000);
      let all_tiers = [1_000usize, 10_000, 100_000, 1_000_000];
      let tiers: Vec<usize> = all_tiers.into_iter().filter(|&n| n <= max_rows).collect();
      let mut results = Vec::new();
      for rows in tiers {
        let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
        let fields = vec![
          MockFieldSpec { name: "id".into(), field_type: "INTEGER".into(), length: None, is_auto_increment: Some(true), renderer_type: None },
          MockFieldSpec { name: "vorname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
          MockFieldSpec { name: "nachname".into(), field_type: "VARCHAR".into(), length: Some(60), is_auto_increment: Some(false), renderer_type: None },
          MockFieldSpec { name: "bezahlt_eur".into(), field_type: "CURRENCY".into(), length: None, is_auto_increment: Some(false), renderer_type: None },
          MockFieldSpec { name: "status".into(), field_type: "VARCHAR".into(), length: Some(30), is_auto_increment: Some(false), renderer_type: None },
        ];
        let seeded = seed_mock_rows_in_dir(dir.path(), "suite", "mitglieder", &fields, rows, "de", Some(2026))?;
        let t_sql = Instant::now();
        let sql_res = execute_project_sql_in_dir(
          dir.path(),
          "suite",
          "SELECT status, COUNT(*) AS cnt, ROUND(SUM(bezahlt_eur), 2) AS total FROM \"mitglieder\" GROUP BY status ORDER BY cnt DESC",
          Some(100),
        )?;
        let sql_ms = t_sql.elapsed().as_millis();
        let t_csv = Instant::now();
        let csv_path = dir.path().join("tier.csv");
        stream_export_project_csv_in_dir(dir.path(), "suite", "mitglieder", csv_path.to_str().unwrap(), Some(";".into()))?;
        let csv_ms = t_csv.elapsed().as_millis();
        let rows_per_sec = if seeded.duration_ms > 0 {
          (rows as u128 * 1000) / seeded.duration_ms
        } else {
          rows as u128 * 1000
        };
        results.push(serde_json::json!({
          "rows": rows,
          "seedMs": seeded.duration_ms,
          "seedRowsPerSec": rows_per_sec,
          "cteGroupByMs": sql_ms,
          "groups": sql_res.rows.len(),
          "csvStreamMs": csv_ms
        }));
      }
      println!("{}", serde_json::to_string_pretty(&serde_json::json!({
        "maxRowsRequested": max_rows,
        "tiers": results
      })).unwrap());
      Ok(())
    }
    "diagnostics" => {
      let mut out_file: Option<String> = None;
      let mut i = 2;
      while i + 1 < args.len() {
        if args[i] == "--out" {
          out_file = Some(args[i + 1].clone());
          i += 2;
        } else {
          i += 1;
        }
      }
      let diag = serde_json::json!({
        "tool": "dbstudio-cli",
        "version": "2.6.0",
        "dbspFormatVersion": "2.0",
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "supportedStacks": ["python-react", "laravel-react", "dotnet-react", "node-angular", "node-vue"],
        "supportedDialects": ["sqlite", "postgres", "mysql", "mssql"],
        "errorCodeCatalog": {
          "E_DBSP_PARSE": "Malformed .dbsp JSON",
          "E_DBSP_CHECKSUM": "SHA-256 checksum mismatch (possible file corruption)",
          "E_MIGRATE_DESTRUCTIVE": "Destructive drop blocked without --allow-destructive",
          "E_SCHEMA_DRIFT": "Live database schema differs from .dbsp model",
          "E_QUALITY_GATE": "Generated Code Quality Gate below threshold"
        }
      });
      let json_str = serde_json::to_string_pretty(&diag).unwrap();
      if let Some(p) = out_file {
        fs::write(&p, &json_str).map_err(|e| format!("Konnte Diagnosepaket nicht schreiben ({p}): {e}"))?;
      }
      println!("{json_str}");
      Ok(())
    }
    _ => {
      print_usage();
      Err(format!("Unbekannter Befehl: {}", args[1]))
    }
  }
}

fn main() {
  let args: Vec<String> = env::args().collect();
  if let Err(err) = run_cli(&args) {
    eprintln!("Fehler: {err}");
    process::exit(1);
  }
}
