# DB Studio Pro Desktop

**English** · [Deutsch](README.de.md)

> **Model once. Generate anywhere. Evolve forever.**  
> Deterministic · Extensible · AI-ready · 100% Local-First · Open Source (Apache 2.0)

DB Studio Pro **2.6.0 (Public Beta)** is a **free, local-first, open-source visual full-stack development studio** (Tauri 2 · Rust · React 18 · TypeScript). Design relational databases, relationships, queries, forms and reports visually — or import **multi-sheet Excel workbooks (`.xlsx`)** and **MS Access databases (`.accdb` / `.mdb`)** — and generate deterministic, incrementally evolvable full-stack applications for **.NET 10, Laravel 12, Python/FastAPI, Node/Express** plus **React, Angular, Vue and Blazor**.

[Demo Video (YouTube)](https://youtu.be/MZgjgKaRVA0) · [Installation](docs/INSTALLATION.en.md) · [Developer Guide](docs/DEVELOPER_GUIDE.en.md) · [Testing Guide](docs/TESTING_GUIDE.en.md) · [`.dbsp` Spec (DE)](docs/DBSP-Format-Spezifikation.md) · [Contract Standard (DE)](docs/Contract-Test-Standard.md) · [MCP & AI Context (DE)](docs/MCP-Integration.md) · [Education Mode (DE)](docs/Education-Mode.md) · [Generator Plugin SDK (DE)](docs/GENERATOR_PLUGIN_SDK.md) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE.txt)

[![Watch DB Studio Pro Demo on YouTube](https://img.youtube.com/vi/MZgjgKaRVA0/hqdefault.jpg)](https://youtu.be/MZgjgKaRVA0)

---

## Highlights in Version 2.6.0 (Public Beta · Generation 3)

| Area | Capabilities |
| --- | --- |
| **Visual Studio & 4 Workspace Modes** | Tables, ERD relationships, QBE queries (calculated fields, CTE, Window Functions, Action & Make-Table queries), forms and reports. Profile switcher: **Beginner**, **Education Mode**, **Developer** & **Architect**. |
| **Multi-Sheet Excel & Access Migration** | Import multiple Excel worksheets together with smart `1:N` foreign-key detection (no false `id ↔ id` links) + interactive relationship builder; reusable Excel pipelines (`EX2–EX4` with AutoFilter, `COUNTA`/`SUM` formulas & optional VBA/Office Script export). Access `.mdb`/`.accdb` (browser + Windows OLEDB) verified up to 10,001 rows/table ([log (DE)](docs/Access-Pruefung.md)). |
| **Clean Code & Fail-Closed Security** | Automatic `snake_case` normalization with umlaut transliteration and reserved SQL/language keyword guards (`col_select`, `tbl_order`), consistent between GUI and Rust CLI. Generated backends ship with fail-closed auth (`JWT_SECRET` / `HTTP 503`). Multi-user privacy mode & 1-click session reset in Options. |
| **Lossless Regeneration (`Generated/` vs. `Custom/`)** | Atomic SHA-256 writer with `FileOwnership` (`Generated` vs. `CustomScaffold`), non-destructive diff preview (`--dry-run`) and `.dbstudio/{manifest,generation-history,schema-snapshot}.json`. Custom code in `Custom/` is never overwritten. |
| **Versioned `.dbsp` v2.0 & Schema Evolution** | Open JSON format with `formatVersion`, SHA-256 checksum, automatic format migration with mandatory backup, ID-based semantic diff (`ALTER TABLE RENAME` preserving data, destructive guard, rollback SQL for SQLite/PostgreSQL/MySQL/MSSQL & schema drift detection). |
| **AI Context Generator & MCP Server** | `--ai-context` automatically generates `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACT.json`, `openapi.json` (3.1.0), `GENERATED_FILES.json` & `.dbstudio/*.json`. Zero-dependency MCP stdio server (`scripts/dbstudio-mcp-server.mjs`) for Antigravity, Codex & Claude. |
| **CLI quality gate** | The gate combines 14 structural indicators with one criterion for frontend build and startup evidence. Missing frontend entry files or package declarations trigger `FAIL`. Frontend build and startup are separately marked `not_run`. |
| **Native Rust Performance & 18 Languages** | **1,000,000 rows** in Rust (`dbstudio-cli --release`): seed `627 ms` (`1.59M rows/s`), SQL `GROUP BY` `100 ms`, CSV stream `255 ms`. 18 UI languages with per-language lazy chunk loading (−68.9% startup locale bundle). |

---

## Generator Surfaces & Support Scope ([ADR 0001](docs/adr/0001-deterministic-rust-codegen.md))

DB Studio Pro separates two clearly scoped generator surfaces — their guarantees are intentionally not mixed:

| Surface | Authoritative For | Frontend Status | Live Verification |
| --- | --- | --- | --- |
| **Desktop GUI Export** (`frontend/utils/generators/`) | Full-stack exports (Backend + runnable Frontend, forms/reports, fail-closed HS256 JWT auth, Make-Table, transactional action queries) | Runnable frontend projects | Live HTTP contract suite `C1–C7` (`scripts/run-contract-matrix.mjs`) |
| **Headless Rust CLI** (`dbstudio-cli`, `src-tauri/src/codegen/`) | `.dbsp` v2.0 validation, schema evolution (`diff`/`migrate`), SHA-256 `Generated/` vs. `Custom/` ownership, `--ai-context`, `quality-check`, SQLite contract backends (`api.rs`) | **Experimental fragments only** (missing entry/package files; `quality-check` exits `1`) | 25 live HTTP checks per stack (`scripts/test-native-exports.mjs`) |

---

## Headless CLI (`dbstudio-cli`) & MCP

**Experimental CLI frontends.** All five Rust targets emit frontend fragments. React, Angular and Vue currently lack entry files and package declarations. `quality-check` inspects freshly generated files and returns a nonzero exit code for these omissions. `--out` selects the report destination. Optional analyzers check selected files and the backend. They do not start a frontend app.

```bash
# Validate / upgrade .dbsp project (v1.0 -> v2.0 with backup & SHA-256)
dbstudio-cli validate project.dbsp
dbstudio-cli upgrade-format project.dbsp

# Semantic schema diff & dialect-specific SQL migration plan (dry-run)
dbstudio-cli diff project-v1.dbsp project-v2.dbsp
dbstudio-cli migrate project-v1.dbsp project-v2.dbsp --dry-run --dialect postgres

# Lossless incremental code generation with AI context & Quality Report
dbstudio-cli generate project.dbsp --stack dotnet-react --out ./app --incremental --ai-context --quality-report

# Structural checks, multi-tier benchmarks & diagnostics bundle
dbstudio-cli quality-check project.dbsp --stack dotnet-react
dbstudio-cli benchmark-suite 1000000
dbstudio-cli diagnostics
```

---

## Documentation Map

| Document | Audience / Contents |
| --- | --- |
| [docs/INSTALLATION.en.md](docs/INSTALLATION.en.md) | Installation, prerequisites, builds (Windows/Linux/macOS) |
| [docs/DEVELOPER_GUIDE.en.md](docs/DEVELOPER_GUIDE.en.md) | Architecture, directory layout, Rust codegen & PR checklist |
| [docs/TESTING_GUIDE.en.md](docs/TESTING_GUIDE.en.md) | **Important for QA/testers:** Clean Code (`snake_case`) behavior, all test suites & pitfalls |
| [docs/DBSP-Format-Spezifikation.md](docs/DBSP-Format-Spezifikation.md) *(DE)* | Open `.dbsp` v2.0 specification & [JSON Schema](docs/schemas/dbsp-project.schema.json) |
| [docs/Contract-Test-Standard.md](docs/Contract-Test-Standard.md) *(DE)* | Unified REST contract (`C1–C7`) across all 4 backends |
| [docs/MCP-Integration.md](docs/MCP-Integration.md) *(DE)* | MCP server configuration & AI context pack |
| [docs/Education-Mode.md](docs/Education-Mode.md) *(DE)* | Classroom mode, silent MSI (`msiexec /qn`) & [3 sample `.dbsp` exercises](docs/education-projects/01_bibliothek.dbsp) |
| [docs/GENERATOR_PLUGIN_SDK.md](docs/GENERATOR_PLUGIN_SDK.md) *(DE)* | Versioned `GeneratorPluginV1` SDK for custom stacks |
| [docs/adr/](docs/adr/0001-deterministic-rust-codegen.md) *(DE)* | Architecture Decision Records (ADR 0001–0003) |
| [docs/Vereinsdemo.en.md](docs/Vereinsdemo.en.md) & [docs/Praxistest-Leitfaden.md](docs/Praxistest-Leitfaden.md) *(DE)* | Reproducible demo & external field-test guide |

---

## Architecture & License

![React UI, Rust core and standalone code export](docs/Architecture.en.svg)

- **Supply Chain (SBOM):** `node scripts/generate-sbom.mjs` generates a CycloneDX 1.5 SBOM (`sbom.cdx.json`) across all npm and Cargo dependencies.
- **License:** Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Notice](NOTICE.txt) · [Third-party notices](THIRD-PARTY-NOTICES.txt) · [Generated applications](docs/PROJECT.en.md#2-generated-applications)
