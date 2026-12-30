use super::manifests::studio_packages;
use super::*;
use std::fs;

#[test]
fn shared_frontends_require_current_sheetjs() {
  let dir = tempfile::tempdir().unwrap();
  let file = dir.path().join("node_modules/xlsx/package.json");
  fs::create_dir_all(file.parent().unwrap()).unwrap();
  let studio: serde_json::Value =
    serde_json::from_str(include_str!("../../../../frontend/package.json")).unwrap();
  for stack in ["react-vite", "angular-app", "vue-vite", "tauri-desktop"] {
    let manifest: serde_json::Value =
      serde_json::from_str(&stack_package_json(stack).unwrap()).unwrap();
    assert_eq!(manifest["dependencies"]["xlsx"], studio["dependencies"]["xlsx"]);
    if stack != "tauri-desktop" {
      assert_eq!(manifest["devDependencies"]["tailwindcss"], studio_packages()["tailwindcss"]);
    }
    let tailwind = dir.path().join("node_modules/tailwindcss/package.json");
    fs::create_dir_all(tailwind.parent().unwrap()).unwrap();
    fs::write(&tailwind, r#"{"name":"tailwindcss","version":"2.0.0"}"#).unwrap();
    fs::write(
      &file,
      serde_json::json!({"name":"xlsx","version":studio_packages()["xlsx_version"]}).to_string(),
    )
    .unwrap();
    assert_eq!(frontend_packages_ready(dir.path(), stack), stack == "tauri-desktop");
    fs::write(
      &tailwind,
      serde_json::json!({"name":"tailwindcss","version":studio_packages()["tailwind_version"]})
        .to_string(),
    )
    .unwrap();
    assert!(frontend_packages_ready(dir.path(), stack));
    for (contents, expected) in [
      ("{}", false),
      (r#"{"name":"xlsx","version":"0.18.5"}"#, false),
    ] {
      fs::write(&file, contents).unwrap();
      assert_eq!(frontend_packages_ready(dir.path(), stack), expected);
    }
  }
  assert!(frontend_packages_ready(dir.path(), "node-express"));
}
