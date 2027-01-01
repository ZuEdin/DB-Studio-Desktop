# DB Studio Pro Desktop

[English](README.md) · **Deutsch**

> **Visuelles Datenbank-Prototyping & Full-Stack-Code-Scaffolding**  
> 100 % lokal · Open Source (Apache 2.0) · Public Beta (`2.6.0`)

> [!IMPORTANT]
> **Prototyping- und Lernsoftware (keine Produktivdaten-Freigabe):**  
> DB Studio Pro Desktop ist als **visuelle Prototyping-, Lern- und Code-Scaffolding-Software** für Datenmodelle, Migrationsexperimente und editierbaren Full-Stack-Ausgangscode konzipiert. Im aktuellen Stadium **Public Beta (`2.6.0`)** ist die Software **nicht für ungetestete produktive Geschäftsdaten oder kritische Produktivsysteme gedacht**. Halte stets unabhängige Backups bereit und prüfe, teste und härte generierten Code, Schemas und Migrationen vor jedem Produktiveinsatz eigenständig in deiner Zielumgebung.

DB Studio Pro **2.6.0 (Public Beta)** ist ein **kostenloses, lokal laufendes Open-Source-Studio für visuelles Datenbank-Prototyping und Code-Scaffolding** (Tauri 2 · Rust · React 18 · TypeScript). Entwirf Datenbanken, Beziehungen, Abfragen, Formulare und Berichte visuell — oder importiere **Multi-Sheet-Excel-Mappen (`.xlsx`)** und **MS-Access-Datenbanken (`.accdb` / `.mdb`)** — und generiere editierbare Prototypen und Ausgangsprojekte für **.NET 10, Laravel 12, Python/FastAPI, Node/Express** sowie **React, Angular, Vue und Blazor**.

