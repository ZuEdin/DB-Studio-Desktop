use serde::Serialize;
#[cfg(target_os = "windows")]
use std::process::Command;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdUserInfo {
  pub username: String,
  pub domain: String,
  pub display_name: String,
  pub email: String,
  pub department: String,
}

#[tauri::command]
pub fn ad_whoami() -> AdUserInfo {
  let username = std::env::var("USERNAME").unwrap_or_else(|_| "user".to_string());
  let domain = std::env::var("USERDOMAIN").unwrap_or_else(|_| "LOCAL".to_string());
  AdUserInfo {
    username: username.clone(),
    domain,
    display_name: username,
    email: String::new(),
    department: String::new(),
  }
}

#[tauri::command]
pub fn ad_search_users(query: String) -> Result<Vec<AdUserInfo>, String> {
  #[cfg(not(target_os = "windows"))]
  {
    let _ = query;
    return Ok(Vec::new());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let safe_q = query.trim().replace('\'', "").replace('*', "");
    if safe_q.is_empty() {
      return Ok(Vec::new());
    }
    let script = format!(
      r#"
$ErrorActionPreference = 'SilentlyContinue'
$searcher = [adsisearcher]"(&(objectCategory=person)(objectClass=user)(|(samaccountname=*{safe_q}*)(displayname=*{safe_q}*)(mail=*{safe_q}*)))"
$searcher.SizeLimit = 25
$res = $searcher.FindAll()
$list = @()
foreach ($r in $res) {{
  $p = $r.Properties
  $list += @{{
    username = "$($p['samaccountname'])"
    domain = "$env:USERDOMAIN"
    displayName = "$($p['displayname'])"
    email = "$($p['mail'])"
    department = "$($p['department'])"
  }}
}}
if ($list.Count -eq 0) {{ Write-Output '[]' }} else {{ $list | ConvertTo-Json -Compress }}
"#
    );
    let out = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", &script])
      .creation_flags(0x0800_0000)
      .output()
      .map_err(|e| format!("AD-Suche fehlgeschlagen: {e}"))?;
    let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if raw.is_empty() || raw == "[]" {
      return Ok(Vec::new());
    }
    let val: serde_json::Value = serde_json::from_str(&raw).unwrap_or(serde_json::Value::Array(vec![]));
    let arr = match val {
      serde_json::Value::Array(a) => a,
      obj @ serde_json::Value::Object(_) => vec![obj],
      _ => Vec::new(),
    };
    Ok(
      arr
        .into_iter()
        .map(|v| AdUserInfo {
          username: v.get("username").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
          domain: v.get("domain").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
          display_name: v.get("displayName").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
          email: v.get("email").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
          department: v.get("department").and_then(|x| x.as_str()).unwrap_or_default().to_string(),
        })
        .collect(),
    )
  }
}
