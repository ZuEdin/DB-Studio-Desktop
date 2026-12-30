# ADR 0001 – Deterministischer Rust-Codegen & Headless CLI

**Status:** Angenommen · **Datum:** 2026-12-30

## Kontext
DB Studio Pro generiert Full-Stack-Anwendungen für mehrere Technologie-Stacks (.NET, Laravel, Python/FastAPI, Node.js + React, Angular, Vue). Ursprünglich lag die gesamte Codegenerierung im Browser/WebView-TypeScript-Bundle.

## Entscheidung
Der kanonische Validator, der atomare SHA-256-Datei-Writer, die Schema-Evolution, das Quality Gate und die KI-Kontextgenerierung leben im nativen Rust-Kern (`src-tauri/src/codegen/`) und sind zusätzlich über eine eigenständige Headless-Binary (`dbstudio-cli`) ohne GUI ausführbar.

## Konsequenzen
- **Positiv:** 100 % deterministische, reproduzierbare Ausgaben in CI/CD, MCP-Servern und Desktop-App; 0 KB WebView-RAM-Belastung; Millisekunden-Laufzeiten.
- **Aufwand:** Bestehende detaillierte UI-Templates in `frontend/utils/generators/` werden schrittweise in den Rust-Kern migriert.
