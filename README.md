# DB Studio Pro Desktop

**English** · [Deutsch](README.de.md)

> **Visual Database Prototyping & Full-Stack Code Scaffolding**  
> Local-First · Open Source (Apache 2.0) · Public Beta (`2.6.0`)

> [!IMPORTANT]
> **Prototyping & Learning Software (Not Production-Certified):**  
> DB Studio Pro Desktop is designed for **visual data modeling, rapid prototyping, education, migration experiments, and editable full-stack scaffolding**. In its current **Public Beta (`2.6.0`)**, it is **not intended for untested production business data or mission-critical systems**. Always keep independent backups and review, test, and harden generated code, schemas, and migrations in your target environment before any production use.

DB Studio Pro **2.6.0 (Public Beta)** is a **free, local-first, open-source visual prototyping and code-scaffolding studio** (Tauri 2 · Rust · React 18 · TypeScript). Model relational databases, relationships, queries, forms, and reports visually — or import **multi-sheet Excel workbooks (`.xlsx`)** and **MS Access databases (`.accdb` / `.mdb`)** — to generate editable starter code and full-stack prototypes for **.NET 10, Laravel 12, Python/FastAPI, Node/Express** plus **React, Angular, Vue, and Blazor**.

[Demo Video (YouTube)](https://youtu.be/MZgjgKaRVA0) · [Installation](docs/INSTALLATION.en.md) · [Developer Guide](docs/DEVELOPER_GUIDE.en.md) · [Testing Guide](docs/TESTING_GUIDE.en.md) · [`.dbsp` Spec (DE)](docs/DBSP-Format-Spezifikation.md) · [Contract Standard (DE)](docs/Contract-Test-Standard.md) · [MCP & AI Context (DE)](docs/MCP-Integration.md) · [Education Mode (DE)](docs/Education-Mode.md) · [Generator Plugin SDK (DE)](docs/GENERATOR_PLUGIN_SDK.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE.txt)

[![Watch DB Studio Pro Demo on YouTube](https://img.youtube.com/vi/MZgjgKaRVA0/hqdefault.jpg)](https://youtu.be/MZgjgKaRVA0)

---

## Intended Use & Honest Scope

| Ideal For | Not Intended For (Current Beta) |
| --- | --- |
| Rapid database & UI prototyping from scratch or spreadsheets | Unaudited storage of live production business data |
| Teaching relational modeling, SQL & full-stack architecture (Education Mode) | Drop-in enterprise production deployment without review |
| Exploring Excel (`.xlsx`) & MS Access (`.accdb`/`.mdb`) migrations | Automated production migrations without manual DB verification |
| Generating editable starter backends, schemas & AI context packs | Treating every template tab as a fully certified production stack |

---

## Highlights in Version 2.6.0 (Public Beta)

| Area | Capabilities |
| --- | --- |
| **Visual Prototyping & 4 Workspace Modes** | Tables, ERD relationships, QBE queries (calculated fields, CTE, Window Functions, Action & Make-Table queries), forms and reports. Profile switcher: **Beginner**, **Education Mode**, **Developer** & **Architect**. |
| **Multi-Sheet Excel & Access Import** | Import multiple Excel worksheets together with `1:N` foreign-key detection and an interactive relationship builder; reusable Excel pipelines (`EX2–EX4`). Access `.mdb`/`.accdb` (browser + Windows OLEDB) tested on sample fixtures up to 10,001 rows/table ([log (DE)](docs/Access-Pruefung.md)). |
| **Clean Code & Fail-Closed Defaults** | Automatic `snake_case` normalization with umlaut transliteration and reserved SQL/language keyword guards (`col_select`, `tbl_order`), synchronized between GUI and Rust CLI. Core GUI/CLI backends use fail-closed auth defaults (`JWT_SECRET` / `HTTP 503`). |
| **Incremental Scaffolding (`Generated/` vs. `Custom/`)** | Atomic SHA-256 writer with `FileOwnership` (`Generated` vs. `CustomScaffold`), diff preview (`--dry-run`), and `.dbstudio/{manifest,generation-history,schema-snapshot}.json` to help preserve manual edits in `Custom/` during re-generation. |
| **Versioned `.dbsp` v2.0 & Schema Evolution** | Open JSON format with `formatVersion`, SHA-256 checksum, format upgrade with backup, ID-based semantic diff (`ALTER TABLE RENAME`), destructive-change guard, and SQL migration/rollback planning for SQLite, PostgreSQL, MySQL/MariaDB, and MSSQL. |
| **AI Context Generator & MCP Server** | `--ai-context` generates `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACT.json`, `openapi.json` (3.1.0), `GENERATED_FILES.json` & `.dbstudio/*.json`. Zero-dependency MCP stdio server (`scripts/dbstudio-mcp-server.mjs`) for Antigravity, Codex & Claude. |
| **CLI Quality Gate** | Combines 14 structural indicators with one criterion for frontend build and startup evidence. Missing frontend entry files or package declarations trigger `FAIL`; frontend build and startup are separately marked `not_run`. |
| **Native Rust Core & 18 UI Languages** | Local Rust SQLite/CSV/Excel processing (single local Windows x64 release run via `dbstudio-cli benchmark-suite 1000000`, 2026-12-30, synthetic dataset: seed `627 ms`, `GROUP BY` `100 ms`, CSV stream `255 ms` — not a cross-machine SLA) and 18 UI languages with lazy chunk loading. |

---

## Generator Surfaces & Verification Scope ([ADR 0001](docs/adr/0001-deterministic-rust-codegen.md))

DB Studio Pro separates its generator surfaces clearly so prototyping templates and verified contract backends are not confused:

| Surface | Scope | Status | Automated CI Verification |
| --- | --- | --- | --- |
| **Classic Desktop GUI Export** (`frontend/utils/generators/`) | Full-stack prototype exports (Backend + runnable Frontend, forms/reports, HS256 JWT auth, Make-Table, transactional action queries) | Primary full-stack scaffolding surface | Live HTTP contract suite `C1–C7` in CI for **`python`**, **`node`**, **`dotnet`**, **`laravel`** (`scripts/run-contract-matrix.mjs`) |
| **Quick CodeGen Modal Templates** (`FullStackCodeGenModal`) | Multi-framework starter templates (Next.js, Filament, Fastify/Drizzle, Svelte, WordPress, Directus, Strapi, etc.) | **Prototyping templates / Experimental** — review before use | Not part of live HTTP contract CI |
| **Headless Rust CLI** (`dbstudio-cli`, `src-tauri/src/codegen/`) | `.dbsp` v2.0 validation, schema evolution (`diff`/`migrate`), SHA-256 ownership, `--ai-context`, `quality-check`, SQLite contract backends (`api.rs`) | Backends contract-tested; **CLI frontends are experimental fragments only** (`quality-check` exits `1`) | 25 live HTTP checks/stack in CI for all 5 stacks (`python-react`, `node-angular`, `node-vue`, `dotnet-react`, `laravel-react`) via `scripts/test-native-exports.mjs` |

---

## Headless CLI (`dbstudio-cli`) & MCP

**Experimental CLI frontends.** All five Rust targets emit frontend fragments. React, Angular, and Vue currently lack entry files and package declarations. `quality-check` inspects freshly generated files and returns a nonzero exit code for these omissions. `--out` selects the report destination. Optional analyzers check selected files and the backend; they do not start a frontend app.

```bash
# Validate / upgrade .dbsp project (v1.0 -> v2.0 with backup & SHA-256)
dbstudio-cli validate project.dbsp
dbstudio-cli upgrade-format project.dbsp

# Semantic schema diff & dialect-specific SQL migration plan (dry-run)
dbstudio-cli diff project-v1.dbsp project-v2.dbsp
dbstudio-cli migrate project-v1.dbsp project-v2.dbsp --dry-run --dialect postgres

# Incremental code generation with AI context & Quality Report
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
| [docs/Contract-Test-Standard.md](docs/Contract-Test-Standard.md) *(DE)* | Unified REST contract (`C1–C7`) |
| [docs/MCP-Integration.md](docs/MCP-Integration.md) *(DE)* | MCP server configuration & AI context pack |
| [docs/Education-Mode.md](docs/Education-Mode.md) *(DE)* | Classroom mode, silent MSI (`msiexec /qn`) & [3 sample `.dbsp` exercises](docs/education-projects/01_bibliothek.dbsp) |
| [docs/GENERATOR_PLUGIN_SDK.md](docs/GENERATOR_PLUGIN_SDK.md) *(DE)* | Versioned `GeneratorPluginV1` SDK for custom stacks |
| [docs/adr/](docs/adr/0001-deterministic-rust-codegen.md) *(DE)* | Architecture Decision Records (ADR 0001–0003) |
| [docs/Vereinsdemo.en.md](docs/Vereinsdemo.en.md) & [docs/Praxistest-Leitfaden.md](docs/Praxistest-Leitfaden.md) *(DE)* | Reproducible demo & external field-test guide |

---

## Architecture & License

![React UI, Rust core and standalone code export](docs/Architecture.en.svg)

- **Supply Chain (SBOM & VEX):** `node scripts/generate-sbom.mjs --artifact <binary>` generates a CycloneDX 1.6 SBOM (`sbom.cdx.json`) with SHA-256 artifact binding; VEX document at [docs/security/db-studio-pro.vex.json](docs/security/db-studio-pro.vex.json).
- **License:** Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Notice](NOTICE.txt) · [Third-party notices](THIRD-PARTY-NOTICES.txt) · [Generated applications](docs/PROJECT.en.md#2-generated-applications)
