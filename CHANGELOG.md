# Changelog

All notable changes to **DB Studio Pro Desktop** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security
- **CSP-Safe Expression Evaluator (B1):** Replaced all `new Function()` calls across 13 frontend modules with a recursive-descent, prototype-pollution-safe parser (`frontend/utils/safeExpressionParser.ts`), restoring formula, visibility, and validation rules under Tauri's strict production CSP.
- **Fail-Closed Generated Backend Auth (B3):** Removed unsigned `X-User-Role` and `dummy-jwt-token-for-*` bypasses from all 4 ActionQuery and MakeTable generators (Python, Node, Laravel, .NET); enforced constant-time HS256 JWT verification against `JWT_SECRET` and added `/api/*` auth middleware when user login is enabled.
- **Hardened LAN Team Server (B4):** Default bind changed to `127.0.0.1`, added per-session 256-bit `OsRng` pairing token middleware on all project/WebSocket/webhook routes, disabled parallel HTTP when HTTPS is active, and locked `POST /api/project` to the active shared `project_id`.
- **Argon2id Password Hashing (B9):** Replaced custom single-round SHA-256 + timestamp salt with `Argon2id` + `OsRng` salt and transparent legacy upgrade on successful login.

### Fixed
- **Real Transactional Action Queries (B2):** Upgraded `actionQueriesBackendGenerator.ts` across Python, Node, Laravel, and .NET to execute real parameterized SQL (`DELETE`/`UPDATE`/`INSERT`) inside transactions with real `SELECT COUNT(*)` previews, real row backup tables (`CREATE TABLE ... AS SELECT`), and honest `HTTP 501` for unsupported constructs.
- **Honest UI Health Checks & Quality Gate (B5, B6):** Removed simulated `PASSED` test runners and artificial navigation counters; replaced with real `/api/health` checks and strict structural frontend verification in the Rust Quality Gate.
- **Multi-Dialect SQL Migrations (B8):** Fixed `START TRANSACTION;` and `DROP FOREIGN KEY` for MySQL/MariaDB, table-level composite `PRIMARY KEY (...)` constraints, and `ALTER TABLE ... ADD` (without `COLUMN`) for SQL Server.
- **CLI Test & Bundle Paths (B7):** Moved `dbstudio-cli` to `src-tauri/src/cli/` to prevent duplicate WiX/Linux bundle symbols and fixed fixture paths in `src-tauri/src/cli/tests.rs`.
- **Window State Persistence:** Persisted main window size, position, last monitor, and maximized state in `app_config_dir/window-state.json` with safe primary-monitor fallback.

## [2.6.0-beta.1] - 2026-12-30

### Added
- Public Beta release (`v2.6.0-beta.1`) with Windows (`.exe`, `.msi` DE/EN) and Linux (`.deb`, `.rpm`, `.AppImage`, `.tar.gz`) installers.
- Versioned `.dbsp` v2.0 project format with SHA-256 integrity verification and automatic migration backups.
- Multi-sheet Excel import with smart `1:N` foreign-key detection and interactive relationship builder.
- Scaled 64-bit integer fixed-point monetary precision for SQLite `CURRENCY`/`MONEY`/`SMALLMONEY`.
- Bilingual documentation (`README.md`/`README.de.md`, `CONTRIBUTING.md`/`CONTRIBUTING.de.md`, `DEVELOPER_GUIDE`, `TESTING_GUIDE`, `INSTALLATION`, `PROJECT`, `Vereinsdemo`).
