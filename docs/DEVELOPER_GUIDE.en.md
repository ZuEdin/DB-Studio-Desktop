# Developer Guide

**English** · [Deutsch](DEVELOPER_GUIDE.md)

Status: DB Studio Pro 2.6.0 (Public Beta) · Tauri 2 · Rust · React 18 · TypeScript

This document explains the technical architecture of **DB Studio Pro Desktop**, the separation between the React frontend and the Rust backend, and the main entry points for extending the application.

---

## 1. Architecture Overview

DB Studio Pro is a **local-first desktop application** built on **Tauri 2**:

```text
┌────────────────────────────────────────────────────────────────────┐
│ React 18 + TypeScript + Zustand + Tailwind (frontend/)             │
│  ├─ Visual Designers (Tables, ERD, Queries, Forms, Reports)        │
│  ├─ Code Generators (Python, Laravel, .NET, Node, React/Vue/Ng)    │
│  ├─ Browser Fallbacks (sql.js WASM, mdb-reader, SheetJS Worker)    │
│  └─ IPC Clients (frontend/services/native*.ts, localOpsService.ts) │
└───────────────────────────────┬────────────────────────────────────┘
                                │ Tauri IPC (invoke)
┌───────────────────────────────▼────────────────────────────────────┐
│ Rust Core (src-tauri/src/)                                         │
│  ├─ projects/   Atomic .dbsp persistence, index lookup, diff/merge │
│  ├─ db/         Native SQLite, PostgreSQL, MySQL, MSSQL, Access    │
│  ├─ ops/        SHA-256 backups, ZIP/folder export, PDF/DOCX       │
│  ├─ runtimes/   Local dev runner, shared runtimes, system health   │
│  └─ plugins.rs  .dbplugin.json management & Ed25519 verification   │
└────────────────────────────────────────────────────────────────────┘
```

See also the architecture diagrams [docs/Architecture.en.svg](Architecture.en.svg) and [docs/Architektur.svg](Architektur.svg).

---

## 2. Directory Layout

| Path | Responsibility |
| --- | --- |
| `frontend/components/` | Shell, ribbon navigation, workspace modes (`WorkspaceProfileSwitcher`), Command Palette |
| `frontend/features/tables/` | Table designer, SQL type catalog (`config/sqlTypes.ts`), data grid |
| `frontend/features/relationships/` | Visual ERD designer & foreign-key type compatibility checks |
| `frontend/features/queries/` | Visual QBE query designer, `formulaEngine.ts`, Action & Make-Table queries |
| `frontend/features/forms/` & `reports/` | Drag-and-drop form & report designers, PDF/XLSX export |
| `frontend/features/access-migration/` | Access parser (browser + OLEDB), validation, converter, audit report |
| `frontend/features/tools/` | Excel import wizard (incl. multi-sheet relationship builder `multiSheetRelations.ts` & Worker) |
| `frontend/locales/` | 18 languages (`coreResources.ts` + lazy chunks in `generated/` via `lazyGeneratedLocales.ts`) |
| `frontend/utils/cleanCodeNaming.ts` | Clean Code normalization (`snake_case`, umlaut transliteration, reserved keywords) |
| `frontend/utils/generators/` | Full-stack generators (Python, Laravel, .NET, Node, React, Angular, Vue, Blazor) |
| `frontend/stores/` | Zustand stores (`useProjectStore`, `useUIStore`, `useWorkspaceTabsStore`, `useConfigStore`) |
| `frontend/tests/` | Vitest unit, parity & integration tests |
| `src-tauri/src/lib.rs` | Central registration of all Tauri commands (`invoke_handler!`) |
| `src-tauri/src/codegen/` | **Rust codegen core:** `.dbsp` v2.0 (`dbsp_schema/`), schema evolution (`schema_evolution/`), incremental writer (`writer/`), templates (`templates/`), 15-point Quality Gate (`quality_gate/`), AI context (`ai_context/`) |
| `src-tauri/src/bin/dbstudio_cli/` | Standalone headless CLI (`validate`, `upgrade-format`, `diff`, `migrate`, `generate`, `ai-context`, `quality-check`, `benchmark-suite`, `diagnostics`) |
| `src-tauri/src/db/` | `sqlite/`, `online_drivers/`, `access_oledb/`, `excel_native/`, `mock_data/`, `streaming/`, `connections/` |
| `src-tauri/src/projects/` | `commands/` (`write_atomic`), `paths.rs`, `diff_merge.rs` |
| `src-tauri/src/ops/` | `backups.rs` (rotating SHA-256 snapshots), `zip_native.rs`, `packaging/`, `process_manager/`, `git_account/`, `ftp_deploy/` |
| `scripts/` | MCP server (`dbstudio-mcp-server.mjs`), contract runner (`run-contract-tests.mjs`), SBOM generator (`generate-sbom.mjs`), token benchmark (`measure-ai-context-tokens.mjs`) |
| `docs/adr/` | Architecture Decision Records (ADRs) for long-term maintainability |
| `e2e/` | Playwright end-to-end tests (`smoke.spec.ts`, `fileOptions.spec.ts`, `ribbonTargets.spec.ts`, …) |

---

## 3. Core Architecture Principles

