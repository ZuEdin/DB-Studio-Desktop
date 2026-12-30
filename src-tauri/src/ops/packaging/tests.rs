use super::*;
use std::fs;
use tempfile::tempdir;

#[test]
fn clean_local_deploy_dir_removes_both_frontend_and_backend_and_keeps_env_and_git() {
  let dir = tempdir().unwrap();
  let root = dir.path();

  fs::create_dir_all(root.join(".git")).unwrap();
  fs::write(root.join(".git").join("HEAD"), "ref: refs/heads/main").unwrap();
  fs::write(root.join(".env"), "PORT=5000").unwrap();

  fs::create_dir_all(root.join("Frontend").join("src")).unwrap();
  fs::write(root.join("Frontend").join("src").join("App.tsx"), "export {}").unwrap();

  fs::create_dir_all(root.join("TestApp.Server").join("bin").join("Debug")).unwrap();
  let readonly_file = root.join("TestApp.Server").join("bin").join("Debug").join("app.dll");
  fs::write(&readonly_file, b"binary").unwrap();
  let mut perms = fs::metadata(&readonly_file).unwrap().permissions();
  perms.set_readonly(true);
  fs::set_permissions(&readonly_file, perms).unwrap();

  let removed = clean_local_deploy_dir(root.to_string_lossy().to_string()).unwrap();
  assert_eq!(removed, 2);
  assert!(!root.join("Frontend").exists());
  assert!(!root.join("TestApp.Server").exists());
  assert!(root.join(".git").exists());
  assert!(root.join(".env").exists());
}
