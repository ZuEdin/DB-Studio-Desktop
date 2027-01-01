# DB Studio Pro – License and project information

**English** · [Deutsch](PROJECT.de.md)

Copyright 2026 Edin Zubovic

## 1. Apache License 2.0

DB Studio Pro is licensed under the Apache License, Version 2.0 (SPDX `Apache-2.0`). The original English text in `LICENSE.txt` governs. This documentation adds no license conditions.

The license permits personal and commercial use, modification and distribution. When redistributing the software, follow section 4 of the license, including providing a copy of the license, marking changed files and retaining applicable notices from `NOTICE.txt`. Sections 7 and 8 address warranty and liability.

## 2. Generated applications

Your own data and application code remain under the terms chosen by their respective rights holders. Generated applications may be used for personal and commercial purposes. Apache-2.0 applies to incorporated DB Studio Pro components. Third-party libraries and other third-party components retain their own licenses.

## 3. Technical architecture

DB Studio Pro is a local-first desktop engineering suite built with Rust, a web frontend and Tauri v2.

### 3.1 Desktop shell and native backend

- **Framework.** Tauri v2 (tauri 2.13, Rust edition 2024) provides a native Windows system tray, file associations (.dbsp, .accdb, .mdb) and single-instance handling.
- **Asynchronous runtime and LAN server.** Tokio and Axum provide HTTP, HTTPS and WebSocket services for local network collaboration.
- **Native database drivers.** rusqlite with bundled SQLite, sqlx for PostgreSQL and MySQL/MariaDB, and tiberius for Microsoft SQL Server and T-SQL.
- **Files, Office and security.** rust_xlsxwriter and calamine handle Excel files. zip supports ZIP packaging with path traversal protection. ed25519-dalek and sha2 support signed add-ins and plugins. lettre handles SMTP email.
- **Local runner and shared runtimes.** DB Studio Pro manages dotnet, npm/Vite/Angular/Vue, PHP/Laravel and Python/Uvicorn processes, Windows junctions for node_modules, port release and process cleanup when the runner closes.

### 3.2 Frontend and visual designers

- React 18, TypeScript, Vite 6, Tailwind CSS, Zustand for state management and i18next for localization.
- ER diagram and table designers using @xyflow/react for relationships, indexes and data types.
- Visual query designer and SQL editor with drag-and-drop tables, joins, aggregates and live execution.
- Form designer with Access form migration, master/detail views and validation.
- Report designer with Excel, PDF and CSV export using xlsx, jspdf and jspdf-autotable and native Tauri storage.
- Page and workflow designers with custom pages, logic flows and Monaco Editor.
- **Access import.** The file importer uses `mdb-reader` for MDB and ACCDB. Queries may contain placeholder SQL. Check relationships, forms, reports and application logic separately.

### 3.3 Integrated code generators

These are template targets. Coverage varies and each combination needs its own build and functional tests.

- **Backends.** .NET 10 / 11 ASP.NET Core Web API (EF Core, Swagger/OpenAPI, Quartz Scheduler, RBAC and Windows authentication), Node.js / Express, PHP 8 / Laravel and Python / FastAPI.
- **Web frontends.** React with Vite, Angular 19 standalone with signals, Vue 3 with Vite and Pinia, Blazor with Bootstrap 5 WASM and MudBlazor with Material Design WASM.
- **Desktop and mobile.** .NET MAUI with Blazor Hybrid, .NET MAUI Native with XAML, Tauri v2 desktop apps and Electron.
- **CMS, cloud and regional formats.** WordPress plugins, ACF and Gutenberg, Strapi v5, Directus 10, Nextcloud apps, Docker Compose, CI/CD pipelines and electronic invoicing formats including ZUGFeRD, XRechnung and Swiss QR.

---

## 4. Operating systems and platform notes

DB Studio Pro uses React, Rust and Tauri 2 for a cross-platform desktop architecture. The local desktop check covers a Windows x64 debug build. Linux and macOS are additional targets. Native builds on those two systems have not been verified here.

The Access browser importer uses JavaScript. Native ACE/Jet access, Windows junctions and MSI packaging are Windows-specific. Exported applications depend on their target frameworks. The CI workflow includes a separate Ubuntu check for the generated Python API.

