use super::checks::StaticAnalyzerCheck;
use crate::codegen::templates::StackTarget;
use std::path::Path;
use std::process::Command;

fn run_command_check(tool_label: &str, program: &str, args: &[&str], cwd: &Path) -> StaticAnalyzerCheck {
  match Command::new(program).args(args).current_dir(cwd).output() {
    Err(err) => StaticAnalyzerCheck {
      tool: tool_label.to_string(),
      status: if err.kind() == std::io::ErrorKind::NotFound {
        "not_installed"
      } else {
        "failed"
      }
      .into(),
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
    StackTarget::PythonReact => (
      "python",
      &["-m", "py_compile"],
      &["backend/main.py", "backend/generated/routes.py", "backend/custom/business_rules.py"],
    ),
    StackTarget::LaravelReact => (
      "php",
      &["-l"],
      &[
        "backend/routes/api.php",
        "backend/generated/routes_api.php",
        "backend/bootstrap/app.php",
        "backend/public/index.php",
        "backend/Custom/routes_custom.php",
      ],
    ),
    StackTarget::NodeAngular | StackTarget::NodeVue => (
      "node",
      &["--check"],
      &["backend/server.js", "backend/generated/routes.js", "backend/custom/businessRules.js"],
    ),
    StackTarget::DotnetReact => (
      "dotnet",
      &["build", "--nologo", "--verbosity", "quiet", "-warnaserror"],
      &["backend/App.csproj"],
    ),
  };
  for path in paths {
    let mut args = flags.to_vec();
    args.push(path);
    checks.push(run_command_check(&format!("{program} {path}"), program, &args, target_dir));
  }
  let tsc = if cfg!(windows) { "tsc.cmd" } else { "tsc" };
  checks.push(run_command_check(
    "TypeScript API client",
    tsc,
    &[
      "--noEmit",
      "--strict",
      "--typeRoots",
      "./frontend/types",
      "--target",
      "ES2022",
      "--module",
      "ESNext",
      "frontend/src/generated/apiClient.ts",
    ],
    target_dir,
  ));
  checks
}
