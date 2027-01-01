# OWASP ASVS 5.0.0 (Level 2) & OWASP LLM Top 10 – Abdeckungsübersicht

**Stand:** 02.01.2027 · **Geltungsbereich:** Desktop-App (`Tauri 2` / `Rust` / `React 18`) + Live-CI-geprüfte klassische GUI-Backends (`Python/FastAPI`, `Node/Express`, `.NET 10`, `Laravel 12`) + Rust-CLI (`dbstudio-cli`)

> **Ehrliche Abgrenzung:** Diese Übersicht dokumentiert nur Punkte mit direktem Code- oder Testbeleg als **Belegt**. Punkte ohne externen Penetrationstest oder externen OIDC-IdP bleiben ausdrücklich **Offen**.

---

## 1. OWASP ASVS 5.0.0 (Level 2 – Kernkapitel)

| ASVS 5.0 Bereich | Anforderung (Kurzform) | Status | Konkreter Code- / Testbeleg |
| --- | --- | :---: | --- |
| **V2 – Validation & Business Logic** | Serverseitige Eingabevalidierung, Allowlists, keine SQL-Injection | **Belegt (Kern-Stacks)** | `frontend/utils/generators/makeTableBackend/actionQueriesBackendGenerator.ts`, `src-tauri/src/codegen/api.rs`, `src-tauri/src/db/connections/sql_guards.rs`, `scripts/run-contract-tests.mjs` (`C3`, `C7`) |
| **V2 – Exakte Geldbeträge** | Verlustfreie Dezimalverarbeitung ohne implizite Rundung | **Belegt** | `src-tauri/src/codegen/schema_evolution/`, `frontend/utils/generators/pythonFastApiGenerator.ts` (`ExactDecimal`), `frontend/tests/pythonFastApiDecimal.test.ts` |
| **V4 – API & Web Service** | Einheitlicher REST-Vertrag, ehrliche HTTP-Statuscodes (`400`/`401`/`403`/`409`/`422`/`501`/`503`) | **Belegt (Kern-Stacks)** | `scripts/run-contract-matrix.mjs`, `scripts/test-native-exports.mjs`, `frontend/tests/nodeScaffoldOptionA.test.ts`, `frontend/tests/m1m8AuditFixes.test.ts` |
| **V5 – File Handling** | Schutz vor Path Traversal, Symlinks, Junctions & Reparse-Points | **Belegt** | `src-tauri/src/ipc_guard.rs`, `src-tauri/src/codegen/writer/tests.rs` (`safe_join_rejects_symlink_or_junction_escape`), `src-tauri/src/ops/zip_native.rs` |
| **V6 – Authentication** | Passwort-Hashing mit Argon2id + CSPRNG-Salt; Fail-Closed Demo-Auth (`503`) | **Belegt** | `src-tauri/src/network/auth_ad/crypto.rs` (`Argon2id` + `OsRng`), `local_auth.rs` (transparentes Legacy-Upgrade), `frontend/tests/generatedAuthSecurity.test.ts` |
| **V7 – Session Management** | Signierte HS256-JWTs (`JWT_SECRET >= 16`), Ablaufprüfung (`exp`), kein Header-/Dummy-Bypass | **Belegt (Kern-Stacks)** | `frontend/utils/generators/makeTableBackend/jwtAuthSnippets.ts`, `scripts/run-contract-tests.mjs` (`C5` Negativtests), `frontend/tests/generatedAuthSecurity.test.ts` |
| **V7 – Externer IdP (OIDC / AD)** | Vollständige 401/403-Differenzierung gegen externen Produktiv-IdP | **Offen** | Erfordert externe AD/OIDC-Testinstanz im Zielunternehmen |
| **V8 – Authorization** | Echte Sitzungsrollen, serverseitige Rollenprüfung, fensterspezifische IPC-Capabilities | **Belegt** | `frontend/features/forms/hooks/useFormViewState.ts`, `src-tauri/src/ipc_guard.rs`, `src-tauri/capabilities/default.json` & `auxiliary.json` |
| **V10 – OAuth / OIDC** | OAuth2/OIDC-Token-Lifecycle | **Offen** | Nicht als produktiver Standard-Flow im Prototyping-Umfang abgenommen |
| **V11 – Cryptography** | Standard-Krypto (`argon2`, `sha2`, `ed25519-dalek`, `OsRng`, konstantzeitige Vergleiche) | **Belegt** | `src-tauri/src/network/auth_ad/crypto.rs`, `src-tauri/src/plugins.rs`, `src-tauri/src/network/lan_server/server.rs` |
| **V13 – Configuration & CSP** | Strikte WebView-CSP ohne `unsafe-eval`, kein `eval`/`new Function` im Frontend-Laufzeitcode | **Belegt (Statisch + Unit)** | `src-tauri/tauri.conf.json`, `frontend/utils/safeExpressionParser.ts`, `frontend/tests/cspSafeExpressions.test.ts` (0 Treffer). *E2E im installierten Windows-Paket: T13.* |
| **V14 – Data Protection** | Loopback-Default (`127.0.0.1`) für LAN-Server, 256-Bit-Pairing-Token, kein paralleles HTTP bei HTTPS | **Belegt** | `src-tauri/src/network/lan_server/server.rs` (3 Unit-Tests) |
| **V15 – Supply Chain & Build** | CycloneDX 1.6 SBOM + Artefakt-SHA-256, VEX, `cargo audit` (0), `npm audit` (0), SLSA Provenance | **Belegt (CI)** | `scripts/generate-sbom.mjs`, `docs/security/db-studio-pro.vex.json`, `.github/workflows/desktop.yml`, `.github/workflows/security-scan.yml` |

---

## 2. OWASP Top 10 for LLM Applications (MCP-Server & `--ai-context`)

Geltungsbereich: `scripts/dbstudio-mcp-server.mjs` und `src-tauri/src/codegen/ai_context/`.

| Risiko | Bewertung / Schutzmaßnahme | Status |
| --- | --- | :---: |
| **LLM01 – Prompt Injection** | MCP-Server liefert strukturierte Projekt-/Schema-Metadaten; keine ungeprüfte Ausführung von Modell-Text als Shell-Kommando | **Belegt (Code)** |
| **LLM02 – Sensitive Information Disclosure** | `--ai-context` exportiert ausschließlich Schema-/API-Struktur, keine Passwörter oder Vault-Secrets | **Belegt (Unit)** |
| **LLM06 – Excessive Agency** | MCP-Tools sind auf definierte, lokale Projekt-/CLI-Operationen begrenzt; destruktive Migrationen erfordern explizites `--allow-destructive` | **Belegt (Code)** |
| **LLM05 – Improper Output Handling** | Frontend-Formeln/Regeln nutzen `safeExpressionParser.ts` ohne `eval`/`new Function` | **Belegt (Unit)** |
