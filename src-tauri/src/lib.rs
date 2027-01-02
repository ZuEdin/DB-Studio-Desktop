pub mod codegen;
pub mod db;
mod network;
mod ops;
mod ipc_guard;
mod plugins;
mod projects;
mod runtimes;
mod system;

use projects::commands::{
  build_access_payload, PendingAccessFile, PendingOpenFile,
};
use projects::paths::{is_access_extension, is_project_extension};
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

#[derive(Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct HealthResponse {
  pub status: String,
  pub service: String,
  pub version: String,
  pub environment: String,
  pub runtime: String,
}

#[tauri::command]
fn health_check() -> HealthResponse {
  HealthResponse {
    status: "ok".to_string(),
    service: "DB Studio Pro Tauri IPC Engine".to_string(),
    version: env!("CARGO_PKG_VERSION").to_string(),
    environment: if cfg!(debug_assertions) {
      "Development Desktop".to_string()
    } else {
      "Production Desktop".to_string()
    },
    runtime: "rust-tauri-v2".to_string(),
  }
}

#[tauri::command]
fn get_api_ipc_routes() -> Vec<&'static str> {
  vec![
    "/api/health -> health_check",
    "projects/* -> save_local_project, list_local_projects, get_local_project, delete_local_project, take_pending_open_file, take_pending_access_file",
    "runtimes/* -> get_shared_runtimes_status, prepare_shared_runtime, update_shared_runtime, link_project_to_shared_runtime, deploy_and_run_local_project",
    "ops/* -> create_local_backup, list_local_backups, local_git_*, run_docker_compose, build_local_tauri_app, clean_local_deploy_dir, reveal_in_explorer, list_running_processes, stop_local_runner",
    "db/* -> sqlite_inspect_file, sqlite_execute_query, sqlite_sync_project_tables, sqlite_query_project_page, access_inspect_native_oledb",
    "network/* -> execute_native_http_request, call_gemini_native, check_app_update, send_local_smtp_email, start_lan_team_server, stop_lan_team_server",
    "system/* -> save_native_file_bytes, save_secure_secret, load_secure_secret, start_express_sidecar, stop_express_sidecar",
  ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  #[cfg(target_os = "linux")]
  match dbus_secret_service_keyring_store::Store::new() {
    Ok(store) => keyring_core::set_default_store(store),
    Err(err) => log::error!("Secret Service initialization failed: {err}"),
  }

  let initial_file = std::env::args()
    .skip(1)
    .find(|arg| is_project_extension(arg) && PathBuf::from(arg).is_file());

  let initial_access_file = std::env::args()
    .skip(1)
    .find(|arg| is_access_extension(arg) && PathBuf::from(arg).is_file());

  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
      }
      if let Some(file_arg) = args.iter().skip(1).find(|arg| is_project_extension(arg) && PathBuf::from(arg).is_file()) {
        if let Ok(content) = fs::read_to_string(file_arg) {
          if let Ok(parsed) = serde_json::from_str::<Value>(&content) {
            let _ = app.emit("open-dbsp-project", parsed);
          }
        }
      } else if let Some(access_arg) = args.iter().skip(1).find(|arg| is_access_extension(arg) && PathBuf::from(arg).is_file()) {
        if let Ok(payload) = build_access_payload(access_arg) {
          let _ = app.emit("open-access-file", payload);
        }
      }
    }))
    .manage(PendingOpenFile(Mutex::new(initial_file)))
    .manage(PendingAccessFile(Mutex::new(initial_access_file)))
    .manage(ops::process_manager::ProcessRegistry::default())
    .manage(network::lan_server::LanServerState::default())
    .manage(system::sidecar::SidecarState::default())
    .manage(system::window_control::PreviousWindowBounds::default())
    .manage(system::window_control::MainWindowStateCache::default())
    .manage(system::window_control::DetachedBootstrapStore::default())
    .manage(db::online_drivers::OnlinePoolRegistry::default())
    .manage(system::fs_watcher::FsWatcherRegistry::default())
    .manage(ops::scheduler::SchedulerState::default())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_shell::init())
    .invoke_handler(ipc_guard::guard(tauri::generate_handler![
      health_check,
      get_api_ipc_routes,
      // projects
      projects::commands::get_local_projects_dir,
      projects::commands::save_local_project,
      projects::commands::list_local_projects,
      projects::commands::get_local_project,
      projects::commands::update_local_project_scope,
      projects::commands::delete_local_project,
      projects::commands::take_pending_open_file,
      projects::commands::take_pending_access_file,
      projects::commands::read_dropped_file_bytes,
      projects::commands::write_text_file,
      projects::commands::is_runtime_mode_requested,
      projects::diff_merge::compute_project_schema_diff,
      projects::diff_merge::merge_projects_three_way,
      // runtimes
      runtimes::cache::get_shared_runtimes_status,
      runtimes::stacks::set_shared_runtimes_dir,
      runtimes::cache::prepare_shared_runtime,
      runtimes::cache::update_shared_runtime,
      runtimes::cache::link_project_to_shared_runtime,
      runtimes::cache::clean_shared_runtime,
      runtimes::toolchains::check_system_toolchains,
      runtimes::toolchains::install_system_toolchain,
      runtimes::deployer::deploy_and_run_local_project,
      runtimes::deployer::restart_local_runner,
      runtimes::deployer::open_runner_window,
      runtimes::deployer::focus_runner_window_if_open,
      runtimes::deployer::inspect_deploy_dir_state,
      // ops
      ops::backups::create_local_backup,
      ops::backups::list_local_backups,
      ops::backups::restore_local_backup,
      ops::git::local_git_status,
      ops::git::local_git_init,
      ops::git::local_git_commit,
      ops::git::local_git_branches,
      ops::git::local_git_pull,
      ops::git::local_git_push,
      ops::git::local_git_clone,
      ops::git::local_git_set_remote,
      ops::git::generate_cicd_pipeline,
      ops::git::create_remote_git_repo,
      ops::git_account::get_git_account,
      ops::git_account::connect_git_account,
      ops::git_account::disconnect_git_account,
      ops::git_account::list_git_remote_repos,
      ops::git_account::create_git_repo_with_account,
      ops::git_account::git_publish_project_files,
      ops::packaging::run_docker_compose,
      ops::packaging::generate_docker_compose,
      ops::packaging::sync_tauri_icons_to_project,
      ops::packaging::build_local_tauri_app,
      ops::packaging::render_html_to_pdf,
      ops::pdf_native::export_native_vector_pdf,
      ops::docx_native::export_native_docx,
      ops::zip_native::write_zip_bundle,
      ops::zip_native::write_generated_project_tree,
      ops::scheduler::register_scheduled_job,
      ops::scheduler::list_scheduled_jobs,
      ops::scheduler::remove_scheduled_job,
      ops::scheduler::run_scheduled_job_now,
      ops::ftp_deploy::list_deploy_profiles,
      ops::ftp_deploy::save_deploy_profile,
      ops::ftp_deploy::delete_deploy_profile,
      ops::ftp_deploy::detect_deploy_files,
      ops::ftp_deploy::test_ftp_connection,
      ops::ftp_deploy::upload_deploy_files,
      ops::ftp_deploy::cancel_ftp_upload,
      ops::ftp_deploy::check_deployment_health,
      ops::packaging::clean_local_deploy_dir,
      ops::packaging::reveal_in_explorer,
      ops::process_manager::list_running_processes,
      ops::process_manager::get_recent_runner_logs,
      ops::process_manager::stop_local_runner,
      ops::process_manager::check_port_in_use,
      ops::process_manager::get_environment_health,
      ops::process_manager::check_latest_tool_versions,
      ops::process_manager::launch_tool_update,
      ops::process_manager::check_project_dependencies,
      ops::process_manager::launch_npm_install,
      ops::process_manager::kill_port_process,
      // plugins
      plugins::get_plugins_dir,
      plugins::list_installed_plugins,
      plugins::save_installed_plugin,
      plugins::delete_installed_plugin,
      plugins::verify_plugin_manifest,
      plugins::generate_plugin_signing_keypair,
      plugins::sign_plugin_manifest,
      plugins::execute_plugin_cli_command,
      system::autostart::get_windows_autostart,
      system::autostart::set_windows_autostart,
      system::tray::minimize_to_tray,
      system::fs_watcher::watch_path_changes,
      system::fs_watcher::unwatch_path_changes,
      // db
      db::sqlite::sqlite_inspect_file,
      db::sqlite::sqlite_execute_query,
      db::sqlite::sqlite_execute_project_sql,
      db::sqlite::sqlite_sync_project_tables,
      db::sqlite::sqlite_export_to_file,
      db::sqlite::sqlite_query_project_page,
      db::sqlite::sqlite_search_project_page,
      db::sqlite::sqlite_global_search,
      db::excel_native::excel_inspect_workbook,
      db::excel_native::excel_import_sheet_preview,
      db::excel_native::excel_import_sheet_to_sqlite,
      db::excel_native::excel_export_table_to_xlsx,
      db::excel_native::excel_export_sqlite_to_xlsx,
      db::excel_native::excel_export_project_table_to_xlsx,
      db::streaming::stream_export_sqlite_csv,
      db::streaming::stream_export_project_table_csv,
      db::streaming::stream_export_project_table_json,
      db::streaming::stream_import_csv_to_sqlite,
      db::streaming::stream_export_sql_dump,
      db::mock_data::generate_mock_rows_native,
      db::mock_data::sqlite_seed_mock_rows,
      // codegen
      codegen::codegen_validate_dbsp_file,
      codegen::codegen_validate_dbsp_json,
      codegen::codegen_write_project_tree,
      codegen::codegen_generate_from_dbsp,
      codegen::codegen_generate_from_json,
      codegen::codegen_preview_incremental_diff,
      codegen::codegen_preview_incremental_diff_json,
      codegen::codegen_evaluate_quality_gate,
      codegen::codegen_evaluate_quality_gate_json,
      codegen::codegen_generate_ai_context,
      codegen::codegen_plan_schema_migration_json,
      codegen::codegen_detect_sqlite_drift_json,
      codegen::codegen_upgrade_dbsp_file,
      db::connections::list_db_connections,
      db::connections::save_db_connection,
      db::connections::delete_db_connection,
      db::connections::check_sql_safety,
      db::online_drivers::online_db_test_connection,
      db::online_drivers::online_db_inspect_schema,
      db::online_drivers::online_db_query,
      db::online_drivers::online_db_import_tables,
      db::online_drivers::clear_online_db_pool,
      db::access_oledb::access_inspect_native_oledb,
      db::access_oledb::access_cancel_native_oledb,
      db::access_oledb::access_export_native_oledb,
      // network
      network::http_ai::execute_native_http_request,
      network::http_ai::call_gemini_native,
      network::http_ai::check_app_update,
      network::http_ai::list_cached_apis,
      network::http_ai::save_cached_api,
      network::http_ai::delete_cached_api,
      network::http_ai::update_cached_api_data,
      network::http_ai::refresh_cached_api,
      network::smtp::send_local_smtp_email,
      network::lan_server::get_lan_server_status,
      network::lan_server::start_lan_team_server,
      network::lan_server::stop_lan_team_server,
      network::lan_server::list_webhook_queue,
      network::lan_server::ack_webhook_event,
      network::lan_server::clear_webhook_queue,
      network::auth_ad::auth_get_status,
      network::auth_ad::auth_setup_admin,
      network::auth_ad::auth_register_user,
      network::auth_ad::auth_login,
      network::auth_ad::list_team_members,
      network::auth_ad::delete_team_member,
      network::auth_ad::list_team_project_shares,
      network::auth_ad::assign_team_project_member,
      network::auth_ad::ad_whoami,
      network::auth_ad::ad_search_users,
      // system
      system::files_secrets::save_native_file_bytes,
      system::files_secrets::save_secure_secret,
      system::files_secrets::load_secure_secret,
      system::files_secrets::delete_secure_secret,
      system::files_secrets::get_secret_storage_status,
      system::files_secrets::list_api_tokens,
      system::files_secrets::save_api_token,
      system::files_secrets::delete_api_token,
      system::logger::get_app_logs_dir,
      system::logger::read_recent_app_logs,
      system::sidecar::get_sidecar_status,
      system::sidecar::start_express_sidecar,
      system::sidecar::stop_express_sidecar,
      system::window_control::exit_app,
      system::window_control::close_current_window,
      system::window_control::get_detached_bootstrap,
      system::window_control::get_monitor_info,
      system::window_control::toggle_span_all_monitors,
      system::window_control::open_detached_window,
      system::window_control::toggle_current_window_devtools,
      system::window_control::open_js_console_window
    ]))
    .setup(|app| {
      system::logger::install_panic_hook(app.handle());
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      system::tray::setup_system_tray(app)?;
      system::window_control::restore_main_window_state(app.handle());
      Ok(())
    })
    .on_window_event(|window, event| {
      if window.label() == "main"
        && matches!(event, tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_))
      {
        if let Some(main_win) = window.app_handle().get_webview_window("main") {
          system::window_control::record_main_window_bounds(&main_win);
        }
      }
      if matches!(event, tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed) {
        let label = window.label();
        if label == "dbstudio_local_runner" {
          ops::process_manager::stop_all_runners(window.app_handle());
        } else if label == "main" {
          let app = window.app_handle();
          if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
            system::window_control::save_main_window_state(app);
          }
          ops::process_manager::stop_all_runners(app);
          network::lan_server::stop_lan_server_internal(app);
          system::sidecar::stop_sidecar_internal(app);
          for (label, w) in app.webview_windows() {
            if label != "main" {
              let _ = w.destroy();
            }
          }
          if matches!(event, tauri::WindowEvent::Destroyed) {
            app.exit(0);
          }
        }
      }
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app_handle, event| {
      match event {
        tauri::RunEvent::Exit => {
          ops::process_manager::stop_all_runners(app_handle);
          network::lan_server::stop_lan_server_internal(app_handle);
          system::sidecar::stop_sidecar_internal(app_handle);
        }
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen {
          has_visible_windows,
          ..
        } => {
          if !has_visible_windows {
            if let Some(win) = app_handle.get_webview_window("main") {
              let _ = win.show();
              let _ = win.unminimize();
              let _ = win.set_focus();
            }
          }
        }
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Opened { urls } => {
          for url in urls {
            if let Ok(path) = url.to_file_path() {
              if let Some(path_str) = path.to_str() {
                if is_project_extension(path_str) && path.is_file() {
                  if let Ok(mut pending) = app_handle.state::<PendingOpenFile>().0.lock() {
                    *pending = Some(path_str.to_string());
                  }
                  if let Ok(content) = fs::read_to_string(&path) {
                    if let Ok(parsed) = serde_json::from_str::<Value>(&content) {
                      let _ = app_handle.emit("open-dbsp-project", parsed);
                    }
                  }
                } else if is_access_extension(path_str) && path.is_file() {
                  if let Ok(mut pending) = app_handle.state::<PendingAccessFile>().0.lock() {
                    *pending = Some(path_str.to_string());
                  }
                  if let Ok(payload) = build_access_payload(path_str) {
                    let _ = app_handle.emit("open-access-file", payload);
                  }
                }
              }
            }
          }
        }
        _ => {}
      }
    });
}
