# Entwicklerdokumentation (Developer Guide)

Stand: DB Studio Pro 2.5.0 · Tauri 2 · Rust · React 18 · TypeScript

Dieses Dokument erklärt den technischen Aufbau von **DB Studio Pro Desktop**, die Trennung zwischen React-Frontend und Rust-Backend sowie die wichtigsten Einstiegspunkte für eigene Erweiterungen.

---

## 1. Architektur-Überblick

DB Studio Pro ist eine **Local-First-Desktop-Anwendung** auf Basis von **Tauri 2**:

```text
┌────────────────────────────────────────────────────────────────────┐
│ React 18 + TypeScript + Zustand + Tailwind (frontend/)             │
│  ├─ Visuelle Designer (Tabellen, ERD, Abfragen, Formulare, Reports)│
│  ├─ Code-Generatoren (Python, Laravel, .NET, Node, React/Vue/Ng)   │
│  ├─ Browser-Fallbacks (sql.js WASM, mdb-reader, SheetJS Worker)    │
│  └─ IPC-Clients (frontend/services/native*.ts, localOpsService.ts) │
└───────────────────────────────┬────────────────────────────────────┘
                                │ Tauri IPC (invoke)
┌───────────────────────────────▼────────────────────────────────────┐
│ Rust Core (src-tauri/src/)                                         │
│  ├─ projects/   Atomares .dbsp-Speichern, Index-Lookup, Diff/Merge │
│  ├─ db/         Native SQLite, PostgreSQL, MySQL, MSSQL, Access    │
│  ├─ ops/        Backups mit SHA-256, ZIP/Ordner-Export, PDF/DOCX   │
│  ├─ runtimes/   Lokaler Dev-Runner, Shared Runtimes, System-Health │
│  └─ plugins.rs  .dbplugin.json-Verwaltung & Ed25519-Verifikation   │
└────────────────────────────────────────────────────────────────────┘
```

Siehe auch die Architekturdiagramme [docs/Architektur.svg](Architektur.svg) und [docs/Architecture.en.svg](Architecture.en.svg).

---

## 2. Verzeichnisstruktur

| Pfad | Zuständigkeit |
| --- | --- |
| `frontend/components/` | Shell, Ribbon-Navigation, Command Palette, Detached Windows |
| `frontend/features/tables/` | Tabellendesigner, Typkatalog (`config/sqlTypes.ts`), Datenansicht |
| `frontend/features/relationships/` | Visueller ERD-Designer & Typ-Kompatibilitätsprüfung |
| `frontend/features/queries/` | Visueller Abfrage-Designer, SQL-Ausführung |
| `frontend/features/forms/` & `reports/` | Drag-and-Drop-Formular- & Berichtsdesigner, PDF/XLSX-Ausgabe |
| `frontend/features/access-migration/` | Access-Parser (Browser + OLEDB), Validierung, Konverter, Prüfbericht |
| `frontend/features/tools/` | Excel-Import-Wizard inkl. Web Worker (`excel-import/sheet.worker.ts`) |
| `frontend/utils/generators/` | Eigenständige Backend-, Frontend-, SQL- und Deployment-Generatoren |
| `frontend/stores/` | Zustand-Stores (`useProjectStore`, `useUIStore`, `usePluginStore`, `useConfigStore`) |
| `frontend/tests/` | Vitest Unit- & Integrations-Tests |
| `src-tauri/src/lib.rs` | Zentrale Registrierung aller Tauri-Commands (`invoke_handler!`) |
| `src-tauri/src/db/` | `sqlite.rs`, `online_drivers.rs`, `access_oledb.rs`, `excel_native.rs`, `streaming.rs` |
| `src-tauri/src/projects/` | `commands.rs` (`write_atomic`), `paths.rs`, `diff_merge.rs` |
| `src-tauri/src/ops/` | `backups.rs` (rotierende SHA-256-Snapshots), `zip_native.rs` (Überschreibungsschutz) |
| `e2e/` | Playwright End-to-End-Tests (`club.spec.ts`, `access.spec.ts`, `smoke.spec.ts`) |

---

## 3. Wichtige Architektur-Prinzipien

### A) Atomares Speichern & Backups
- Projektdateien (`.dbsp`) werden in `src-tauri/src/projects/commands.rs` über `write_atomic` (`.tmp.<pid>` + `sync_all()` + `rename`) geschrieben. Bei einem OS-Schreibfehler bleibt das Original unverändert.
- Vor kritischen Änderungen (z. B. Access-Import in bestehendes Projekt) erstellt `src-tauri/src/ops/backups.rs` verifizierte SHA-256-Snapshots, die als separate Kopie wiederhergestellt werden können.

### B) Deterministische Generatoren & Überschreibungsschutz
- Alle Generatoren in `frontend/utils/generators/` liefern ein Array aus `VirtualFile` (`{ name, path, content, language }`).
- Generatoren müssen **deterministisch** sein (keine zufälligen UUIDs oder `Date.now()`-Timestamps in Ausgabedateien), damit wiederholte Exporte sauber per Diff verglichen werden können.
- Beim Schreiben auf Platte über `write_generated_project_tree` (`src-tauri/src/ops/zip_native.rs`) wird das Überschreiben bestehender Dateien standardmäßig blockiert (`allow_overwrite = false`); bei bestätigtem Überschreiben entsteht automatisch ein Backup unter `.dbstudio-backup-<timestamp>/`.

### C) Browser- vs. Desktop-Laufzeit
- Über `isTauriRuntime()` (`frontend/services/tauriIpc.ts`) erkennt das Frontend, ob es im Browser (Vite) oder in der nativen Tauri-App läuft.
- Native Funktionen (z. B. Windows-OLEDB, lokaler Ordner-Export, System-Health) kapseln ihre IPC-Aufrufe in `frontend/services/nativeDbService.ts`, `nativeDesktopService.ts` und `localOpsService.ts`.

---

## 4. Tests, CI & Release-Builds

| Zweck | Befehl |
| --- | --- |
| TypeScript prüfen | `npm run lint` |
| Frontend-Tests | `npm test` |
| Einzelner Vitest-Lauf | `npm --prefix frontend run test -- tests/club.test.ts` |
| Rust-Unit-Tests | `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` |
| E2E-Tests (Playwright) | `npm run test:e2e` |
| Windows-Installer (`.msi` & `.exe`) | `npm run tauri -- build` |

Die CI-Pipeline liegt unter [.github/workflows/desktop.yml](../.github/workflows/desktop.yml) und prüft zusätzlich den exportierten Python/FastAPI-Code isoliert auf Ubuntu (`standalone`-Job). Siehe auch [docs/Export-Spezifikation.md](Export-Spezifikation.md) und [docs/Access-Pruefung.md](Access-Pruefung.md).
