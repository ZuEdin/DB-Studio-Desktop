use super::io::{save_in_dir, write_atomic};
use crate::projects::paths::{
  find_all_files_for_id, locate_project, resolve_named_project_file, READ_BYTES,
};
use serde_json::{json, Value};
use std::fs;

#[test]
fn indexed_save_rechecks_id_after_external_replacement_and_rename() {
  let tmp = tempfile::tempdir().unwrap();
  let dir = tmp.path();
  let mut project = json!({"id":"one","name":"Club","data":{"tables":[]}});
  save_in_dir(dir, &project).unwrap();
  let original = dir.join("Club.dbsp");
  assert!(save_in_dir(dir, &json!({"id":"one","name":"Club","isMetadataOnly":true})).is_err());
  assert_eq!(
    fs::read_to_string(&original).unwrap(),
    serde_json::to_string_pretty(&project).unwrap()
  );
  fs::rename(&original, dir.join("Moved.dbsp")).unwrap();
  fs::write(&original, r#"{"id":"two"}"#).unwrap();
  project["name"] = json!("Renamed");
  save_in_dir(dir, &project).unwrap();
  assert_eq!(fs::read_to_string(original).unwrap(), r#"{"id":"two"}"#);
  assert!(!dir.join("Moved.dbsp").exists());
  assert_eq!(locate_project(dir, "one").unwrap(), Some(dir.join("Renamed.dbsp")));
}

#[test]
fn measure_indexed_save() {
  let tmp = tempfile::tempdir().unwrap();
  let dir = tmp.path();
  let mut project = json!({"id":"main","name":"Club","data":{"tables":[],"payload":"x".repeat(1024 * 1024)}});
  save_in_dir(dir, &project).unwrap();
  for i in 0..31 {
    project["id"] = json!(format!("other-{i}"));
    fs::write(dir.join(format!("{i}.dbsp")), project.to_string()).unwrap();
  }
  project["id"] = json!("main");
  READ_BYTES.set(0);
  let start = std::time::Instant::now();
  let target = resolve_named_project_file(dir, "main", "Club").unwrap();
  write_atomic(&target, &serde_json::to_string_pretty(&project).unwrap()).unwrap();
  assert_eq!(find_all_files_for_id(dir, "main"), vec![target]);
  let old = (start.elapsed(), READ_BYTES.get());
  READ_BYTES.set(0);
  let start = std::time::Instant::now();
  save_in_dir(dir, &project).unwrap();
  let new = (start.elapsed(), READ_BYTES.get());
  println!("32 x 1 MiB, save time and project bytes read: scan {old:?}, indexed {new:?}");
  assert!(new.1 * 15 < old.1);
}

#[cfg(windows)]
#[test]
fn write_failure_on_locked_windows_project_preserves_original_and_cleans_temp() {
  let tmp = tempfile::tempdir().unwrap();
  let dir = tmp.path();
  let original_project = json!({
    "id": "club-c4",
    "name": "Club",
    "data": {
      "tables": [{"id": "t1", "name": "Old", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 1}]}]
    }
  });
  save_in_dir(dir, &original_project).unwrap();
  let target = dir.join("Club.dbsp");
  let before_bytes = fs::read(&target).unwrap();

  let updated_project = json!({
    "id": "club-c4",
    "name": "Club",
    "data": {
      "tables": [
        {"id": "t1", "name": "Old", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 1}]},
        {"id": "t2", "name": "Members501", "fields": [{"name": "ID", "type": "INTEGER"}], "data": [{"ID": 2}]}
      ]
    }
  });

  // Mark the real Windows target file read-only so atomic rename fails with OS error 5
  let mut perms = fs::metadata(&target).unwrap().permissions();
  perms.set_readonly(true);
  fs::set_permissions(&target, perms).unwrap();

  let err = save_in_dir(dir, &updated_project).unwrap_err();
  assert!(err.contains("Atomares Umbenennen fehlgeschlagen") || err.contains("Temporäre Datei"));

  let mut restore_perms = fs::metadata(&target).unwrap().permissions();
  restore_perms.set_readonly(false);
  fs::set_permissions(&target, restore_perms).unwrap();

  let entries: Vec<String> = fs::read_dir(dir)
    .unwrap()
    .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
    .collect();
  assert_eq!(entries, vec!["Club.dbsp".to_string()]);
  assert_eq!(fs::read(&target).unwrap(), before_bytes);
}

#[test]
fn concurrent_saves_remain_valid_json_without_corruption() {
  let tmp = tempfile::tempdir().unwrap();
  let dir = tmp.path().to_path_buf();
  let mut handles = Vec::new();
  for worker in 0..8 {
    let d = dir.clone();
    handles.push(std::thread::spawn(move || {
      for rev in 0..5 {
        let proj = json!({
          "id": "parallel-proj",
          "name": "ParallelClub",
          "lastModified": worker * 100 + rev,
          "data": {
            "tables": [{"id": "t1", "name": "Orders", "fields": [{"name": "id", "type": "INTEGER"}], "data": [{"id": worker * 10 + rev}]}]
          }
        });
        save_in_dir(&d, &proj).unwrap();
      }
    }));
  }
  for h in handles {
    h.join().unwrap();
  }
  let final_path = dir.join("ParallelClub.dbsp");
  let parsed: Value = serde_json::from_str(&fs::read_to_string(&final_path).unwrap()).unwrap();
  assert_eq!(parsed["id"], "parallel-proj");
  assert!(parsed["data"]["tables"].as_array().unwrap().len() == 1);
  let leftovers: Vec<String> = fs::read_dir(&dir)
    .unwrap()
    .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
    .filter(|n| n.contains(".tmp."))
    .collect();
  assert!(leftovers.is_empty(), "Unexpected temp files: {leftovers:?}");
}
