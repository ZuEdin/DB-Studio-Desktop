use super::frontend::{assess_frontend, FrontendAssessment};
use crate::codegen::dbsp_schema::DbspProject;
use crate::codegen::templates::{to_clean_snake, StackTarget};
use crate::codegen::writer::{FileOwnership, GeneratedFileEntry};
use serde::Serialize;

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
  pub frontend: FrontendAssessment,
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

/// Static indicators only. Missing frontend prerequisites override the percentage.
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
      "Normalisierte Tabellennamen enthalten keine Großbuchstaben oder Leerzeichen.".into()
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
    title: "File count and length".into(),
    passed: srp_ok,
    detail: format!(
      "{} Dateien (Minimum 5), längste Datei hat {} Zeilen (Limit 600).",
      files.len(),
      max_lines
    ),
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
    p.contains("custom/")
      || f.content.contains("Depends(")
      || f.content.contains("interface I")
      || f.content.contains("registerCustomRoutes")
  });
  criteria.push(QualityGateCriterion {
    id: "dependency_injection".into(),
    title: "Dependency Injection".into(),
    passed: has_di_or_hooks,
    detail: "Suche nach Custom-Pfaden oder bekannten Hook- und Interface-Mustern.".into(),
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
  let has_error_handling = files.iter().filter(|f| f.path.starts_with("backend/")).any(|f| {
    f.content.contains("HTTPException")
      || f.content.contains("status(401)")
      || f.content.contains("status(503)")
      || f.content.contains("Results.Unauthorized")
      || f.content.contains("abort(401")
  });
  criteria.push(QualityGateCriterion {
    id: "error_handling".into(),
    title: "Error Handling".into(),
    passed: has_error_handling,
    detail: "Suche nach Mustern für HTTP-Fehler im Backend.".into(),
  });

  // 7. Input Validation / Schema Enforcement
  let has_schema_constraints = files
    .iter()
    .any(|f| f.path == "database/schema.sql" && f.content.contains("CREATE TABLE"));
  criteria.push(QualityGateCriterion {
    id: "input_validation".into(),
    title: "SQL schema".into(),
    passed: has_schema_constraints,
    detail: "Suche nach CREATE TABLE in database/schema.sql.".into(),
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
  let has_health_contract = files
    .iter()
    .any(|f| f.content.contains("/api/health") || f.content.contains("'/health'"));
  criteria.push(QualityGateCriterion {
    id: "testability".into(),
    title: "Testability".into(),
    passed: has_health_contract,
    detail: "Suche nach einem Health-Pfad im Quelltext. Keine HTTP-Anfrage ausgeführt.".into(),
  });

  // 10. Documentation
  let has_readme = files
    .iter()
    .any(|f| f.path == "README.md" && f.content.contains("Layer Separation"));
  criteria.push(QualityGateCriterion {
    id: "documentation".into(),
    title: "Documentation".into(),
    passed: has_readme,
    detail: "Suche nach Layer Separation in README.md.".into(),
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
    detail: format!("Suche nach einem Backend-Framework-Merkmal für {}.", stack.as_str()),
  });

  // 12. File extensions and a standalone API-client check cannot prove a frontend build.
  let frontend = assess_frontend(stack, files);
  criteria.push(QualityGateCriterion {
    id: "frontend_build_start".into(),
    title: "Frontend build & start".into(),
    passed: frontend.build == "passed" && frontend.start == "passed",
    detail: "Build und Start der Frontend-App wurden nicht ausgeführt.".into(),
  });

  // 13. A template string with HTML tags cannot establish frontend readiness.
  criteria.push(QualityGateCriterion {
    id: "frontend_prerequisites".into(),
    title: "Frontend prerequisites".into(),
    passed: frontend.issues.is_empty(),
    detail: if frontend.issues.is_empty() {
      "Erwartete Dateien, Skripte und Paketdeklarationen vorhanden.".into()
    } else {
      frontend.issues.join(" · ")
    },
  });

  // 14. Performance (bounded queries)
  let bounded_queries = !files
    .iter()
    .any(|f| f.content.contains("SELECT * FROM") && !f.content.contains("LIMIT"));
  criteria.push(QualityGateCriterion {
    id: "performance".into(),
    title: "Performance".into(),
    passed: bounded_queries,
    detail: "Dateiweise Suche nach SELECT * FROM ohne LIMIT im selben Dokument.".into(),
  });

  // 15. Security by Design (fail-closed DBSTUDIO_API_TOKEN)
  let fail_closed_auth = files.iter().any(|f| {
    f.path.starts_with("backend/")
      && f.content.contains("DBSTUDIO_API_TOKEN")
      && (f.content.contains("401") || f.content.contains("Results.Unauthorized"))
  });
  criteria.push(QualityGateCriterion {
    id: "security_by_design".into(),
    title: "Security by Design".into(),
    passed: fail_closed_auth,
    detail: "Suche nach DBSTUDIO_API_TOKEN und einem 401-Muster in derselben Backend-Datei.".into(),
  });

  let total_count = criteria.len();
  let passed_count = criteria.iter().filter(|c| c.passed).count();
  let score_percent = ((passed_count * 100) / total_count.max(1)) as u8;
  let status = if !frontend.issues.is_empty() || score_percent < 80 {
    "FAIL"
  } else if passed_count == total_count {
    "PASS"
  } else {
    // Structural evidence alone cannot certify a working application.
    "WARN"
  }
  .to_string();

  GeneratedQualityReport {
    project_name: project.name.clone(),
    stack: stack.as_str().to_string(),
    gate_level: "Level 1 – Structural Quality".to_string(),
    frontend,
    passed_count,
    total_count,
    score_percent,
    status,
    criteria,
    static_analyzers: Vec::new(),
  }
}