---

## 5. Third-party software and license inventory

Third-party software remains subject to its respective owners' license terms. Generated projects may also contain separately licensed libraries.

**THIRD-PARTY-NOTICES.txt** lists versions, sources, available original license texts and copyright notices. The inventory uses the npm lockfiles and Cargo metadata resolved for Windows x64. It includes development tools and optional npm platform packages. Inclusion does not establish that a package is present in the distributed application.

- React and many other libraries use MIT. SheetJS (xlsx) uses Apache-2.0. Tauri offers MIT or Apache-2.0.
- Lucide uses ISC and includes portions of Feather under MIT. JSZip offers a choice of MIT or GPL-3.0-or-later.
- The SQLite project places the SQLite core in the public domain (https://www.sqlite.org/copyright.html). The sql.js and rusqlite bindings have separate licenses.
- OR indicates alternatives. AND combines conditions. Historical slash notation is reproduced as declared. Consult the original texts for details.
- “metadata only” means no separate notice was found at the package root. “lockfile only” identifies packages that are not installed locally. The inventory links to the corresponding sources.

### 5.1 Direct dependencies

**npm frontend**

- `@faker-js/faker@10.6.0` — MIT
- `@monaco-editor/react@4.7.0` — MIT
- `@tauri-apps/api@2.13.0` — Apache-2.0 OR MIT
- `@tauri-apps/plugin-dialog@2.9.0` — MIT OR Apache-2.0
- `@tauri-apps/plugin-opener@2.7.3` — MIT OR Apache-2.0
- `@xyflow/react@12.3.6` — MIT
- `buffer@6.0.3` — MIT
- `events@3.3.0` — MIT
- `i18next-browser-languagedetector@7.2.0` — MIT
- `i18next@26.7.2` — MIT
- `immer@10.0.3` — MIT
- `jsbarcode@3.12.3` — MIT
- `jspdf-autotable@5.0.9` — MIT
- `jspdf@4.2.1` — MIT
- `jszip@3.10.2` — (MIT OR GPL-3.0-or-later)
- `lucide-react@0.294.0` — ISC
- `md5@2.3.0` — BSD-3-Clause
- `mdb-reader@3.2.2` — MIT
- `qrcode@1.5.4` — MIT
- `react-dom@18.3.1` — MIT
- `react-i18next@14.0.5` — MIT
- `react-markdown@10.1.0` — MIT
- `react@18.3.1` — MIT
- `recharts@2.12.7` — MIT
- `remark-gfm@4.0.1` — MIT
- `sql.js@1.10.2` — MIT
- `xlsx@0.20.3` — Apache-2.0
- `zustand@4.5.0` — MIT

**Cargo**

- `argon2@0.5.3` — MIT OR Apache-2.0
- `axum-server@0.7.3` — MIT
- `axum@0.8.9` — MIT
- `calamine@0.41.0` — MIT
- `ed25519-dalek@2.2.0` — BSD-3-Clause
- `keyring@3.6.3` — MIT OR Apache-2.0
- `lettre@0.11.26` — MIT
- `log@0.4.35` — MIT OR Apache-2.0
- `open@5.4.5` — MIT
- `rand@0.8.8` — MIT OR Apache-2.0
- `rcgen@0.13.2` — MIT OR Apache-2.0
- `reqwest@0.12.28` — MIT OR Apache-2.0
- `rusqlite@0.44.0` — MIT
- `rust_xlsxwriter@0.107.0` — MIT OR Apache-2.0
- `serde@1.0.230` — MIT OR Apache-2.0
- `serde_json@1.0.157` — MIT OR Apache-2.0
- `sha2@0.10.9` — MIT OR Apache-2.0
- `sqlx@0.9.1` — MIT OR Apache-2.0
- `tauri-build@2.8.1` — Apache-2.0 OR MIT
- `tauri-plugin-dialog@2.9.0` — Apache-2.0 OR MIT
- `tauri-plugin-fs@2.8.0` — Apache-2.0 OR MIT
- `tauri-plugin-log@2.10.2` — Apache-2.0 OR MIT
- `tauri-plugin-opener@2.7.3` — Apache-2.0 OR MIT
- `tauri-plugin-shell@2.6.0` — Apache-2.0 OR MIT
- `tauri-plugin-single-instance@2.5.5` — Apache-2.0 OR MIT
- `tauri@2.13.1` — Apache-2.0 OR MIT
- `tempfile@3.27.0` — MIT OR Apache-2.0
- `tiberius@0.13.0` — MIT/Apache-2.0
- `tokio-util@0.7.20` — MIT
- `tokio@1.54.2` — MIT
- `zip@9.10.1` — MIT

**npm dev**

- `@fontsource-variable/inter@6.0.0` — OFL-1.1
- `@fontsource-variable/jetbrains-mono@6.0.0` — OFL-1.1
- `@fontsource-variable/merriweather@6.0.0` — OFL-1.1
- `@fontsource-variable/open-sans@6.0.0` — OFL-1.1
- `@fontsource-variable/plus-jakarta-sans@6.0.0` — OFL-1.1
- `@fontsource-variable/roboto@6.0.0` — OFL-1.1
- `@tailwindcss/vite@4.3.5` — MIT
- `@types/md5@2.3.6` — MIT
- `@types/node@22.20.8` — MIT
- `@types/qrcode@1.5.6` — MIT
- `@types/react-dom@18.3.7` — MIT
- `@types/react@18.3.33` — MIT
- `@vitejs/plugin-react@5.2.0` — MIT
- `bootstrap-icons@1.13.1` — MIT
- `bootstrap@5.3.8` — MIT
- `jsdom@31.3.0` — MIT
- `postcss@8.5.35` — MIT
- `tailwindcss@3.4.19` — MIT
- `tailwindcss@4.3.5` — MIT
- `typescript@5.8.3` — Apache-2.0
- `vite@6.4.6` — MIT
- `vitest@5.1.2` — MIT

**npm CLI**

- `@playwright/test@1.66.1` — Apache-2.0
- `@tauri-apps/cli@2.13.1` — Apache-2.0 OR MIT
- `@types/node@22.20.8` — MIT

### 5.2 License declarations including transitive dependencies

- `(Apache-2.0 OR MIT) AND BSD-3-Clause`
- `(MIT AND BSD-3-Clause)`
- `(MIT AND Zlib)`
- `(MIT OR Apache-2.0) AND Unicode-3.0`
- `(MIT OR GPL-3.0-or-later)`
- `(MPL-2.0 OR Apache-2.0)`
- `0BSD`
- `0BSD OR MIT OR Apache-2.0`
- `Apache-2.0`
- `Apache-2.0 / MIT`
- `Apache-2.0 AND ISC`
- `Apache-2.0 AND MIT`
- `Apache-2.0 OR BSL-1.0`
- `Apache-2.0 OR BSL-1.0 OR MIT`
- `Apache-2.0 OR ISC OR MIT`
- `Apache-2.0 OR MIT`
- `BSD-2-Clause`
- `BSD-2-Clause OR Apache-2.0 OR MIT`
- `BSD-3-Clause`
- `BSD-3-Clause AND MIT`
- `BSD-3-Clause/MIT`
- `BlueOak-1.0.0`
- `CC-BY-4.0`
- `CC0-1.0 OR MIT-0 OR Apache-2.0`
- `CDLA-Permissive-2.0`
- `ISC`
- `ISC AND (Apache-2.0 OR ISC)`
- `ISC AND (Apache-2.0 OR ISC) AND Apache-2.0 AND MIT AND BSD-3-Clause AND (Apache-2.0 OR ISC OR MIT) AND (Apache-2.0 OR ISC OR MIT-0)`
- `MIT`
- `MIT AND BSD-3-Clause`
- `MIT AND ISC`
- `MIT OR Apache-2.0`
- `MIT OR Apache-2.0 OR Zlib`
- `MIT OR SEE LICENSE IN FEEL-FREE.md`
- `MIT OR Zlib OR Apache-2.0`
- `MIT/Apache-2.0`
- `MPL-2.0`
- `OFL-1.1`
- `Unicode-3.0`
- `Unlicense OR MIT`
- `Unlicense/MIT`
- `Zlib`
- `Zlib OR Apache-2.0 OR MIT`
