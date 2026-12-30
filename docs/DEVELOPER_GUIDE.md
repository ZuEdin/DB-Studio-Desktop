# Entwicklerdokumentation (Developer Guide)

[English](DEVELOPER_GUIDE.en.md) · **Deutsch**

Stand: DB Studio Pro 2.6.0 (Public Beta) · Tauri 2 · Rust · React 18 · TypeScript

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
| `frontend/components/` | Shell, Ribbon-Navigation, Arbeitsmodi (`WorkspaceProfileSwitcher`), Command Palette |
| `frontend/features/tables/` | Tabellendesigner, Typkatalog (`config/sqlTypes.ts`), Datenansicht |
| `frontend/features/relationships/` | Visueller ERD-Designer & Typ-Kompatibilitätsprüfung |
| `frontend/features/queries/` | Visueller Abfrage-Designer, `formulaEngine.ts`, Aktions- & Tabellenerstellungsabfragen |
| `frontend/features/forms/` & `reports/` | Drag-and-Drop-Formular- & Berichtsdesigner, PDF/XLSX-Ausgabe |
| `frontend/features/access-migration/` | Access-Parser (Browser + OLEDB), Validierung, Konverter, Prüfbericht |
| `frontend/features/tools/` | Excel-Import-Wizard (inkl. Multi-Sheet-Beziehungs-Builder `multiSheetRelations.ts` & Worker) |
| `frontend/locales/` | 18 Sprachen (`coreResources.ts` + Lazy-Chunks in `generated/` via `lazyGeneratedLocales.ts`) |
| `frontend/utils/cleanCodeNaming.ts` | Clean-Code-Normalisierung (`snake_case`, Umlaute, reservierte Keywords) |
| `frontend/utils/generators/` | Full-Stack-Generatoren (Python, Laravel, .NET, Node, React, Angular, Vue, Blazor) |
| `frontend/stores/` | Zustand-Stores (`useProjectStore`, `useUIStore`, `useWorkspaceTabsStore`, `useConfigStore`) |
| `frontend/tests/` | Vitest Unit-, Paritäts- & Integrations-Tests |
| `src-tauri/src/lib.rs` | Zentrale Registrierung aller Tauri-Commands (`invoke_handler!`) |
| `src-tauri/src/codegen/` | **Rust-Codegen-Kern:** `.dbsp` v2.0 (`dbsp_schema/`), Schema-Evolution (`schema_evolution/`), inkrementeller Writer (`writer/`), Templates (`templates/`), 15-Punkte-Quality-Gate (`quality_gate/`), KI-Kontext (`ai_context/`) |
| `src-tauri/src/bin/dbstudio_cli/` | Eigenständige Headless-CLI (`validate`, `upgrade-format`, `diff`, `migrate`, `generate`, `ai-context`, `quality-check`, `benchmark-suite`, `diagnostics`) |
| `src-tauri/src/db/` | `sqlite/`, `online_drivers/`, `access_oledb/`, `excel_native/`, `mock_data/`, `streaming/`, `connections/` |
| `src-tauri/src/projects/` | `commands/` (`write_atomic`), `paths.rs`, `diff_merge.rs` |
| `src-tauri/src/ops/` | `backups.rs` (rotierende SHA-256-Snapshots), `zip_native.rs`, `packaging/`, `process_manager/`, `git_account/`, `ftp_deploy/` |
| `scripts/` | MCP-Server (`dbstudio-mcp-server.mjs`), Contract-Runner (`run-contract-tests.mjs`), SBOM-Generator (`generate-sbom.mjs`), Token-Benchmark (`measure-ai-context-tokens.mjs`) |
| `docs/adr/` | Architecture Decision Records (ADRs) für langfristige Wartbarkeit |
| `e2e/` | Playwright End-to-End-Tests (`smoke.spec.ts`, `fileOptions.spec.ts`, `ribbonTargets.spec.ts`, …) |

---

## 3. Wichtige Architektur-Prinzipien

### A) Atomares Speichern & Backups
- Projektdateien (`.dbsp`) werden in `src-tauri/src/projects/commands/` über `write_atomic` (`.tmp.<pid>` + `sync_all()` + `rename`) geschrieben. Bei einem OS-Schreibfehler bleibt das Original unverändert.
- Vor kritischen Änderungen (z. B. Access-Import in bestehendes Projekt) erstellt `src-tauri/src/ops/backups.rs` verifizierte SHA-256-Snapshots, die als separate Kopie wiederhergestellt werden können.

### B) Deterministische Generatoren & Überschreibungsschutz
- Alle Generatoren in `frontend/utils/generators/` liefern ein Array aus `VirtualFile` (`{ name, path, content, language }`).
- Generatoren müssen **deterministisch** sein (keine zufälligen UUIDs oder `Date.now()`-Timestamps in Ausgabedateien), damit wiederholte Exporte sauber per Diff verglichen werden können.
- Beim Schreiben auf Platte über `write_generated_project_tree` (`src-tauri/src/ops/zip_native.rs`) wird das Überschreiben bestehender Dateien standardmäßig blockiert (`allow_overwrite = false`); bei bestätigtem Überschreiben entsteht automatisch ein Backup unter `.dbstudio-backup-<timestamp>/`.

