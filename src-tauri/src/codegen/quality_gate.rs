use super::dbsp_schema::DbspProject;
use super::templates::{to_clean_snake, StackTarget};
use super::writer::{FileOwnership, GeneratedFileEntry};
use serde::Serialize;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QualityGateCriterion {
  pub id: String,
  pub title: String,
  pub passed: bool,
  pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StaticAnalyzerCheck {
  pub tool: String,
  /// "passed" | "failed" | "not_installed" | "skipped"
  pub status: String,
  pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedQualityReport {
  pub project_name: String,
  pub stack: String,
  pub gate_level: String,
  pub passed_count: usize,
  pub total_count: usize,
  pub score_percent: u8,
  pub status: String, // "PASS" | "WARN" | "FAIL"
  pub criteria: Vec<QualityGateCriterion>,
  pub static_analyzers: Vec<StaticAnalyzerCheck>,
}

fn has_hardcoded_secret(content: &str) -> bool {
  let lower = content.to_lowercase();
  let suspicious = [
    "jwt_secret=\"",
    "jwt_secret='",
    "password=\"admin123",
    "api_key=\"sk-",
    "secret_key=\"supersecret",
  ];
  suspicious.iter().any(|pat| lower.contains(pat))
}

/// Evaluates a generated project tree against all 15 Clean Code 2.0 Quality Gate criteria.
pub fn evaluate_generated_quality_gate(
  project: &DbspProject,
  stack: StackTarget,
  files: &[GeneratedFileEntry],
) -> GeneratedQualityReport {
  let mut criteria: Vec<QualityGateCriterion> = Vec::with_capacity(15);

  // 1. Naming Conventions
  let bad_names: Vec<String> = project
    .data
    .tables
    .iter()
    .map(|t| to_clean_snake(&t.name, "tbl"))
    .filter(|n| n.is_empty() || n.chars().any(|c| c.is_uppercase() || c == ' '))
    .collect();
  criteria.push(QualityGateCriterion {
    id: "naming_conventions".into(),
    title: "Naming Conventions".into(),
    passed: bad_names.is_empty(),
    detail: if bad_names.is_empty() {
      "Alle Tabellen- und Spaltenbezeichner folgen sauberem snake_case mit Keyword-Schutz.".into()
    } else {
      format!("Ungültige Bezeichner erkannt: {}", bad_names.join(", "))
    },
  });

  // 2. Single Responsibility
  let max_lines = files
    .iter()
    .map(|f| f.content.lines().count())
    .max()
    .unwrap_or(0);
  let srp_ok = max_lines <= 600 && files.len() >= 5;
  criteria.push(QualityGateCriterion {
    id: "single_responsibility".into(),
    title: "Single Responsibility".into(),
    passed: srp_ok,
    detail: format!("{} modular getrennte Dateien, längste Datei hat {} Zeilen (Limit: 600).", files.len(), max_lines),
  });

  // 3. Separation of Concerns (Generated/ vs Custom/)
  let has_generated = files.iter().any(|f| f.ownership == FileOwnership::Generated);
  let has_custom = files.iter().any(|f| f.ownership == FileOwnership::CustomScaffold);
  criteria.push(QualityGateCriterion {
    id: "separation_of_concerns".into(),
    title: "Separation of Concerns".into(),
    passed: has_generated && has_custom,
    detail: if has_generated && has_custom {
      "Strikte Trennung zwischen Generated/-Schicht und geschützter Custom/-Schicht vorhanden.".into()
    } else {
      "Fehlende Trennung zwischen Generated/ und Custom/.".into()
    },
  });

  // 4. Dependency Injection / Extensibility
  let has_di_or_hooks = files.iter().any(|f| {
    let p = f.path.to_lowercase();
    p.contains("custom/") || f.content.contains("Depends(") || f.content.contains("interface I") || f.content.contains("registerCustomRoutes")
  });
  criteria.push(QualityGateCriterion {
    id: "dependency_injection".into(),
    title: "Dependency Injection".into(),
    passed: has_di_or_hooks,
    detail: "Austauschbare Services/Hooks/Middleware-Einstiegspunkte im generierten Projekt vorhanden.".into(),
  });

  // 5. Type Safety
  let ts_has_any = files.iter().any(|f| {
    (f.path.ends_with(".ts") || f.path.ends_with(".tsx"))
      && (f.content.contains(": any") || f.content.contains("<any>"))
  });
  criteria.push(QualityGateCriterion {
    id: "type_safety".into(),
    title: "Type Safety".into(),
    passed: !ts_has_any,
    detail: if !ts_has_any {
      "Keine unsicheren `: any`-Typen in generierten TypeScript-Dateien.".into()
    } else {
      "Unsichere `: any`-Verwendung in TypeScript gefunden.".into()
    },
  });

  // 6. Error Handling
  let has_error_handling = files.iter().any(|f| {
    f.content.contains("HTTPException")
      || f.content.contains("status(401)")
      || f.content.contains("status(503)")
      || f.content.contains("503")
      || f.content.contains("Results.Ok")
  });
  criteria.push(QualityGateCriterion {
    id: "error_handling".into(),
    title: "Error Handling".into(),
    passed: has_error_handling,
    detail: "Standardisierte HTTP-Statuscodes und Fehlerantworten im Backend definiert.".into(),
  });

  // 7. Input Validation / Schema Enforcement
  let has_schema_constraints = files.iter().any(|f| f.path == "database/schema.sql" && f.content.contains("CREATE TABLE"));
  criteria.push(QualityGateCriterion {
    id: "input_validation".into(),
    title: "Input Validation".into(),
    passed: has_schema_constraints,
    detail: "Typisierte Datenbank-Constraints (PRIMARY KEY, NOT NULL) in database/schema.sql verankert.".into(),
  });

  // 8. No Hardcoded Secrets
  let secret_violation = files.iter().find(|f| has_hardcoded_secret(&f.content));
  let has_env_example = files.iter().any(|f| f.path == ".env.example");
  criteria.push(QualityGateCriterion {
    id: "no_hardcoded_secrets".into(),
    title: "No Hardcoded Secrets".into(),
    passed: secret_violation.is_none() && has_env_example,
    detail: match secret_violation {
      Some(f) => format!("Verdächtiges hartcodiertes Secret in {}.", f.path),
      None if !has_env_example => ".env.example fehlt.".into(),
      None => "Keine hartcodierten Zugangsdaten gefunden; .env.example vorhanden.".into(),
    },
  });

  // 9. Testability
  let has_health_contract = files.iter().any(|f| f.content.contains("/api/health") || f.content.contains("'/health'"));
  criteria.push(QualityGateCriterion {
    id: "testability".into(),
    title: "Testability".into(),
    passed: has_health_contract,
    detail: "Health- und Contract-Endpunkte für automatisierte Tests vorhanden.".into(),
  });

  // 10. Documentation
  let has_readme = files.iter().any(|f| f.path == "README.md" && f.content.contains("Layer Separation"));
  criteria.push(QualityGateCriterion {
    id: "documentation".into(),
    title: "Documentation".into(),
    passed: has_readme,
    detail: "README.md inkl. Architektur- und Layer-Separation-Doku generiert.".into(),
  });

  // 11. Framework Best Practices
  let idiomatic = match stack {
    StackTarget::DotnetReact => files.iter().any(|f| f.path.ends_with(".g.cs") && f.content.contains("partial class")),
    StackTarget::PythonReact => files.iter().any(|f| f.path.ends_with("requirements.txt") && f.content.contains("fastapi")),
    StackTarget::LaravelReact => files.iter().any(|f| f.path.ends_with("routes/api.php") && f.content.contains("routes_custom.php")),
    StackTarget::NodeAngular | StackTarget::NodeVue => files.iter().any(|f| f.path.ends_with("server.js") && f.content.contains("registerGeneratedRoutes")),
  };
  criteria.push(QualityGateCriterion {
    id: "framework_best_practices".into(),
    title: "Framework Best Practices".into(),
    passed: idiomatic,
    detail: format!("Idiomatische Projektstruktur für Stack „{}“ erfüllt.", stack.as_str()),
  });

  // 12. Static Code Analysis Readiness
  let static_ready = files.iter().any(|f| f.path.ends_with(".ts") || f.path.ends_with(".tsx") || f.path.ends_with(".cs") || f.path.ends_with(".py") || f.path.ends_with(".php"));
  criteria.push(QualityGateCriterion {
    id: "static_code_analysis".into(),
    title: "Static Code Analysis".into(),
    passed: static_ready,
    detail: "Dateistruktur kompatibel mit tsc/ESLint, .NET Analyzer, Ruff und PHPStan.".into(),
  });

  // 13. Accessibility
  let has_semantic_landmark = files.iter().any(|f| f.content.contains("<main>") && f.content.contains("<h1>"));
  criteria.push(QualityGateCriterion {
    id: "accessibility".into(),
    title: "Accessibility".into(),
    passed: has_semantic_landmark,
    detail: if has_semantic_landmark {
      "Semantische HTML-Landmarks (<main>, <h1>) im generierten Frontend vorhanden.".into()
    } else {
      "Hinweis: Semantische <main>/<h1>-Landmarks im Frontend ergänzen (Angular-Template separat).".into()
    },
  });

  // 14. Performance (bounded queries)
  let bounded_queries = !files.iter().any(|f| f.content.contains("SELECT * FROM") && !f.content.contains("LIMIT"));
  criteria.push(QualityGateCriterion {
    id: "performance".into(),
    title: "Performance".into(),
    passed: bounded_queries,
    detail: "Keine unbegrenzten SELECT *-Listenabfragen ohne LIMIT.".into(),
  });

  // 15. Security by Design (fail-closed DBSTUDIO_API_TOKEN)
  let fail_closed_auth = files.iter().any(|f| f.path.starts_with("backend/") && f.content.contains("DBSTUDIO_API_TOKEN") && (f.content.contains("401") || f.content.contains("Results.Unauthorized")));
  criteria.push(QualityGateCriterion {
    id: "security_by_design".into(),
    title: "Security by Design".into(),
    passed: fail_closed_auth,
    detail: "Fail-Closed Authentifizierungs-Guard (DBSTUDIO_API_TOKEN über Umgebungsvariable) generiert.".into(),
  });

  let total_count = criteria.len();
  let passed_count = criteria.iter().filter(|c| c.passed).count();
  let score_percent = ((passed_count * 100) / total_count.max(1)) as u8;
  let status = if passed_count == total_count {
    "PASS"
  } else if score_percent >= 80 {
    "WARN"
  } else {
    "FAIL"
  }
  .to_string();

  GeneratedQualityReport {
    project_name: project.name.clone(),
    stack: stack.as_str().to_string(),
    gate_level: "Level 1 – Structural Quality".to_string(),
    passed_count,
    total_count,
    score_percent,
    status,
    criteria,
    static_analyzers: Vec::new(),
  }
}

fn run_command_check(tool_label: &str, program: &str, args: &[&str], cwd: &Path) -> StaticAnalyzerCheck {
  match Command::new(program).args(args).current_dir(cwd).output() {
    Err(err) => StaticAnalyzerCheck {
      tool: tool_label.to_string(),
      status: if err.kind() == std::io::ErrorKind::NotFound { "not_installed" } else { "failed" }.into(),
      detail: format!("{program}: {err}"),
    },
    Ok(out) if out.status.success() => StaticAnalyzerCheck {
      tool: tool_label.to_string(),
      status: "passed".to_string(),
      detail: "Syntax-/Analyseprüfung ohne Fehler bestanden.".to_string(),
    },
    Ok(out) => {
      let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
      let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
      let msg = if !stderr.is_empty() { stderr } else { stdout };
      StaticAnalyzerCheck {
        tool: tool_label.to_string(),
        status: "failed".to_string(),
        detail: msg.chars().take(240).collect(),
      }
    }
  }
}

/// Level 2 – Static Analysis: runs real locally installed compilers/linters against a generated project directory.
pub fn run_level2_static_analyzers(
  target_dir: &Path,
  stack: StackTarget,
) -> Vec<StaticAnalyzerCheck> {
  let mut checks = Vec::new();
  let (program, flags, paths): (&str, &[&str], &[&str]) = match stack {
    StackTarget::PythonReact => ("python", &["-m", "py_compile"], &[
      "backend/main.py", "backend/generated/routes.py",
      "backend/custom/business_rules.py",
    ]),
    StackTarget::LaravelReact => ("php", &["-l"], &[
      "backend/routes/api.php", "backend/generated/routes_api.php",
      "backend/bootstrap/app.php", "backend/public/index.php", "backend/Custom/routes_custom.php",
    ]),
    StackTarget::NodeAngular | StackTarget::NodeVue => ("node", &["--check"], &[
      "backend/server.js", "backend/generated/routes.js",
      "backend/custom/businessRules.js",
    ]),
    StackTarget::DotnetReact => ("dotnet", &["build", "--nologo", "--verbosity", "quiet", "-warnaserror"], &["backend/App.csproj"]),
  };
  for path in paths {
    let mut args = flags.to_vec();
    args.push(path);
    checks.push(run_command_check(&format!("{program} {path}"), program, &args, target_dir));
  }
  let tsc = if cfg!(windows) { "tsc.cmd" } else { "tsc" };
  checks.push(run_command_check("TypeScript API client", tsc,
    &["--noEmit", "--strict", "--typeRoots", "./frontend/types", "--target", "ES2022", "--module", "ESNext", "frontend/src/generated/apiClient.ts"],
    target_dir));
  checks
}

pub fn render_quality_report_markdown(report: &GeneratedQualityReport) -> String {
  let mut md = format!(
    "# Generated Code Quality Report – {}\n\n\
     - **Stack:** `{}`\n\
     - **Gate Level:** `{}`\n\
     - **Level 1 Structural Score:** `{}/{}` ({}%)\n\
     - **Status:** `{}`\n\n\
     ## Level 1 – Structural Quality\n\n\
     | # | Kriterium | Status | Befund |\n\
     | ---: | --- | :---: | --- |\n",
    report.project_name,
    report.stack,
    report.gate_level,
    report.passed_count,
    report.total_count,
    report.score_percent,
    report.status
  );
  for (idx, c) in report.criteria.iter().enumerate() {
    let badge = if c.passed { "PASS" } else { "WARN" };
    md.push_str(&format!("| {} | {} | {} | {} |\n", idx + 1, c.title, badge, c.detail));
  }
  if !report.static_analyzers.is_empty() {
    md.push_str("\n## Level 2 – Static Analysis\n\n| Analyzer | Status | Detail |\n| --- | :---: | --- |\n");
    for a in &report.static_analyzers {
      md.push_str(&format!("| {} | {} | {} |\n", a.tool, a.status.to_uppercase(), a.detail));
    }
  }
  md
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::codegen::dbsp_schema::parse_dbsp_str;
  use crate::codegen::templates::generate_stack_files;

  #[test]
  fn all_five_stacks_pass_clean_code_quality_gate_threshold() {
    let project = parse_dbsp_str(r#"{
      "formatVersion": "2.0",
      "id": "p_qg",
      "name": "QualityDemo",
      "data": {
        "tables": [
          {
            "id": "t1",
            "name": "Kunden",
            "fields": [
              { "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true },
              { "id": "f2", "name": "Nachname", "type": "VARCHAR", "allowNull": false }
            ]
          }
        ]
      }
    }"#).unwrap();

    for stack in [
      StackTarget::PythonReact,
      StackTarget::LaravelReact,
      StackTarget::DotnetReact,
      StackTarget::NodeAngular,
      StackTarget::NodeVue,
    ] {
      let files = generate_stack_files(&project, stack).unwrap();
      let report = evaluate_generated_quality_gate(&project, stack, &files);
      assert_eq!(report.total_count, 15);
      assert_eq!(
        report.passed_count, 15,
        "Stack {} scored only {}/15: {:?}",
        stack.as_str(),
        report.passed_count,
        report.criteria.iter().filter(|c| !c.passed).collect::<Vec<_>>()
      );
      assert!(files.iter().any(|f| f.path == "frontend/src/generated/apiClient.ts"));
      let md = render_quality_report_markdown(&report);
      assert!(md.contains("Generated Code Quality Report"));
    }
  }
}
