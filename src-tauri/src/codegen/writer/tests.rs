use super::path_guard::safe_join;
use super::*;
use std::fs;
use tempfile::tempdir;

#[test]
fn incremental_regeneration_preserves_custom_scaffolds_and_edited_generated_files() {
  let dir = tempdir().unwrap();
  let v1_files = vec![
    GeneratedFileEntry::generated(
      "Generated/Models/Customer.g.cs",
      "public partial class Customer { public int Id { get; set; } }",
    ),
    GeneratedFileEntry::custom_scaffold("Custom/Services/CustomerService.cs", "// initial scaffold"),
  ];

  let first =
    write_project_tree_incremental(dir.path(), &v1_files, "dotnet-react", None, true, false, false)
      .unwrap();
  assert_eq!(first.written_files, 2);
  assert!(dir.path().join(".dbstudio/manifest.json").exists());
  assert!(dir.path().join(".dbstudio/generation-history.json").exists());

  // Simulate developer customizing both Custom/ and manually editing a Generated/ file
  fs::write(
    dir.path().join("Custom/Services/CustomerService.cs"),
    "// 6 months of custom business logic",
  )
  .unwrap();
  fs::write(
    dir.path().join("Generated/Models/Customer.g.cs"),
    "// manual hotfix in generated file",
  )
  .unwrap();

  let v2_files = vec![
    GeneratedFileEntry::generated(
      "Generated/Models/Customer.g.cs",
      "public partial class Customer { public int Id { get; set; } public string Email { get; set; } }",
    ),
    GeneratedFileEntry::custom_scaffold("Custom/Services/CustomerService.cs", "// initial scaffold"),
    GeneratedFileEntry::generated(
      "Generated/Models/Order.g.cs",
      "public partial class Order { public int Id { get; set; } }",
    ),
  ];

  // Preview must flag the conflict and preserve the Custom/ scaffold
  let preview = preview_project_tree_diff(dir.path(), &v2_files).unwrap();
  assert_eq!(preview.create_count, 1);
  assert_eq!(preview.preserved_custom_count, 1);
  assert_eq!(preview.conflict_modified_count, 1);

  // Incremental write without --force must NOT overwrite either file, but MUST create Order.g.cs
  let second =
    write_project_tree_incremental(dir.path(), &v2_files, "dotnet-react", None, true, false, false)
      .unwrap();
  assert_eq!(second.written_files, 1);
  assert_eq!(second.preserved_custom_files, 1);
  assert_eq!(second.conflict_skipped_files, 1);
  assert_eq!(
    fs::read_to_string(dir.path().join("Custom/Services/CustomerService.cs")).unwrap(),
    "// 6 months of custom business logic"
  );
  assert_eq!(
    fs::read_to_string(dir.path().join("Generated/Models/Customer.g.cs")).unwrap(),
    "// manual hotfix in generated file"
  );
  assert!(dir.path().join("Generated/Models/Order.g.cs").exists());
}

#[test]
fn missing_manifest_treats_existing_files_as_protected_conflict() {
  let dir = tempdir().unwrap();
  // Pre-existing file with NO .dbstudio/manifest.json
  fs::create_dir_all(dir.path().join("backend")).unwrap();
  fs::write(dir.path().join("backend/Program.cs"), "// existing hand-written app").unwrap();

  let planned = vec![
    GeneratedFileEntry::generated("backend/Program.cs", "// newly generated"),
    GeneratedFileEntry::generated("backend/NewFile.cs", "// brand new"),
  ];

  let preview = preview_project_tree_diff(dir.path(), &planned).unwrap();
  assert_eq!(preview.conflict_modified_count, 1);
  assert_eq!(preview.create_count, 1);
  assert!(preview
    .items
    .iter()
    .any(|i| i.path == "backend/Program.cs" && i.action == "conflict_unknown_existing"));

  let report =
    write_project_tree_incremental(dir.path(), &planned, "dotnet-react", None, true, false, false)
      .unwrap();
  assert_eq!(report.conflict_skipped_files, 1);
  assert_eq!(report.written_files, 1);
  assert_eq!(
    fs::read_to_string(dir.path().join("backend/Program.cs")).unwrap(),
    "// existing hand-written app"
  );
}

#[test]
fn safe_join_rejects_symlink_or_junction_escape() {
  let target = tempdir().unwrap();
  let outside = tempdir().unwrap();
  let link_path = target.path().join("linked_dir");

  #[cfg(windows)]
  let created = std::process::Command::new("cmd")
    .args(["/C", "mklink", "/J", link_path.to_str().unwrap(), outside.path().to_str().unwrap()])
    .status()
    .map(|s| s.success())
    .unwrap_or(false);

  #[cfg(unix)]
  let created = std::os::unix::fs::symlink(outside.path(), &link_path).is_ok();

  if created {
    let err = safe_join(target.path(), "linked_dir/escape.txt").unwrap_err();
    assert!(err.contains("Symlink/Junction-Schutz"), "Unexpected error: {err}");
  }
}
