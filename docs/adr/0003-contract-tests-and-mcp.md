# ADR 0003 – Technologieübergreifende Contract Tests & MCP-Integration

**Status:** Angenommen · **Datum:** 2026-12-30

## Kontext
Bei 4+ unterstützten Backend-Stacks besteht das Risiko, dass sich Validierung, Auth, Fehlercodes oder Aktionsabfragen je nach Zielsprache unterschiedlich verhalten. Zudem benötigen externe KI-Agenten einen kompakten, verlässlichen Projektkontext statt blind hunderte Dateien zu scannen.

## Entscheidung
1. Ein verbindlicher **DB Studio Contract Test Standard** (`docs/Contract-Test-Standard.md`) wird automatisiert gegen alle 4 Backends geprüft (`frontend/tests/generatorContractParity.test.ts` + Live-Runner `scripts/run-contract-tests.mjs`).
2. Beim Export erzeugt `ai_context.rs` auf Wunsch (`--ai-context`) eine standardisierte Wissensbasis (`AGENTS.md`, `API_CONTRACT.json`, `openapi.json`, `.dbstudio/*.json`).
3. Ein Zero-Dependency MCP-Server (`scripts/dbstudio-mcp-server.mjs`) stellt `dbstudio-cli` direkt für externe Agenten (Antigravity, Codex, Claude) bereit.

## Konsequenzen
- Nachweisbare Stack-Parität und deutliche Reduktion des Token-Verbrauchs bei der KI-gestützten Weiterentwicklung.
