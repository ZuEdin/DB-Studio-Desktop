use super::*;
use std::fs;
use std::path::Path;
use tempfile::tempdir;

#[test]
fn upgrades_legacy_v1_dbsp_with_backup_and_verifies_checksum() {
  let dir = tempdir().unwrap();
  let file_path = dir.path().join("legacy.dbsp");
  let raw = r#"{
    "id": "p_legacy",
    "name": "LegacyApp",
    "data": {
      "tables": [
        {
          "id": "",
          "name": "Kunden",
          "fields": [
            { "id": "", "name": "id", "type": "INTEGER", "isPrimaryKey": true }
          ]
        }
      ]
    }
  }"#;
  fs::write(&file_path, raw).unwrap();

  let report = migrate_dbsp_file_with_backup(&file_path).unwrap();
  assert!(report.upgraded);
  assert_eq!(report.from_version, "1.0");
  assert_eq!(report.to_version, CURRENT_DBSP_FORMAT_VERSION);
  assert_eq!(report.assigned_missing_ids, 2);
  let backup = Path::new(report.backup_path.as_ref().unwrap());
  assert!(backup.exists());

  let upgraded = parse_dbsp_file(&file_path).unwrap();
  let validation = validate_dbsp_project(&upgraded);
  assert!(validation.valid);
  assert_eq!(validation.format_version, "2.0");
  assert_eq!(validation.checksum_status, "verified");
  assert_eq!(upgraded.migration_history.len(), 1);
}

#[test]
fn detects_corrupted_checksum_on_validation() {
  let raw = r#"{
    "formatVersion": "2.0",
    "checksumSha256": "0000000000000000000000000000000000000000000000000000000000000000",
    "id": "p_bad",
    "name": "CorruptApp",
    "data": {
      "tables": [
        { "id": "t1", "name": "items", "fields": [{ "id": "f1", "name": "id", "type": "INTEGER", "isPrimaryKey": true }] }
      ]
    }
  }"#;
  let project = parse_dbsp_str(raw).unwrap();
  let report = validate_dbsp_project(&project);
  assert!(!report.valid);
  assert_eq!(report.checksum_status, "mismatch");
}
