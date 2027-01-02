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

#[test]
fn t18_property_dbsp_parser_never_panics_on_malformed_or_fuzzed_inputs() {
  let mut state: u64 = 0x2027_0102_u64;
  let mut next_u64 = || -> u64 {
    state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
    state
  };

  let fragments = [
    "{", "}", "[", "]", "\"id\":", "\"tables\":", "null", "true", "12345",
    "\"name\":\"Ümlaut\"", ",\"fields\":[]", "\\u0000", "999999999999999999999",
  ];

  for _ in 0..200 {
    let mut payload = String::new();
    let count = (next_u64() % 12) + 1;
    for _ in 0..count {
      payload.push_str(fragments[(next_u64() as usize) % fragments.len()]);
    }
    if let Ok(parsed) = parse_dbsp_str(&payload) {
      let _ = validate_dbsp_project(&parsed);
    }
  }
}
