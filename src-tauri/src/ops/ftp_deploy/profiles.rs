use super::types::DeployProfile;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

fn resolve_profiles_path(app: &AppHandle) -> Result<PathBuf, String> {
  let base = app
    .path()
    .app_data_dir()
    .or_else(|_| app.path().document_dir())
    .map_err(|e| format!("App-Datenpfad nicht verfügbar: {e}"))?;
  let dir = base.join("DB Studio Pro");
  if !dir.exists() {
    fs::create_dir_all(&dir).map_err(|e| format!("Ordner konnte nicht angelegt werden: {e}"))?;
  }
  Ok(dir.join("deploy_profiles.json"))
}

pub(super) fn load_profiles_inner(app: &AppHandle) -> Result<Vec<DeployProfile>, String> {
  let path = resolve_profiles_path(app)?;
  if !path.exists() {
    return Ok(Vec::new());
  }
  let raw = fs::read_to_string(&path).map_err(|e| format!("Profile konnten nicht gelesen werden: {e}"))?;
  let mut list = serde_json::from_str::<Vec<DeployProfile>>(&raw)
    .map_err(|e| format!("Profile-JSON ungültig: {e}"))?;
  for p in &mut list {
    if !p.password.is_empty() {
      if let Ok(plain) = crate::system::files_secrets::unprotect_secret_dpapi(&p.password) {
        p.password = plain;
      }
    }
  }
  Ok(list)
}

pub(super) fn save_profiles_inner(app: &AppHandle, profiles: &[DeployProfile]) -> Result<(), String> {
  let path = resolve_profiles_path(app)?;
  let mut encrypted_list = profiles.to_vec();
  for p in &mut encrypted_list {
    if !p.password.is_empty() {
      let (vault_ref, _backend) =
        crate::system::files_secrets::store_secret_in_vault(&format!("ftp_profile:{}", p.id), &p.password)?;
      p.password = vault_ref;
    }
  }
  let json = serde_json::to_string_pretty(&encrypted_list)
    .map_err(|e| format!("Profile konnten nicht serialisiert werden: {e}"))?;
  fs::write(&path, json).map_err(|e| format!("Profile konnten nicht gespeichert werden: {e}"))
}

#[tauri::command]
pub fn list_deploy_profiles(app: AppHandle) -> Result<Vec<DeployProfile>, String> {
  load_profiles_inner(&app)
}

#[tauri::command]
pub fn save_deploy_profile(app: AppHandle, mut profile: DeployProfile) -> Result<Vec<DeployProfile>, String> {
  if profile.host.trim().is_empty() {
    return Err("Bitte einen Hostnamen oder eine IP-Adresse angeben.".to_string());
  }
  if profile.id.trim().is_empty() {
    let ms = SystemTime::now()
      .duration_since(UNIX_EPOCH)
      .map(|d| d.as_millis())
      .unwrap_or(0);
    profile.id = format!("prof_{ms}");
  }
  let mut list = load_profiles_inner(&app)?;
  if let Some(existing) = list.iter_mut().find(|p| p.id == profile.id) {
    *existing = profile;
  } else {
    list.push(profile);
  }
  save_profiles_inner(&app, &list)?;
  Ok(list)
}

#[tauri::command]
pub fn delete_deploy_profile(app: AppHandle, id: String) -> Result<Vec<DeployProfile>, String> {
  crate::system::files_secrets::remove_secret_from_vault("", Some(&format!("ftp_profile:{id}")));
  let mut list = load_profiles_inner(&app)?;
  list.retain(|p| p.id != id);
  save_profiles_inner(&app, &list)?;
  Ok(list)
}
