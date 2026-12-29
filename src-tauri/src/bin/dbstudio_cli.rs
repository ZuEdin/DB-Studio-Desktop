use app_lib::codegen::dbsp_schema::{parse_dbsp_file, parse_dbsp_str, validate_dbsp_project};
use app_lib::codegen::templates::{generate_stack_files, StackTarget};
use app_lib::codegen::writer::write_project_tree_core;
use app_lib::db::excel_native::export_project_table_to_xlsx_in_dir;
use app_lib::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
use app_lib::db::sqlite::execute_project_sql_in_dir;
use app_lib::db::streaming::{stream_export_project_csv_in_dir, stream_export_project_json_in_dir};
use std::env;
use std::path::Path;
use std::process;
use std::time::Instant;

fn print_usage() {
  eprintln!(
    "DB Studio Pro Headless CLI\n\n\
     Usage:\n\
       dbstudio-cli validate <project.dbsp>\n\
       dbstudio-cli generate <project.dbsp> --stack <python-react|laravel-react|dotnet-react|node-angular|node-vue> --out <dir>\n\
       dbstudio-cli benchmark [rows]\n"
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
  let files = generate_stack_files(&proj, StackTarget::PythonReact);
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
    "generate" => {
      if args.len() < 3 {
        Err("Fehlender Pfad zur .dbsp-Datei.".into())
      } else {
        let dbsp_path = &args[2];
        let mut stack = String::from("python-react");
        let mut out_dir = String::from("./generated-app");
        let mut i = 3;
        while i + 1 < args.len() {
          match args[i].as_str() {
            "--stack" => { stack = args[i + 1].clone(); i += 2; }
            "--out" => { out_dir = args[i + 1].clone(); i += 2; }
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
        let files = generate_stack_files(&project, target);
        let report = write_project_tree_core(Path::new(&out_dir), &files, false)?;
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
        Ok(())
      }
    }
    "benchmark" => {
      let rows = args.get(2).and_then(|s| s.parse::<usize>().ok()).unwrap_or(10_000);
      run_benchmark(rows)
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
