use crate::system::files_secrets::protect_secret_dpapi;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalUserAccount {
  pub id: String,
  pub username: String,
  pub email: String,
  pub display_name: String,
  pub role: String, // "admin" | "editor" | "viewer"
  pub password_hash: String,
  pub created_at_ms: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicUserInfo {
  pub id: String,
  pub username: String,
  pub email: String,
  pub display_name: String,
  pub role: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatusResult {
  pub has_admin: bool,
  pub user_count: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthLoginResult {
  pub success: bool,
  pub user: PublicUserInfo,
  pub token: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamProjectShare {
  pub project_id: String,
  pub member_emails: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdUserInfo {
  pub username: String,
  pub domain: String,
  pub display_name: String,
  pub email: String,
  pub department: String,
}

fn sha256_hex(input: &[u8]) -> String {
  const K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  let mut h: [u32; 8] = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  let mut msg = input.to_vec();
  let bit_len = (msg.len() as u64) * 8;
  msg.push(0x80);
  while (msg.len() % 64) != 56 {
    msg.push(0);
  }
  msg.extend_from_slice(&bit_len.to_be_bytes());

  for chunk in msg.chunks(64) {
    let mut w = [0u32; 64];
    for i in 0..16 {
      w[i] = u32::from_be_bytes([chunk[4 * i], chunk[4 * i + 1], chunk[4 * i + 2], chunk[4 * i + 3]]);
    }
    for i in 16..64 {
      let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
      let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
      w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
    }
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
    for i in 0..64 {
      let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
      let ch = (e & f) ^ ((!e) & g);
      let t1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
      let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
      let maj = (a & b) ^ (a & c) ^ (b & c);
      let t2 = s0.wrapping_add(maj);
      hh = g;
      g = f;
      f = e;
      e = d.wrapping_add(t1);
      d = c;
      c = b;
      b = a;
      a = t1.wrapping_add(t2);
    }
    for (idx, val) in [a, b, c, d, e, f, g, hh].iter().enumerate() {
      h[idx] = h[idx].wrapping_add(*val);
    }
  }
  h.iter().map(|x| format!("{x:08x}")).collect()
}

fn hash_password(password: &str, salt: &str) -> String {
  format!("{salt}:{}", sha256_hex(format!("{salt}:{password}").as_bytes()))
}

fn verify_password(password: &str, stored: &str) -> bool {
  let Some((salt, _)) = stored.split_once(':') else {
    return false;
  };
  hash_password(password, salt) == stored
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn resolve_data_file(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("AppData-Pfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join(filename))
}

fn load_users(app: &AppHandle) -> Vec<LocalUserAccount> {
  let Ok(path) = resolve_data_file(app, "users.json") else {
    return Vec::new();
  };
  if !path.exists() {
    return Vec::new();
  }
  fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default()
}

fn save_users(app: &AppHandle, list: &[LocalUserAccount]) -> Result<(), String> {
  let path = resolve_data_file(app, "users.json")?;
  let json = serde_json::to_string_pretty(list).map_err(|e| format!("Serialisierungsfehler: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Benutzer konnten nicht gespeichert werden: {e}"))
}

fn to_public(u: &LocalUserAccount) -> PublicUserInfo {
  PublicUserInfo {
    id: u.id.clone(),
    username: u.username.clone(),
    email: u.email.clone(),
    display_name: u.display_name.clone(),
    role: u.role.clone(),
  }
}

#[tauri::command]
pub fn auth_get_status(app: AppHandle) -> AuthStatusResult {
  let users = load_users(&app);
  AuthStatusResult {
    has_admin: users.iter().any(|u| u.role == "admin"),
    user_count: users.len(),
  }
}

#[tauri::command]
pub fn auth_setup_admin(
  app: AppHandle,
  username: String,
  email: String,
  password: String,
) -> Result<AuthLoginResult, String> {
  let mut users = load_users(&app);
  if users.iter().any(|u| u.role == "admin") {
    return Err("Ein Administrator existiert bereits.".to_string());
  }
  let ms = now_ms();
  let salt = format!("s{ms}");
  let user = LocalUserAccount {
    id: format!("usr_{ms}"),
    username: username.trim().to_string(),
    email: email.trim().to_lowercase(),
    display_name: username.trim().to_string(),
    role: "admin".to_string(),
    password_hash: hash_password(&password, &salt),
    created_at_ms: ms,
  };
  let pub_info = to_public(&user);
  users.push(user);
  save_users(&app, &users)?;
  let token = protect_secret_dpapi(&format!("{}:{}", pub_info.id, ms))?;
  Ok(AuthLoginResult {
    success: true,
    user: pub_info,
    token,
  })
}

#[tauri::command]
pub fn auth_register_user(
  app: AppHandle,
  username: String,
  email: String,
  password: String,
  role: Option<String>,
) -> Result<PublicUserInfo, String> {
  let mut users = load_users(&app);
  let mail = email.trim().to_lowercase();
  if users.iter().any(|u| u.email == mail) {
    return Err("Diese E-Mail-Adresse ist bereits registriert.".to_string());
  }
  let ms = now_ms();
  let salt = format!("s{ms}");
  let user = LocalUserAccount {
    id: format!("usr_{ms}"),
    username: username.trim().to_string(),
    email: mail,
    display_name: username.trim().to_string(),
    role: role.unwrap_or_else(|| "editor".to_string()),
    password_hash: hash_password(&password, &salt),
    created_at_ms: ms,
  };
  let pub_info = to_public(&user);
  users.push(user);
  save_users(&app, &users)?;
  Ok(pub_info)
}

#[tauri::command]
pub fn auth_login(
  app: AppHandle,
  email_or_username: String,
  password: String,
) -> Result<AuthLoginResult, String> {
  let users = load_users(&app);
  let key = email_or_username.trim().to_lowercase();
  let user = users
    .iter()
    .find(|u| u.email == key || u.username.to_lowercase() == key)
    .ok_or_else(|| "Benutzer nicht gefunden.".to_string())?;
  if !verify_password(&password, &user.password_hash) {
    return Err("Ungültiges Passwort.".to_string());
  }
  let token = protect_secret_dpapi(&format!("{}:{}", user.id, now_ms()))?;
  Ok(AuthLoginResult {
    success: true,
    user: to_public(user),
    token,
  })
}

#[tauri::command]
pub fn list_team_members(app: AppHandle) -> Vec<PublicUserInfo> {
  load_users(&app).iter().map(to_public).collect()
}

#[tauri::command]
pub fn delete_team_member(app: AppHandle, email: String) -> Result<Vec<PublicUserInfo>, String> {
  let mut users = load_users(&app);
  let mail = email.trim().to_lowercase();
  users.retain(|u| u.email != mail);
  save_users(&app, &users)?;
  Ok(users.iter().map(to_public).collect())
}

#[tauri::command]
pub fn list_team_project_shares(app: AppHandle) -> Vec<TeamProjectShare> {
  let Ok(path) = resolve_data_file(&app, "team_shares.json") else {
    return Vec::new();
  };
  if !path.exists() {
    return Vec::new();
  }
  fs::read_to_string(&path)
    .ok()
    .and_then(|s| serde_json::from_str(&s).ok())
    .unwrap_or_default()
}

#[tauri::command]
pub fn assign_team_project_member(
  app: AppHandle,
  project_id: String,
  email: String,
) -> Result<Vec<TeamProjectShare>, String> {
  let mut shares = list_team_project_shares(app.clone());
  let mail = email.trim().to_lowercase();
  if let Some(entry) = shares.iter_mut().find(|s| s.project_id == project_id) {
    if !entry.member_emails.contains(&mail) {
      entry.member_emails.push(mail);
    }
  } else {
    shares.push(TeamProjectShare {
      project_id,
      member_emails: vec![mail],
    });
  }
  let path = resolve_data_file(&app, "team_shares.json")?;
  let json = serde_json::to_string_pretty(&shares).map_err(|e| format!("Fehler: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Fehler beim Speichern: {e}"))?;
  Ok(shares)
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
      .creation_flags(0x08000000)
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