[Demo-Video (YouTube)](https://youtu.be/MZgjgKaRVA0) · [Installation](docs/INSTALLATION.md) · [Entwicklerdoku](docs/DEVELOPER_GUIDE.md) · [Tester-Guide](docs/TESTING_GUIDE.md) · [`.dbsp`-Spezifikation](docs/DBSP-Format-Spezifikation.md) · [Contract-Test-Standard](docs/Contract-Test-Standard.md) · [MCP & KI-Kontext](docs/MCP-Integration.md) · [Education Mode](docs/Education-Mode.md) · [Generator-Plugin-SDK](docs/GENERATOR_PLUGIN_SDK.md) · [Sicherheit](SECURITY.md) · [Changelog](CHANGELOG.md) · [Mitwirken](CONTRIBUTING.de.md) · [Apache 2.0](LICENSE.txt)

[![DB Studio Pro Demo-Video auf YouTube ansehen](https://img.youtube.com/vi/MZgjgKaRVA0/hqdefault.jpg)](https://youtu.be/MZgjgKaRVA0)

---

## Einsatzzweck & ehrliche Einordnung

| Ideal geeignet für | Nicht gedacht für (aktuelle Public Beta) |
| --- | --- |
| Schnelles Datenbank- & UI-Prototyping von Grund auf oder aus Tabellenkalkulationen | Ungeprüfte Speicherung produktiver Geschäftsdaten |
| Ausbildung, Unterricht & SQL-/Full-Stack-Architektur (Education Mode) | Direkten produktiven Enterprise-Betrieb ohne eigene Abnahme |
| Migrationsexperimente mit Excel (`.xlsx`) & MS Access (`.accdb`/`.mdb`) | Unbeaufsichtigte Produktiv-Migrationen ohne manuelle DB-Prüfung |
| Erzeugen von editierbarem Ausgangscode, Schemas & KI-Kontextpaketen | Gleichsetzen aller Vorlagen-Tabs mit abgenommenen Produktions-Stacks |

---

## Highlights in Version 2.6.0 (Public Beta)

| Bereich | Funktionsumfang |
| --- | --- |
| **Visuelles Prototyping & 4 Arbeitsmodi** | Tabellen, ERD-Beziehungen, QBE-Abfragen (inkl. berechneter Felder, CTE, Window Functions, Aktions- & Tabellenerstellungsabfragen), Formulare & Berichte. Profil-Umschalter: **Beginner**, **Education Mode (Schule)**, **Developer** & **Architect**. |
| **Multi-Sheet-Excel & Access-Import** | Gemeinsamer Import mehrerer Excel-Arbeitsblätter mit `1:N`-FK-Erkennung und interaktivem Beziehungs-Builder; wiederverwendbare Excel-Pipelines (`EX2–EX4`). Access `.mdb`/`.accdb` (Browser + Windows-OLEDB) an Testdaten bis 10.001 Zeilen/Tabelle geprüft ([Prüfprotokoll](docs/Access-Pruefung.md)). |
| **Clean Code & Fail-Closed-Defaults** | Automatische `snake_case`-Normalisierung inkl. Umlaut-Transliteration & Schutz reservierter SQL-/Sprach-Keywords (`col_select`, `tbl_order`), synchron zwischen GUI und Rust-CLI. Kern-Backends nutzen Fail-Closed-Auth-Defaults (`JWT_SECRET` / `HTTP 503`). |
| **Inkrementelles Scaffolding (`Generated/` vs. `Custom/`)** | Atomarer SHA-256-Writer mit `FileOwnership` (`Generated` vs. `CustomScaffold`), Diff-Vorschau (`--dry-run`) und `.dbstudio/{manifest,generation-history,schema-snapshot}.json`, um manuelle Anpassungen in `Custom/` bei erneuter Generierung zu schützen. |
| **Versioniertes `.dbsp` v2.0 & Schema-Evolution** | Offenes JSON-Format mit `formatVersion`, SHA-256-Prüfsumme, Format-Upgrade mit Backup, ID-basiertem semantischem Diff (`ALTER TABLE RENAME`), Destructive-Guard sowie SQL-Migrations-/Rollback-Planung für SQLite, PostgreSQL, MySQL/MariaDB und MSSQL. |
| **KI-Kontextgenerator & MCP-Server** | Option `--ai-context` erzeugt `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACT.json`, `openapi.json` (3.1.0), `GENERATED_FILES.json` & `.dbstudio/*.json`. Zero-Dependency MCP-Server (`scripts/dbstudio-mcp-server.mjs`) für Antigravity, Codex & Claude. |
| **CLI Quality Gate** | Umfasst 14 Strukturmerkmale und ein Kriterium für den Nachweis von Frontend-Build und -Start. Fehlende Frontend-Startdateien oder Paketdeklarationen führen zu `FAIL`; Build und Start werden separat als `not_run` ausgewiesen. |
| **Nativer Rust-Kern & 18 UI-Sprachen** | Lokale Rust-SQLite-/CSV-/Excel-Verarbeitung (einzelner lokaler Windows-x64-Release-Lauf via `dbstudio-cli benchmark-suite 1000000`, 30.12.2026, synthetischer Datensatz: Seed `627 ms`, `GROUP BY` `100 ms`, CSV-Stream `255 ms` — kein geräteübergreifendes SLA) und 18 UI-Sprachen mit Lazy-Chunk-Loading. |

---

## Generator-Ebenen & Prüfumfang ([ADR 0001](docs/adr/0001-deterministic-rust-codegen.md))

DB Studio Pro trennt seine Generator-Ebenen klar, damit Prototyping-Vorlagen nicht mit live getesteten Vertrags-Backends verwechselt werden:

| Ebene | Zweck | Status | Automatisierte CI-Prüfung |
| --- | --- | --- | --- |
| **Klassischer Desktop-GUI-Export** (`frontend/utils/generators/`) | Full-Stack-Prototyp-Exporte (Backend + startbares Frontend, Formulare/Berichte, HS256-JWT-Auth, Make-Table, transaktionale Aktionsabfragen) | Haupt-Scaffolding-Ebene | Live-HTTP-Contract-Suite `C1–C7` in CI für **`python`**, **`node`**, **`dotnet`**, **`laravel`** (`scripts/run-contract-matrix.mjs`) |
| **Quick-CodeGen-Modal-Vorlagen** (`FullStackCodeGenModal`) | Multi-Framework-Starter-Vorlagen (Next.js, Filament, Fastify/Drizzle, Svelte, WordPress, Directus, Strapi usw.) | **Prototyping-Vorlagen / Experimental** — vor Einsatz prüfen | Nicht Teil der Live-HTTP-Contract-CI |
| **Headless Rust-CLI** (`dbstudio-cli`, `src-tauri/src/codegen/`) | `.dbsp`-v2.0-Validierung, Schema-Evolution (`diff`/`migrate`), SHA-256-Ownership, `--ai-context`, `quality-check`, SQLite-Vertrags-Backends (`api.rs`) | Backends vertraglich getestet; **CLI-Frontends sind nur experimentelle Fragmente** (`quality-check` liefert Exitcode `1`) | 25 Live-HTTP-Checks/Stack in CI für alle 5 Stacks (`python-react`, `node-angular`, `node-vue`, `dotnet-react`, `laravel-react`) via `scripts/test-native-exports.mjs` |

---

## Headless CLI (`dbstudio-cli`) & MCP

**Experimentelle CLI-Frontends.** Alle fünf Rust-Zielstacks erzeugen Frontend-Fragmente. Für React, Angular und Vue fehlen derzeit Startdateien und Paketdeklarationen. `quality-check` prüft den frisch erzeugten Dateibaum und meldet dafür einen Fehlercode. `--out` legt das Berichtsziel fest. Die optionalen Analyzer prüfen einzelne Dateien und das jeweilige Backend; sie starten keine Frontend-App.

```bash
# Projekt gegen .dbsp v2.0 + SHA-256 validieren / upgraden
dbstudio-cli validate projekt.dbsp
dbstudio-cli upgrade-format projekt.dbsp

# Semantischen Diff & SQL-Migrationsplan (Dry-Run) erzeugen
dbstudio-cli diff projekt-v1.dbsp projekt-v2.dbsp
dbstudio-cli migrate projekt-v1.dbsp projekt-v2.dbsp --dry-run --dialect postgres

# Inkrementelle Generierung inkl. KI-Kontext & Quality Report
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
| [docs/Contract-Test-Standard.md](docs/Contract-Test-Standard.md) | Einheitlicher REST-Vertrag (`C1–C7`) |
| [docs/MCP-Integration.md](docs/MCP-Integration.md) | MCP-Server-Konfiguration & KI-Kontextpaket |
| [docs/Education-Mode.md](docs/Education-Mode.md) | Schulmodus, Silent-MSI (`msiexec /qn`) & [3 fertige `.dbsp`-Übungsprojekte](docs/education-projects/01_bibliothek.dbsp) |
| [docs/GENERATOR_PLUGIN_SDK.md](docs/GENERATOR_PLUGIN_SDK.md) | Versioniertes `GeneratorPluginV1`-SDK für Drittanbieter-Stacks |
| [docs/adr/](docs/adr/0001-deterministic-rust-codegen.md) | Architecture Decision Records (ADR 0001–0003) |
| [docs/Vereinsdemo.md](docs/Vereinsdemo.md) & [docs/Praxistest-Leitfaden.md](docs/Praxistest-Leitfaden.md) | Reproduzierbare Demo & Leitfaden für externe Praxistests |

---

## Architektur & Lizenz

![DB Studio mit React-Oberfläche, Rust-Kern und eigenständigem Code-Export](docs/Architektur.svg)

- **Lieferkette (SBOM & VEX):** `node scripts/generate-sbom.mjs --artifact <binary>` erzeugt eine CycloneDX-1.6-SBOM (`sbom.cdx.json`) inkl. SHA-256-Artefaktbindung; VEX-Dokument unter [docs/security/db-studio-pro.vex.json](docs/security/db-studio-pro.vex.json).
- **Lizenz:** Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Urheberhinweis](NOTICE.txt) · [Drittanbieter](THIRD-PARTY-NOTICES.txt) · [Hinweise zu generierten Anwendungen](docs/PROJECT.de.md#2-generierte-anwendungen)
