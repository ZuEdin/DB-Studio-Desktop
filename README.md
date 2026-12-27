# DB Studio Pro Desktop

**English** · [Deutsch](README.de.md)

DB Studio Pro is a **free, local-first, open-source visual full-stack development studio** that turns relational data models into standalone software projects. Design tables, relationships, queries, forms and reports visually — or import existing **Excel workbooks** and **Access databases (`.accdb` / `.mdb`)** — and generate deterministic source code you can extend in your IDE or with your favorite AI coding assistant.

[Installation and builds](docs/INSTALLATION.en.md) · [Club demo](docs/Vereinsdemo.en.md) · [Developer guide](docs/DEVELOPER_GUIDE.md) · [Plugin API](docs/PLUGIN_API.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE.txt)

## What can you use it for?

| Starting point | What to try |
| --- | --- |
| An existing Access application | Import tables and records from an `.accdb` or `.mdb` file, map field types and export a SQLite database |
| Excel worksheets | Connect members to payments, calculate each member’s total and generate an API |
| Inventory management | Model items, storage locations and quantities, then design entry forms and stock reports |
| Project and order tracking | Link customers, orders and tasks using keys and query outstanding work |
| Software development | Use a relational schema as a starting point for a React, Angular or Vue frontend and a separate backend |

## Import an existing Access database

1. **Choose a file.** Open a copy of the `.accdb` or `.mdb` database. Files ending in `.laccdb` or `.ldb` are lock files.
2. **Review the tables.** Select the tables you need from the list in the import wizard.
3. **Map the types.** Compare primary keys, dates, currency fields and relationships with the source database.
4. **Choose a destination.** Create a Studio project, add the data to an existing project or generate a SQLite file. Check row counts and a sample of records afterwards.

The [browser importer](frontend/features/access-migration/services/accessMdbParser.ts) uses `mdb-reader`. Windows also offers a native OLEDB path. Both paths are verified against real `.mdb` and `.accdb` fixture files up to 10,001 rows per table (11,507 rows total), including SQLite export and review reports ([verification log](docs/Access-Pruefung.md)).

**Migration limits.** Saved Access queries are never silently replaced by fallback queries; they are flagged for manual review (Windows OLEDB preserves the original SQL). Forms, reports, macros and VBA modules are listed separately by status (`teilweise übernommen` / `nicht unterstützt`) and require individual review. See the [export specification](docs/Export-Spezifikation.md) for stack-by-stack test coverage.

## Platforms and verification

DB Studio Pro 2.5.0 uses React, Rust and Tauri 2 for its cross-platform desktop architecture. Feature availability depends on the operating system and export target.

| Environment | Status |
| --- | --- |
| Windows x64 | Frontend, Rust unit tests, restrictive Tauri CSP and Windows release installers (`.msi` DE/EN & `.exe`) were built and verified locally. Clean-machine installer testing remains a manual step. |
| Linux and macOS | Desktop targets with documented [system dependencies and build steps](docs/INSTALLATION.en.md#linux-and-macos) and a [cross-platform CI workflow](.github/workflows/cross-platform.yml). Native builds on these systems were not executed in this run. |
| Browser | Vite UI and file-based Access/Excel import. Desktop commands require the Tauri runtime. |
| Generated applications | Standalone source trees with their own dependencies and SHA-256 protection for manually edited files on re-generation ([generator architecture](docs/GENERATOR_ARCHITEKTUR.md)). **Python/FastAPI** (including FK & delete guards) is checked in [CI](.github/workflows/desktop.yml) on Ubuntu; **Laravel 12** was verified locally end-to-end ([export specification](docs/Export-Spezifikation.md)). Generated demo auth stubs are disabled by default outside local development (`HTTP 503`) and must be replaced with production authentication before deployment. |

## From first launch to your own application

1. **Set up Studio.** The [installation guide](docs/INSTALLATION.en.md) takes you from a checkout through the React frontend and Rust backend to the desktop executable.
2. **Create a project.** Start with SQLite. Add a table or import a workbook containing sample data.
3. **Model the data.** Define primary keys and link tables. In the club example, `Dues.member` refers to `Members.id`, so a single member can have several payments.
4. **Check the results.** Design a query that sums payments by member. Create a form and a report, then save the project as a `.dbsp` file.
5. **Choose an output.** Export SQLite for a local database, or select a backend and an optional frontend to generate application code. Set [colors and fonts](docs/FRONTEND_ASSETS.en.md) before generating the files.
6. **Test the export.** Build it in a separate folder and compare the results with known data. The [club demo](docs/Vereinsdemo.en.md) includes sample queries and expected values.

### A result you can reproduce

The [example test](frontend/tests/club.test.ts) creates an Excel workbook with two members and three payments. The [native test](src-tauri/src/ops/backups.rs) processes the data with SQLite and restores a project copy. The [API test](scripts/verify_club.py) checks queries, updates and persistence across a restart of the generated FastAPI application.

| Member | Payments in cents | Total |
| --- | ---: | ---: |
| Müller | 4,200 + 375 | €45.75 |
| O’Neil | 2,500 | €25.00 |
| **Total** | **3 payments** | **€70.75** |

[Generate the demo from source](docs/INSTALLATION.en.md#generate-the-club-demo) · [Run and check the API](docs/Vereinsdemo.en.md)

## Repository guide

| Area | Contents |
| --- | --- |
| [Visual designers](frontend/features/) | Tables, relationships, queries, forms and reports |
| [Access migration](frontend/features/access-migration/) | MDB and ACCDB import tools. Review the [migration limits](#import-an-existing-access-database) before switching applications. |
| [Projects](src-tauri/src/projects/) and [data access](src-tauri/src/db/) | Local project files, SQLite and drivers for PostgreSQL, MySQL and SQL Server |
| [Code generators](frontend/utils/generators/) | Templates for React, Angular, Vue, Blazor, Python/FastAPI, Node.js, PHP and .NET, among others. Coverage varies by template. |
| [Tests and builds](.github/workflows/desktop.yml) | Windows checks for Studio and a separate Linux check for the generated Python demo |

## Architecture

![React UI, Rust core and a standalone code export](docs/Architecture.en.svg)

[Edit the diagram in Draw.io](docs/Architecture.en.drawio) · [English project notes](docs/PROJECT.en.md) · [Deutsche Projektinformationen](docs/PROJECT.de.md)

The desktop UI in [`frontend/`](frontend/) calls the native Rust core in [`src-tauri/`](src-tauri/) through Tauri. A generated API is a separate project with its own packages and launch command.

## Enterprise roadmap

These are **proposed development priorities**. The time frames suggest an order of work. They do not commit the project to release dates or certify it for enterprise use.

| Horizon | Goal | How to measure progress |
| --- | --- | --- |
| Coming weeks | Reproducible builds and documented Access migration | Build examples on a fresh Windows system and publish known import differences |
| Coming months | Evaluate roles, access controls and audit logs for generated APIs | Test which records each account can read and modify |
| Later | Explore team editing, version conflicts and recovery | Test concurrent changes and restoration to a known state |
| Longer term, over several years | Expand cross-platform testing and evaluate larger deployments | Set up builds and tests per platform, document limitations and publish reproducible load tests |

## Contributing and licensing

When filing a bug, include the operating system, Studio version, selected generator, steps to reproduce and expected result. Please use anonymized sample data.

Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Notice](NOTICE.txt) · [Third-party notices](THIRD-PARTY-NOTICES.txt) · [Generated applications](docs/PROJECT.en.md#2-generated-applications)
