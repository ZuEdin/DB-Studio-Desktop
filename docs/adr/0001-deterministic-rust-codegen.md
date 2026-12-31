# ADR 0001 – Generator-Ebenen: Desktop-GUI vs. Deterministische Rust-CLI

**Status:** Aktualisiert · **Datum:** 2026-12-31 *(Erstfassung: 2026-12-30)*

## Kontext
DB Studio Pro enthält zwei Codegen-Stränge:
1. Die **Desktop-GUI-Generatoren** in `frontend/utils/generators/` (TypeScript) für vollständige Full-Stack-Anwendungen (Backend + Frontend + Formulare/Berichte + Auth/JWT + transaktionale Aktionsabfragen + Make-Table).
2. Den **nativen Rust-Kern & Headless-CLI (`dbstudio-cli`)** in `src-tauri/src/codegen/` (Rust) für Validierung, Schema-Evolution, deterministische Datei-Ownership, KI-Kontextpakete, Quality Gate und den gemeinsamen SQLite-API-Vertrag (`api.rs`).

Das unabhängige Audit vom 31.12.2026 (Befund **M4**) hat zu Recht kritisiert, dass beide Welten in der Dokumentation vermischt wurden und für Anwender nicht eindeutig erkennbar war, welcher Generator wofür verbindlich ist.

## Entscheidung
Ab Version **2.6.0 (Public Beta)** gelten folgende klare, verbindliche Zuständigkeiten ohne Vermischung:

| Aufgabe / Artefakt | Verbindlicher Generator | Status |
| --- | --- | --- |
| **Vollständige Full-Stack-App-Exporte** (Backend + startbares Frontend, Formulare, Berichte, HS256-JWT-Auth, Make-Table, transaktionale Aktionsabfragen) | **Desktop-GUI (`frontend/utils/generators/`)** | Verbindlich für Full-Stack-Exporte (`C1–C7` Live-Contract-Tests) |
| **Headless `.dbsp`-Validierung, Format-Upgrade, Schema-Evolution (`diff`/`migrate`), Drift-Erkennung** | **Rust-Kern & `dbstudio-cli` (`src-tauri/src/codegen/`)** | Verbindlich (deterministisch, offline, CI/CD-fähig) |
| **Atomare SHA-256-Ownership (`Generated/` vs. `Custom/`), KI-Kontext (`--ai-context`), Quality Gate (`quality-check`)** | **Rust-Kern & `dbstudio-cli`** | Verbindlich |
| **Headless Backend-Vertrag (`backend/api.json`, exakte SQLite-Festkomma-Geldbeträge, Dry-Run-Tokens)** | **Rust-Kern & `dbstudio-cli` (`api.rs`)** | Verbindlich für CLI-Backends (`test-native-exports.mjs`, 25 HTTP-Checks) |
| **CLI-Frontends (`frontend_ui.rs`)** | **Rust-CLI (`dbstudio-cli`)** | **Explizit experimentelle Fragmente** (kein vollständiges/startbares Frontend-Paket; `quality-check` meldet fehlende Startdateien/Pakete mit Exitcode `1`) |

## Regeln für Dokumentation und CI
- **Keine Vermischung:** Dokumentation und Release-Notes müssen bei jeder Zusage klar unterscheiden, ob sie für den **Desktop-GUI-Export** oder die **Headless Rust-CLI** gilt.
- **Gemeinsame Namenskonvention:** `cleanCodeNaming.ts` (GUI) und `templates.rs` (Rust-CLI) bleiben per Regressionstest (`generatorContractParity.test.ts`) strikt auf identische `snake_case`-Ausgaben synchronisiert.
- **Kein stiller Feature-Drift:** Solange die GUI-UI-Templates nicht vollständig in Rust portiert sind, bleiben die TypeScript-GUI-Generatoren die einzige verbindliche Quelle für komplette Full-Stack-Exporte.

## Konsequenzen
- **Positiv:** Eindeutige Erwartungshaltung für Nutzer, Tester und Audits; volle Deterministik und Millisekunden-Laufzeiten in CI/MCP durch Rust; vollständige Full-Stack-Exporte in der Desktop-App ohne Funktionsverlust.
- **Aufwand:** Beide Generator-Welten werden getrennt in der Live-Contract-CI getestet (`run-contract-matrix.mjs` für GUI-Exporte, `test-native-exports.mjs` für CLI-Backends), bis eine spätere Konsolidierung nach der Public Beta bewusst entschieden wird.
