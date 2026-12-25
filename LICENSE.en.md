# DB Studio Pro – License, copyright and system architecture

**Copyright (c) 2026 EdinZubovic (original author and creator of the underlying work)**

All rights reserved subject to the open license terms below.

---

## 1. License terms and attribution

Any individual or legal entity may **use, copy, modify, merge, publish and distribute** DB Studio Pro, its source code, generated project templates and installation packages **free of charge**, subject to the following conditions.

1. **Preservation of copyright and attribution.** The name **EdinZubovic** as the original author and creator of the underlying work, together with this complete license and architecture notice, must remain visible in all copies, derivative works, forks and substantial portions of the software and in the documentation.
2. **Disclosure of changes.** Modifications and extensions must not be presented as the unmodified original work of EdinZubovic. Identify your changes and retain attribution to EdinZubovic for the underlying work.
3. **Use of generated projects.** Source code generated with DB Studio Pro, including backends, frontends, SQL scripts and desktop wrappers, may be used freely for private and commercial projects.

---

## 2. Disclaimer of warranty and liability

**THE SOFTWARE IS PROVIDED AS IS, WITHOUT ANY EXPRESS OR IMPLIED WARRANTY.**

This includes, without limitation, any implied warranty of merchantability, fitness for a particular purpose, freedom from errors or non-infringement of third-party rights.

**NO LIABILITY FOR COMPUTER DAMAGE, DATA LOSS OR CONSEQUENTIAL DAMAGES**

In no event shall the author (EdinZubovic) or contributors be liable for direct, indirect, incidental, special, exemplary or consequential damages, including but not limited to the following.

- Damage to computers, operating systems or installed development environments and SDKs.
- Data loss, corrupted databases or failed migrations.
- Interruptions caused by local processes, ports, builds or installers.
- Lost profits, business interruptions or security incidents in self-hosted or generated systems.

Use of the software, execution of generated scripts and applications and installation using the supplied installers are **entirely at the user's own risk**.

---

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
- Microsoft Access migration using the mdb-reader binary parser for .mdb and .accdb files, including tables, relationships, queries, forms and reports.

### 3.3 Integrated code generators

- **Backends.** .NET 10 / 11 ASP.NET Core Web API (EF Core, Swagger/OpenAPI, Quartz Scheduler, RBAC and Windows authentication), Node.js / Express, PHP 8 / Laravel and Python / FastAPI.
- **Web frontends.** React with Vite, Angular 19 standalone with signals, Vue 3 with Vite and Pinia, Blazor with Bootstrap 5 WASM and MudBlazor with Material Design WASM.
- **Desktop and mobile.** .NET MAUI with Blazor Hybrid, .NET MAUI Native with XAML, Tauri v2 desktop apps and Electron.
- **CMS, cloud and regional formats.** WordPress plugins, ACF and Gutenberg, Strapi v5, Directus 10, Nextcloud apps, Docker Compose, CI/CD pipelines and electronic invoicing formats including ZUGFeRD, XRechnung and Swiss QR.

---

## 4. Operating systems and platform notes

- The supplied WiX MSI package targets Windows x64. Tauri, Rust and React also support building the source for macOS (.dmg / .app) and Linux (.deb / .AppImage). Windows-specific functions include winget updates, shared runtime junctions, Windows Active Directory user detection and MSI packaging. Support on Linux and macOS is limited or has not been tested natively.
- Generated .NET 10 / 11 APIs, Blazor, MudBlazor, Node.js / Express, PHP / Laravel, Python / FastAPI, React, Angular, Vue and Tauri projects can run on Windows, macOS and Linux.
- .NET MAUI and MAUI Native use platform-specific target frameworks in generated .csproj files for Windows desktop on Windows and macOS, iOS and Android on appropriate build hosts.

---

## 5. Third-party software and license inventory

Sections 1 and 2 apply to DB Studio Pro's own components. Third-party software remains subject to its respective owners' license terms. Generated projects may also contain separately licensed libraries.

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
- `i18next@23.10.0` — MIT
- `immer@10.0.3` — MIT
- `jsbarcode@3.12.3` — MIT
- `jspdf-autotable@3.8.1` — MIT
- `jspdf@2.5.1` — MIT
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

- `axum-server@0.7.3` — MIT
- `axum@0.8.9` — MIT
- `calamine@0.26.1` — MIT
- `ed25519-dalek@2.2.0` — BSD-3-Clause
- `lettre@0.11.26` — MIT
- `log@0.4.35` — MIT OR Apache-2.0
- `open@5.4.5` — MIT
- `rand@0.8.8` — MIT OR Apache-2.0
- `rcgen@0.13.2` — MIT OR Apache-2.0
- `reqwest@0.12.28` — MIT OR Apache-2.0
- `rusqlite@0.32.1` — MIT
- `rust_xlsxwriter@0.79.4` — MIT OR Apache-2.0
- `serde@1.0.230` — MIT OR Apache-2.0
- `serde_json@1.0.157` — MIT OR Apache-2.0
- `sha2@0.10.9` — MIT OR Apache-2.0
- `sqlx@0.8.6` — MIT OR Apache-2.0
- `tauri-build@2.8.1` — Apache-2.0 OR MIT
- `tauri-plugin-dialog@2.9.0` — Apache-2.0 OR MIT
- `tauri-plugin-fs@2.8.0` — Apache-2.0 OR MIT
- `tauri-plugin-log@2.10.2` — Apache-2.0 OR MIT
- `tauri-plugin-opener@2.7.3` — Apache-2.0 OR MIT
- `tauri-plugin-shell@2.6.0` — Apache-2.0 OR MIT
- `tauri-plugin-single-instance@2.5.5` — Apache-2.0 OR MIT
- `tauri@2.13.1` — Apache-2.0 OR MIT
- `tempfile@3.27.0` — MIT OR Apache-2.0
- `tiberius@0.12.3` — MIT/Apache-2.0
- `tokio-util@0.7.20` — MIT
- `tokio@1.54.2` — MIT
- `zip@2.2.2` — MIT

**npm dev**

- `@tailwindcss/vite@4.3.5` — MIT
- `@types/md5@2.3.6` — MIT
- `@types/node@22.20.8` — MIT
- `@types/qrcode@1.5.6` — MIT
- `@types/react-dom@18.3.7` — MIT
- `@types/react@18.3.33` — MIT
- `@vitejs/plugin-react@5.2.0` — MIT
- `jsdom@31.3.0` — MIT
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
- `(MIT OR Apache-2.0)`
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
- `Unicode-3.0`
- `Unlicense OR MIT`
- `Unlicense/MIT`
- `Zlib`
- `Zlib OR Apache-2.0 OR MIT`
