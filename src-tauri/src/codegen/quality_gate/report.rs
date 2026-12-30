use super::checks::GeneratedQualityReport;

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
