# DB Studio Pro Desktop

[English](README.md) · **Deutsch**

> **Model once. Generate anywhere. Evolve forever.**  
> Deterministisch · Erweiterbar · KI-ready · 100 % lokal · Open Source (Apache 2.0)

DB Studio Pro **2.6.0 (Public Beta)** ist ein **kostenloses, lokal laufendes Open-Source Visual Full-Stack Development Studio** (Tauri 2 · Rust · React 18 · TypeScript). Entwirf Datenbanken, Beziehungen, Abfragen, Formulare und Berichte visuell — oder importiere **Multi-Sheet-Excel-Mappen (`.xlsx`)** und **MS-Access-Datenbanken (`.accdb` / `.mdb`)** — und generiere deterministische, inkrementell weiterentwickelbare Full-Stack-Anwendungen für **.NET 10, Laravel 12, Python/FastAPI, Node/Express** sowie **React, Angular, Vue und Blazor**.

[Demo-Video (YouTube)](https://youtu.be/MZgjgKaRVA0) · [Installation](docs/INSTALLATION.md) · [Entwicklerdoku](docs/DEVELOPER_GUIDE.md) · [Tester-Guide](docs/TESTING_GUIDE.md) · [`.dbsp`-Spezifikation](docs/DBSP-Format-Spezifikation.md) · [Contract-Test-Standard](docs/Contract-Test-Standard.md) · [MCP & KI-Kontext](docs/MCP-Integration.md) · [Education Mode](docs/Education-Mode.md) · [Generator-Plugin-SDK](docs/GENERATOR_PLUGIN_SDK.md) · [Mitwirken](CONTRIBUTING.de.md) · [Apache 2.0](LICENSE.txt)

[![DB Studio Pro Demo-Video auf YouTube ansehen](https://img.youtube.com/vi/MZgjgKaRVA0/hqdefault.jpg)](https://youtu.be/MZgjgKaRVA0)

---

## Highlights in Version 2.6.0 (Public Beta · Generation 3)

| Bereich | Funktionsumfang |
| --- | --- |
| **Visuelles Studio & 4 Arbeitsmodi** | Tabellen, ERD-Beziehungen, QBE-Abfragen (inkl. berechneter Felder, CTE, Window Functions, Aktions- & Tabellenerstellungsabfragen), Formulare & Berichte. Profil-Umschalter: **Beginner**, **Education Mode (Schule)**, **Developer** & **Architect**. |
| **Multi-Sheet-Excel & Access-Migration** | Gemeinsamer Import mehrerer Excel-Arbeitsblätter mit intelligenter `1:N`-FK-Erkennung (ohne falsche `id ↔ id`-Verknüpfungen) + interaktivem Beziehungs-Builder im GUI; wiederverwendbare Excel-Pipelines (`EX2–EX4` inkl. AutoFilter, `COUNTA`/`SUM`-Formeln & optionalem VBA/Office-Script). Access `.mdb`/`.accdb` (Browser + Windows-OLEDB) bis >10.000 Zeilen geprüft ([Prüfprotokoll](docs/Access-Pruefung.md)). |
| **Clean Code & Fail-Closed Sicherheit** | Automatische `snake_case`-Normalisierung inkl. Umlaut-Transliteration & Schutz reservierter SQL-/Sprach-Keywords (`col_select`, `tbl_order`), identisch in GUI und Rust-CLI. Generierte Backends nutzen Fail-Closed Auth (`JWT_SECRET` / `HTTP 503` statt unsicherer Demo-Bypässe). Mehrbenutzer-Datenschutz & 1-Klick-Privat-Reset in den Optionen. |
| **Verlustfreie Regenerierung (`Generated/` vs. `Custom/`)** | Atomarer SHA-256-Writer mit `FileOwnership` (`Generated` vs. `CustomScaffold`), nicht-destruktiver Diff-Vorschau (`--dry-run`) und `.dbstudio/{manifest,generation-history,schema-snapshot}.json`. Eigener Code in `Custom/` wird niemals überschrieben. |
| **Versioniertes `.dbsp` v2.0 & Schema-Evolution** | Offenes JSON-Format mit `formatVersion`, SHA-256-Prüfsumme, Migrationskette inkl. Pflicht-Backup sowie ID-basiertem semantischem Diff (`ALTER TABLE RENAME` mit Datenerhalt, Destructive-Guard, Rollback-SQL für SQLite/PostgreSQL/MySQL/MSSQL & Schema-Drift-Detection). |
| **KI-Kontextgenerator & MCP-Server** | Option `--ai-context` erzeugt automatisch `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACT.json`, `openapi.json` (3.1.0), `GENERATED_FILES.json` & `.dbstudio/*.json`. Zero-Dependency MCP-Server (`scripts/dbstudio-mcp-server.mjs`) für Antigravity, Codex & Claude. |
| **CLI Quality Gate** | Das Gate umfasst 14 Strukturmerkmale und ein Kriterium für den Nachweis von Frontend-Build und -Start. Fehlende Frontend-Startdateien oder Paketdeklarationen führen zu `FAIL`. Build und Start werden separat als `not_run` ausgewiesen. |
| **Native Rust-Performance & 18 Sprachen** | **1.000.000 Zeilen** in Rust (`dbstudio-cli --release`): Seed `627 ms` (`1,59 Mio. rows/s`), SQL `GROUP BY` `100 ms`, CSV-Stream `255 ms`. 18 Sprachen mit pro-Sprache-Lazy-Loading (−68,9 % Start-Locale-Bundle). |

---

## Generator-Ebenen & Verbindlichkeit ([ADR 0001](docs/adr/0001-deterministic-rust-codegen.md))

DB Studio Pro trennt bewusst zwei klar abgegrenzte Generator-Ebenen — ihre Zusagen werden nicht vermischt:

| Ebene | Verbindlich für | Frontend-Status | Live-Verifikation |
| --- | --- | --- | --- |
| **Desktop-GUI-Export** (`frontend/utils/generators/`) | Vollständige Full-Stack-Exporte (Backend + startbares Frontend, Formulare/Berichte, Fail-Closed HS256-JWT-Auth, Make-Table, transaktionale Aktionsabfragen) | Startbare Frontend-Projekte | Live-HTTP-Contract-Suite `C1–C7` (`scripts/run-contract-matrix.mjs`) |
| **Headless Rust-CLI** (`dbstudio-cli`, `src-tauri/src/codegen/`) | `.dbsp`-v2.0-Validierung, Schema-Evolution (`diff`/`migrate`), SHA-256-Ownership (`Generated/` vs. `Custom/`), `--ai-context`, `quality-check`, SQLite-Vertrags-Backends (`api.rs`) | **Nur experimentelle Fragmente** (ohne Startdateien/Pakete; `quality-check` liefert Exitcode `1`) | 25 Live-HTTP-Checks pro Stack (`scripts/test-native-exports.mjs`) |

---

## Headless CLI (`dbstudio-cli`) & MCP

**Experimentelle CLI-Frontends.** Alle fünf Rust-Zielstacks erzeugen Frontend-Fragmente. Für React, Angular und Vue fehlen derzeit Startdateien und Paketdeklarationen. `quality-check` prüft den frisch erzeugten Dateibaum und meldet dafür einen Fehlercode. `--out` legt das Berichtsziel fest. Die optionalen Analyzer prüfen einzelne Dateien und das jeweilige Backend. Sie starten keine Frontend-App.

```bash
# Projekt gegen .dbsp v2.0 + SHA-256 validieren / upgraden
dbstudio-cli validate projekt.dbsp
dbstudio-cli upgrade-format projekt.dbsp

# Semantischen Diff & SQL-Migrationsplan (Dry-Run) erzeugen
dbstudio-cli diff projekt-v1.dbsp projekt-v2.dbsp
dbstudio-cli migrate projekt-v1.dbsp projekt-v2.dbsp --dry-run --dialect postgres

# Verlustfreie inkrementelle Generierung inkl. KI-Kontext & Quality Report
dbstudio-cli generate projekt.dbsp --stack dotnet-react --out ./app --incremental --ai-context --quality-report

# Strukturprüfung, Benchmark-Suite & Diagnosepaket
dbstudio-cli quality-check projekt.dbsp --stack dotnet-react
dbstudio-cli benchmark-suite 1000000
dbstudio-cli diagnostics
```

---

## Dokumentation im Überblick

| Dokument | Zielgruppe / Inhalt |
| --- | --- |
| [docs/INSTALLATION.md](docs/INSTALLATION.md) | Installation, Voraussetzungen, Build (Windows/Linux/macOS) |
| [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) | Architektur, Verzeichnisstruktur, Rust-Codegen & PR-Checkliste |
| [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md) | **Wichtig für Tester:** Clean-Code-Verhalten (`snake_case`), alle Test-Suiten & Stolpersteine |
| [docs/DBSP-Format-Spezifikation.md](docs/DBSP-Format-Spezifikation.md) | Offene `.dbsp` v2.0 Spezifikation & [JSON-Schema](docs/schemas/dbsp-project.schema.json) |
| [docs/Contract-Test-Standard.md](docs/Contract-Test-Standard.md) | Einheitlicher REST-Vertrag (`C1–C7`) über alle 4 Backends |
| [docs/MCP-Integration.md](docs/MCP-Integration.md) | MCP-Server-Konfiguration & KI-Kontextpaket |
| [docs/Education-Mode.md](docs/Education-Mode.md) | Schulmodus, Silent-MSI (`msiexec /qn`) & [3 fertige `.dbsp`-Übungsprojekte](docs/education-projects/01_bibliothek.dbsp) |
| [docs/GENERATOR_PLUGIN_SDK.md](docs/GENERATOR_PLUGIN_SDK.md) | Versioniertes `GeneratorPluginV1`-SDK für Drittanbieter-Stacks |
| [docs/adr/](docs/adr/0001-deterministic-rust-codegen.md) | Architecture Decision Records (ADR 0001–0003) |
| [docs/Vereinsdemo.md](docs/Vereinsdemo.md) & [docs/Praxistest-Leitfaden.md](docs/Praxistest-Leitfaden.md) | Reproduzierbare Demo & Leitfaden für externe Praxistests |

---

## Architektur & Lizenz

![DB Studio mit React-Oberfläche, Rust-Kern und eigenständigem Code-Export](docs/Architektur.svg)

- **Lieferkette (SBOM):** `node scripts/generate-sbom.mjs` erzeugt eine CycloneDX-1.5-SBOM (`sbom.cdx.json`) über alle npm- und Cargo-Abhängigkeiten.
- **Lizenz:** Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Urheberhinweis](NOTICE.txt) · [Drittanbieter](THIRD-PARTY-NOTICES.txt) · [Hinweise zu generierten Anwendungen](docs/PROJECT.de.md#2-generierte-anwendungen)
