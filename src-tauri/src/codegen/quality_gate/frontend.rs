use crate::codegen::templates::StackTarget;
use crate::codegen::writer::GeneratedFileEntry;
use serde::Serialize;
use serde_json::Value;

/// Prerequisites for the CLI's frontend layout. Never execute package scripts here.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FrontendAssessment {
  pub support: &'static str,
  pub issues: Vec<String>,
  pub build: &'static str,
  pub start: &'static str,
}

pub(super) fn assess_frontend(stack: StackTarget, files: &[GeneratedFileEntry]) -> FrontendAssessment {
  let (required, packages): (&[&str], &[&str]) = match stack {
    StackTarget::NodeAngular => (
      &["angular.json", "src/index.html", "src/main.ts", "src/app/app.component.ts"],
      &["@angular/core", "@angular/common", "@angular/platform-browser", "@angular/compiler", "@angular/cli"],
    ),
    StackTarget::NodeVue => (&["index.html", "src/main.ts", "src/App.vue"], &["vue"]),
    StackTarget::PythonReact | StackTarget::LaravelReact | StackTarget::DotnetReact => (
      &["index.html", "src/main.tsx", "src/App.tsx"],
      &["react", "react-dom"],
    ),
  };
  let source = |path: &str| {
    files.iter().find(|f| f.path.strip_prefix("frontend/") == Some(path))
      .map(|f| f.content.trim()).filter(|s| !s.is_empty())
  };
  let mut issues = Vec::new();
  for path in required {
    if source(path).is_none() {
      issues.push(format!("frontend/{path} fehlt oder ist leer"));
    }
  }
  if stack == StackTarget::NodeAngular {
    if let Some(app) = source("src/app/app.component.ts") {
      if !app.contains("@Component(") {
        issues.push("frontend/src/app/app.component.ts fehlt der @Component-Dekorator".into());
      }
    }
  }

  let manifest = match source("package.json") {
    None => {
      issues.push("frontend/package.json fehlt oder ist leer".into());
      Value::Null
    }
    Some(raw) => match serde_json::from_str::<Value>(raw) {
      Ok(value) if value.is_object() => value,
      _ => {
        issues.push("frontend/package.json ist kein gültiges JSON-Objekt".into());
        Value::Null
      }
    },
  };
  let declared = |section: &str, name: &str| {
    manifest[section][name].as_str().is_some_and(|s| !s.trim().is_empty())
  };
  for package in packages {
    if !declared("dependencies", package) && !declared("devDependencies", package) {
      issues.push(format!("frontend/package.json benötigt {package}"));
    }
  }
  if !declared("scripts", "build") {
    issues.push("frontend/package.json benötigt scripts.build".into());
  }
  if !declared("scripts", "start") && !declared("scripts", "dev") {
    issues.push("frontend/package.json benötigt scripts.start oder scripts.dev".into());
  }
  FrontendAssessment { support: "experimental", issues, build: "not_run", start: "not_run" }
}