### C) Browser- vs. Desktop-Laufzeit
- Über `isTauriRuntime()` (`frontend/services/tauriIpc.ts`) erkennt das Frontend, ob es im Browser (Vite) oder in der nativen Tauri-App läuft.
- Native Funktionen (z. B. Windows-OLEDB, lokaler Ordner-Export, System-Health) kapseln ihre IPC-Aufrufe in `frontend/services/nativeDbService.ts`, `nativeDesktopService.ts` und `localOpsService.ts`.

### D) Exakte SQLite-Geldbeträge & `i64`-Grenzwert
- Im Rust-Codegen (`src-tauri/src/codegen/money.rs`) werden `CURRENCY`, `MONEY` und `SMALLMONEY` in SQLite als skalierte 64-Bit-Ganzzahlen (`INTEGER`, Standard-Skala 4, z. B. `12.34` → `123400`) gespeichert und in der JSON-API exakt als Dezimalstrings ausgegeben.
- **Hinweis zum `i64`-Summen-Überlauf:** Einzelwerte decken bei Skala 4 den Bereich bis ca. ±922 Billionen (`±922.337.203.685.477,5807`) ab. Bei extrem großen Massensummationen (`SUM(...)` über sehr hohe Beträge), deren Gesamtsumme den 64-Bit-Ganzzahlbereich überschreiten könnte, liefert SQLite einen Integer-Overflow-Fehler statt stiller Rundung; für solche Makro-Finanzszenarien empfiehlt sich PostgreSQL/MySQL/MSSQL (`NUMERIC`/`DECIMAL`) oder eine Anwendungssummation mit beliebiger Genauigkeit.

---

## 4. Entwickler-Checkliste (vor jedem Commit / PR)

1. **Clean Code & Namensparität:** Neue Tabellen-/Feld-Transformationen müssen zwischen `frontend/utils/cleanCodeNaming.ts` und `src-tauri/src/codegen/templates/naming.rs` (`to_clean_snake`) identisch bleiben (inkl. reservierter SQL-/Programmiersprachen-Schlüsselwörter).
2. **Mehrsprachigkeit & Barrierefreiheit:** Keine hartcodierten Texte in `title="..."` oder `aria-label="..."` von Buttons — immer `t(...)` nutzen und `tests/i18nConsistency.test.ts` ausführen.
3. **Verlustfreie Regenerierung:** Neue generierte Templates müssen strikt zwischen `FileOwnership::Generated` (`Generated/`) und `FileOwnership::CustomScaffold` (`Custom/`) trennen und fail-closed Auth ohne hartcodierte Secrets nutzen.
4. **Tests & Quality Gate ausführen:**
   - `npm run lint`
   - `npm --prefix frontend test -- --run`
   - `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib`
   - `npm run test:e2e` (Details & Clean-Code-Hinweise in [docs/TESTING_GUIDE.md](TESTING_GUIDE.md))
5. **SBOM & Dokumentation:** Bei neuen Abhängigkeiten SBOM prüfen (`node scripts/generate-sbom.mjs`), größere Architekturentscheidungen als ADR unter [docs/adr/](adr/0001-deterministic-rust-codegen.md) festhalten.

---

## 5. Tests, CLI, MCP & Release-Builds

| Zweck | Befehl |
| --- | --- |
| TypeScript prüfen | `npm run lint` |
| Frontend-Tests (Vitest) | `npm --prefix frontend test -- --run` |
| Rust-Unit-Tests (`--locked`) | `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` |
| E2E-Tests (Playwright) | `npm run test:e2e` |
| Headless CLI bauen | `cargo build --manifest-path src-tauri/Cargo.toml --locked --bin dbstudio-cli` |
| CycloneDX 1.5 SBOM erzeugen | `node scripts/generate-sbom.mjs` |
| Windows-Installer (`.msi` & `.exe`) | `npm run tauri -- build` |

Die CI-Pipeline liegt unter [.github/workflows/desktop.yml](../.github/workflows/desktop.yml) (inkl. parallelem `rust-unit-tests`-Job) und [.github/workflows/cross-platform.yml](../.github/workflows/cross-platform.yml).

### Weiterführende Dokumente
- [docs/TESTING_GUIDE.md](TESTING_GUIDE.md) – Leitfaden für Tester & Clean-Code-Verhalten
- [docs/DBSP-Format-Spezifikation.md](DBSP-Format-Spezifikation.md) – Versioniertes `.dbsp`-Format `2.0`
- [docs/Contract-Test-Standard.md](Contract-Test-Standard.md) – Generator-Parität über alle 4 Backends
- [docs/MCP-Integration.md](MCP-Integration.md) – MCP-Server & KI-Kontextgenerator
- [docs/Education-Mode.md](Education-Mode.md) – Schulmodus & Silent-MSI-Deployment
- [docs/Export-Spezifikation.md](Export-Spezifikation.md) & [docs/Access-Pruefung.md](Access-Pruefung.md)