### A) Atomic Persistence & Backups
- Project files (`.dbsp`) are written atomically in `src-tauri/src/projects/commands/` via `write_atomic` (`.tmp.<pid>` + `sync_all()` + `rename`). On OS write failure, the original file remains intact.
- Before critical mutations (e.g. Access import into an existing project), `src-tauri/src/ops/backups.rs` creates verified SHA-256 snapshots that can be restored as a separate copy.

### B) Deterministic Generators & Overwrite Protection
- All generators in `frontend/utils/generators/` return an array of `VirtualFile` (`{ name, path, content, language }`).
- Generators must be **deterministic** (no random UUIDs or `Date.now()` timestamps in output files) so repeated exports diff cleanly.
- Writing to disk via `write_generated_project_tree` (`src-tauri/src/ops/zip_native.rs`) blocks overwriting existing files by default (`allow_overwrite = false`); confirmed overwrites automatically create a `.dbstudio-backup-<timestamp>/` backup.

### C) Browser vs. Desktop Runtime
- `isTauriRuntime()` (`frontend/services/tauriIpc.ts`) detects whether the frontend is running in a browser (Vite) or inside the native Tauri desktop app.
- Native capabilities (e.g. Windows OLEDB, local folder export, system health) are encapsulated in `frontend/services/nativeDbService.ts`, `nativeDesktopService.ts`, and `localOpsService.ts`.

### D) Exact SQLite Monetary Amounts & `i64` Overflow Boundary
- In the Rust codegen (`src-tauri/src/codegen/money.rs`), `CURRENCY`, `MONEY`, and `SMALLMONEY` columns are stored in SQLite as scaled 64-bit integers (`INTEGER`, default scale 4, e.g. `12.34` → `123400`) and serialized as exact decimal strings in JSON APIs.
- **`i64` sum overflow note:** At scale 4, individual values cover roughly `±922,337,203,685,477.5807`. For extreme macro-financial aggregations (`SUM(...)` over massive totals that could exceed signed 64-bit integer range), SQLite raises an integer overflow error instead of silently rounding; for such workloads, use PostgreSQL/MySQL/MSSQL (`NUMERIC`/`DECIMAL`) or arbitrary-precision aggregation in application code.

---

## 4. Developer Checklist (Before Every Commit / PR)

1. **Clean Code & Naming Parity:** Any table/field transformation must stay identical between `frontend/utils/cleanCodeNaming.ts` and `src-tauri/src/codegen/templates/naming.rs` (`to_clean_snake`), including reserved SQL/language keywords.
2. **Localization & Accessibility:** No hardcoded strings in button `title="..."` or `aria-label="..."` attributes — always use `t(...)` and run `tests/i18nConsistency.test.ts`.
3. **Lossless Regeneration:** New generated templates must strictly separate `FileOwnership::Generated` (`Generated/`) from `FileOwnership::CustomScaffold` (`Custom/`) and use fail-closed authentication with no hardcoded secrets.
4. **Run Tests & Quality Gate:**
   - `npm run lint`
   - `npm --prefix frontend test -- --run`
   - `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib`
   - `npm run test:e2e` (see [docs/TESTING_GUIDE.en.md](TESTING_GUIDE.en.md) for Clean Code notes)
5. **SBOM & Docs:** Re-check SBOM when adding dependencies (`node scripts/generate-sbom.mjs`) and document major architectural decisions as ADRs under [docs/adr/](adr/0001-deterministic-rust-codegen.md).

---

## 5. Tests, CLI, MCP & Release Builds

| Purpose | Command |
| --- | --- |
| TypeScript type check | `npm run lint` |
| Frontend tests (Vitest) | `npm --prefix frontend test -- --run` |
| Rust unit tests (`--locked`) | `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` |
| E2E tests (Playwright) | `npm run test:e2e` |
| Build headless CLI | `cargo build --manifest-path src-tauri/Cargo.toml --locked --bin dbstudio-cli` |
| Generate CycloneDX 1.5 SBOM | `node scripts/generate-sbom.mjs` |
| Windows installer (`.msi` & `.exe`) | `npm run tauri -- build` |

CI workflows live in [.github/workflows/desktop.yml](../.github/workflows/desktop.yml) (including parallel `rust-unit-tests`) and [.github/workflows/cross-platform.yml](../.github/workflows/cross-platform.yml).

### Related Documentation
- [docs/TESTING_GUIDE.en.md](TESTING_GUIDE.en.md) – QA & tester guide including Clean Code behavior
- [docs/DBSP-Format-Spezifikation.md](DBSP-Format-Spezifikation.md) *(DE)* – Versioned `.dbsp` v2.0 format
- [docs/Contract-Test-Standard.md](Contract-Test-Standard.md) *(DE)* – Generator parity across all 4 backends
- [docs/MCP-Integration.md](MCP-Integration.md) *(DE)* – MCP server & AI context generator
- [docs/Education-Mode.md](Education-Mode.md) *(DE)* – Classroom mode & silent MSI deployment
- [docs/Export-Spezifikation.md](Export-Spezifikation.md) *(DE)* & [docs/Access-Pruefung.md](Access-Pruefung.md) *(DE)*
