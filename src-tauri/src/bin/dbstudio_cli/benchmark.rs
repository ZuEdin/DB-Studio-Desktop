use app_lib::codegen::dbsp_schema::parse_dbsp_str;
use app_lib::codegen::templates::{generate_stack_files, StackTarget};
use app_lib::codegen::writer::write_project_tree_core;
use app_lib::db::excel_native::export_project_table_to_xlsx_in_dir;
use app_lib::db::mock_data::{seed_mock_rows_in_dir, MockFieldSpec};
use app_lib::db::sqlite::execute_project_sql_in_dir;
use app_lib::db::streaming::{stream_export_project_csv_in_dir, stream_export_project_json_in_dir};
use std::time::Instant;

pub(super) fn run_benchmark(rows: usize) -> Result<(), String> {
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

pub(super) fn run_benchmark_suite(max_rows: usize) -> Result<(), String> {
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
  println!(
    "{}",
    serde_json::to_string_pretty(&serde_json::json!({
      "maxRowsRequested": max_rows,
      "tiers": results
    }))
    .unwrap()
  );
  Ok(())
}
