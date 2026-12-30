# Install and build DB Studio Pro

[Deutsch](INSTALLATION.md) · **English**

[Project overview](../README.md) · [Frontend](#2-install-and-build-the-frontend) · [Backend](#3-install-and-check-the-rust-backend) · [Desktop app](#4-run-or-build-the-desktop-app) · [Demo](#generate-the-club-demo)

This guide builds **DB Studio itself** from source. Vite builds the web interface. Tauri combines it with the Rust core in a desktop application. Generated web apps and APIs have their own installation steps. The last section walks through a runnable example.

## 1. Prepare the tools

The locally verified workflow uses **Windows x64 and PowerShell**. See [Linux and macOS](#linux-and-macos) for other host systems. The [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) describe platform-specific setup. Restart your terminal after installing the tools.

| Tool | Purpose |
| --- | --- |
| Git | Clone the repository. Skip this step if you already have the source archive. |
| Node.js 24 and npm | Matches the [Windows workflow](../.github/workflows/desktop.yml). The local check used Node.js 26.15.1 and npm 11.6.2. |
| Visual Studio Build Tools with **Desktop development with C++** | MSVC for x64, the linker and the Windows SDK for native compilation |
| Rust via rustup, Cargo and **stable-x86_64-pc-windows-msvc** | [Cargo.toml](../src-tauri/Cargo.toml) requires Rust 1.94 or newer and uses edition 2024. The local check used Rust 1.100.1. |
| Microsoft Edge WebView2 Runtime | Renders the Windows desktop UI |
| PowerShell 7 (`pwsh`) | Required by the custom MSI script. Also suitable for the commands below. |

On a first build, allow access to the npm package sources, the SheetJS archive and the Rust package sources. Bundled fonts and stylesheets are available at runtime. Building from an empty package cache requires acquiring the dependencies first.

```powershell
git --version
node --version
npm --version
rustup show active-toolchain
rustc --version
cargo --version
```

If necessary, run `rustup toolchain install stable-x86_64-pc-windows-msvc` and then `rustup override set stable-x86_64-pc-windows-msvc` from the cloned project folder to select the Windows toolchain.

```powershell
git clone https://github.com/ZuEdin/DB-Studio-Desktop.git
Set-Location DB-Studio-Desktop
```

If you already have a checkout, open the folder containing `package.json`, `frontend` and `src-tauri`. Run subsequent commands from this repository root unless instructed otherwise. Resolve errors before continuing.

## 2. Install and build the frontend

There are two npm projects. Install both, including development dependencies. Each `npm ci` replaces its local `node_modules` with the versions specified by the corresponding lockfile.

```powershell
npm ci
npm --prefix frontend ci
npm run lint
npm test
npm run build
Test-Path frontend/dist/index.html
```

The final command should print `True`. The `lint` script runs TypeScript checks. Some integration tests require the demo files created below and are skipped in a default run.

| Packages | Source and purpose |
| --- | --- |
| `@tauri-apps/cli`, `@playwright/test`, `@types/node` | [Root manifest](../package.json) and [lockfile](../package-lock.json) for desktop commands and browser tests |
| React, React DOM, TypeScript, Vite, `@vitejs/plugin-react`, Zustand, i18next and Tauri APIs | [Frontend manifest](../frontend/package.json) and [lockfile](../frontend/package-lock.json) for the UI and desktop integration |
| Tailwind 4 with `@tailwindcss/vite`, Tailwind 3 aliased as `tailwindcss-v3`, PostCSS, Bootstrap, Bootstrap Icons and six Fontsource packages | Studio UI and local generator assets |
| `xlsx`, `mdb-reader`, `sql.js`, `jspdf`, `jszip` and related libraries | Import, local data processing and export. See the frontend manifest for the complete list. |

npm installs these groups together. You can use the project’s local Vite, Tauri and Tailwind tools. If a download URL changes, follow the [package source and offline asset guide](FRONTEND_ASSETS.en.md).

For a browser preview, run `npm run dev` and open [localhost:5173](http://localhost:5173). Desktop features require the Tauri window. Stop the preview with **Ctrl+C** before Tauri launches its own Vite process.

## 3. Install and check the Rust backend

Cargo resolves the dependencies in [Cargo.toml](../src-tauri/Cargo.toml) and [Cargo.lock](../src-tauri/Cargo.lock). Studio’s native backend runs inside the desktop application.

```powershell
cargo fetch --manifest-path src-tauri/Cargo.toml --locked
cargo check --manifest-path src-tauri/Cargo.toml --locked
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
```

| Component | Rust dependencies |
| --- | --- |
| Desktop and build | `tauri`, `tauri-build`, plugins for dialogs, file access, shell commands, logging, opening files and single-instance handling |
| Database access | `rusqlite` with bundled SQLite, `sqlx` and `tiberius` |
| Data formats | `serde`, `serde_json`, `calamine`, `rust_xlsxwriter`, `zip` |
| Networking and asynchronous tasks | Includes `tokio`, `axum` and `reqwest` |

The local example uses embedded SQLite. Connecting to an external database requires a reachable server and credentials when you use that connection.

## 4. Run or build the desktop app

Choose one command. The [Tauri configuration](../src-tauri/tauri.conf.json) launches Vite for development and rebuilds the frontend for desktop builds.

| Goal | Command |
| --- | --- |
| Open a development window with Vite | `npm run tauri -- dev` |
| Build a debug executable without packaging | `npm run tauri -- build --debug --no-bundle` |
| Build a release executable as in CI | `npm run tauri -- build --no-bundle` |
| Generate the Windows installer with license inventory and MSI post-processing | `npm run build:msi` |

The debug build was verified locally. Tauri prints the executable path when it finishes. If you have a custom Cargo target directory, locate the debug binary with these commands.

```powershell
$meta = cargo metadata --manifest-path src-tauri/Cargo.toml --no-deps --format-version 1 | ConvertFrom-Json
Join-Path $meta.target_directory 'debug/app.exe'
```

The MSI build also uses Tauri’s WiX tools, `pwsh` and Windows Installer. The first packaging run may require additional downloads. The [packaging script](../scripts/package-msi.ps1) writes `dist/DB-Studio-Pro-<version>-x64.msi`. The debug build does not verify MSI installation or removal.

**First check.** Create an empty SQLite project, add a table with a text field and save a sample record. Save the project as a `.dbsp` file, reopen it and compare the text.

## Linux and macOS

These instructions cover the cross-platform source tree. Native compilation and desktop integration on these hosts were not tested in this run. Consult the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS and distribution.

- **macOS** desktop development requires the Xcode Command Line Tools. Install them with `xcode-select --install` if needed.
- **Debian and Ubuntu** need WebKitGTK 4.1, a C/C++ toolchain and system integration libraries. The following packages follow Tauri’s guidance.

```bash
sudo apt update
sudo apt install build-essential libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev curl wget file
```

On either platform, install Git, Node.js with npm and Rust via rustup for the current host. In an existing checkout, start with `npm ci` from the repository root.

```bash
git clone https://github.com/ZuEdin/DB-Studio-Desktop.git
cd DB-Studio-Desktop
npm ci
npm --prefix frontend ci
npm run lint
npm test
npm run build
cargo check --manifest-path src-tauri/Cargo.toml --locked
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
npm run tauri -- build --debug --no-bundle
```

Use `npm run tauri -- dev` for development. The browser Access importer works independently of Windows OLEDB. Native ACE/Jet access and MSI packaging are Windows-specific.

## 5. Optional features and generated applications

| Target | Additional requirements |
| --- | --- |
| Browser end-to-end tests | Run `npx playwright install chromium` once, then `npm run test:e2e`. See the [CI workflow](../.github/workflows/desktop.yml) for the full demo environment. |
| Native Access integration on Windows | Windows PowerShell and a compatible ACE/Jet OLEDB provider for the file format and process architecture. Native export also uses ADOX. [Implementation](../src-tauri/src/db/access_oledb/mod.rs) |
| Generated React or Vue frontend | Open the exported folder containing its own `package.json`. Use `npm ci` with a lockfile or `npm install` without one. Run `npm run build` and use `npm run dev` for local development. Check the generated `start` script for Angular. |
| Generated APIs | Python and pip for the demo below. Other templates may need Node.js and npm, a matching .NET SDK, or PHP and Composer. Use the versions specified in the export. |

For a separate frontend and API, check the frontend build first, then set up the API. Start the API and confirm the frontend’s base URL and port before loading data. The React export uses `VITE_API_URL`. Restart the development server or rebuild after editing it.

## Generate the club demo

This example uses synthetic data and follows the project’s CI workflow. It generates a **Python API backed by SQLite**, an Excel workbook and a Studio project. Open `Club.dbsp` in Studio for the graphical view.

Use a new PowerShell session in the repository root. Each run creates a dedicated folder.

```powershell
$demo = Join-Path (Get-Location) ("club-" + [guid]::NewGuid().ToString("N") + ".local")
$env:CLUB_EXPORT = $demo
try {
    npm --prefix frontend run test -- tests/club.test.ts
    if ($LASTEXITCODE) { throw 'Excel import failed' }
    cargo test --manifest-path src-tauri/Cargo.toml --locked --lib club_excel_sqlite_restore -- --ignored
    if ($LASTEXITCODE) { throw 'SQLite restore failed' }
    $env:CLUB_RESTORED = $demo
    npm --prefix frontend run test -- tests/club.test.ts
    if ($LASTEXITCODE) { throw 'API export failed' }
} finally {
    Remove-Item Env:CLUB_EXPORT, Env:CLUB_RESTORED -ErrorAction SilentlyContinue
}
Set-Location (Join-Path $demo 'standalone')
```

The demo uses Python 3.12. The generated `requirements.txt` lists FastAPI, Uvicorn, Pydantic, pydantic-settings, SQLAlchemy with asyncio and aiosqlite. Install `httpx` for the test client as well.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx
.\.venv\Scripts\python.exe verify_club.py
```

Success prints `Club API OK: 2 members, 3 dues, 7075 cents. Views and restart verified.` See the [club demo](Vereinsdemo.en.md) for the local server and queries. The demo has no authentication and is intended for local use with sample data.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Missing `package.json` or unknown npm script | Return to the repository root and check both npm installations. |
| `npm ci` reports a mismatch | Use a matching manifest and lockfile. For intentional changes, [refresh the package sources](FRONTEND_ASSETS.en.md). |
| Missing `link.exe` or Windows libraries | Check the Visual Studio C++ workload, MSVC and Windows SDK. |
| Missing `frontend/dist` | Run `npm run build` from the root and address the first Vite error. |
| Port 5173 is busy | Stop any existing Studio Vite process in its terminal. |
| Browser cannot invoke a desktop command | Open the desktop window with `npm run tauri -- dev`. |
