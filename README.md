# 🚀 DB Studio Pro Desktop

Copyright 2026 EdinZubovic · [Apache License 2.0](LICENSE.txt) · [Urheberhinweis](NOTICE.txt) · [Drittanbieter](THIRD-PARTY-NOTICES.txt)

Die [deutschen](docs/PROJECT.de.md) und [englischen Projektinformationen](docs/PROJECT.en.md) erläutern die Lizenzierung generierter Anwendungen, die Architektur und die verwendeten Bibliotheken.

**Von der klassischen Access-Datenbank zur modernen Multi-Stack-App – als eigenständige, native Windows-Desktop-Anwendung.**  
DB Studio Pro Desktop ist eine modulare Rapid-Application-Development-Plattform (RAD) auf Basis von **React + TypeScript** und **Rust + Tauri v2**. Datenbanken, Formulare, Berichte, Abfragen und Workflows lassen sich visuell entwerfen, direkt lokal ausführen, an Online-Server anbinden oder als sauberer Quellcode exportieren – ohne separaten Bridge-Daemon und ohne Vendor Lock-in.

---

**Frontend-Farben und Offline-Dateien** — [Farben wählen, CSS anpassen und Paketquellen aktualisieren](docs/FRONTEND_ASSETS.md).

**Excel-Update für bestehende Exporte** — [SheetJS aktualisieren und die Installation prüfen](docs/EXCEL_UPDATE.md). Bereits ausgelieferte Anwendungen benötigen einen neuen Build.

## 🏗️ Architektur (100 % Native Tauri v2 Desktop-App)

Die frühere externe `bridge-app` wurde vollständig durch native Rust-Module in `src-tauri` abgelöst:

```
┌───────────────────────────────────────────┐
│        Frontend (frontend/ – React)       │
│  ER-Canvas · Formulare · QBE · Reports    │
│  Runner-Fenster · Export · Live-Sync UI   │
└─────────────────────┬─────────────────────┘
                      │ Tauri IPC (invoke / events)
┌─────────────────────▼─────────────────────┐
│       Rust Core (src-tauri/ – Tauri v2)   │
│  • projects/  Atomares .dbsp & Drag&Drop  │
│  • db/        SQLite, Access, PG/MySQL/MS │
│  • runtimes/  Shared_Runtimes & Runner    │
│  • ops/       Git, Docker, FTP/SFTP, Build│
│  • network/   HTTP/AI, SMTP, LAN-Server   │
│  • system/    DPAPI-Secrets, Tray, Logger │
└───────────────────────────────────────────┘
```

---

## ✨ Zentrale Funktionen

### 1. 🗄️ Datenbank- & Schema-Studio + Multi-Format-Export
* **Visueller Schema-Designer:** Tabellen, Primär-/Fremdschlüssel, 1:1 / 1:n / n:m-Beziehungen, Indizes und Mock-Data-Generator.
* **Lokale `.dbsp`-Projektdateien:** Atomares Speichern (`*.tmp` + `fs::rename`), automatische Vorher-Backups vor `Strg + F5` und Schema-Importen, Single-Instance-Handling sowie direktes Öffnen per Doppelklick oder globalem Drag & Drop (`.dbsp`, `.accdb`, `.mdb`, `.sqlite` / `.db`).
* **Export über `Datei → Export`:**
  * **`.dbsp`** – komplettes DB-Studio-Projekt
  * **`.db` / `.sqlite`** – native binäre SQLite-Datenbank (typsicher über `rusqlite`)
  * **`schema.sql`** – SQL DDL + optionale `INSERT`-Daten (SQLite, PostgreSQL, MySQL, SQL Server)
  * **`.accdb` & `.mdb`** – Microsoft Access Export unter Windows (via ACE/Jet OLEDB & ADOX)

### 2. 🌐 Native Online-Datenbanken & Live-Modus
* **Integrierte Rust-Treiber:** Direkte Unterstützung für **PostgreSQL** & **MySQL/MariaDB** (`sqlx` mit `rustls`) sowie **MS SQL Server** (`tiberius`) – ohne externe ODBC-Treiber.
* **SSH-Tunnel & Sicherheit:** Optionaler SSH-Port-Forwarding-Tunnel, `Read-Only`-Modus, Bestätigungs-Guard vor destruktiven SQL-Befehlen (`DROP`, `TRUNCATE`, `ALTER`, `DELETE/UPDATE` ohne `WHERE`) und **Windows-DPAPI-Verschlüsselung** für gespeicherte Passwörter.
* **Direkt-Online-Umschalter:** In `ConnectionSettingsModal` und der Titelleiste lässt sich pro Projekt jederzeit zwischen **`LOKAL (.DBSP)`** und **`LIVE ONLINE`** umschalten (`TableView` lädt die Tabellen dann live vom Server).

### 3. ⚡ Shared Runtimes & Lokales Runner-Fenster (`F5` / `Strg + F5`)
* **Shared-Runtime-Pool (`Shared_Runtimes`):** Abhängigkeiten für React/Node/.NET werden einmalig zentral installiert und per Junction/Symlink in Zielprojekte eingebunden – kein erneutes Herunterladen bei jedem Build (inkl. OneDrive-Warnung & wählbarem Speicherort).
* **Eigenes Vorschau- & Runner-Fenster:** Progressbar, Live-Logs (klappen nach Start automatisch ein), Klartext-Fehlerbanner (z. B. bei `EADDRINUSE` mit direktem **„Port freigeben & neu starten“**), sowie **Stopp**- und **Neu starten**-Button.

### 4. 🛠️ DevOps, Git, Docker & FTP/SFTP-Deployment
* **Lokales Git & CI/CD:** `git init`, `clone`, `remote add/set-url origin`, `commit`, `pull`, `push`, GitHub/GitLab-Repository-Erstellung per API (PAT per Windows DPAPI gesichert) sowie CI/CD-Pipeline-Generator (`.github/workflows/ci-cd.yml` / `.gitlab-ci.yml`).
* **Docker & Packaging:** Docker-Compose-Presets (`sqlite-fullstack`, `postgres-fullstack`, `mysql-fullstack`, `api-only`), Tauri-Icon-Sync und Tauri-Build mit Live-Logs & Abbruch-Button.
* **FTP / FTPS / SFTP-Upload:** Gespeicherte Server-Profile (Passwörter DPAPI-verschlüsselt), automatische Build-Dateierkennung, Live-Upload-Fortschritt mit Abbruch und HTTP-Health-Check.

### 5. 🛡️ Diagnose, Stabilität & System-Integration
* **System-Diagnose (`Optionen`):** SDK-Scanner (`.NET SDK`, `Node.js`, `npm`, `PHP`, `Docker`, `Git`, `Rust`, `Cargo`, `Tauri CLI`) inkl. Online-Versionsabgleich & Update-Hinweis, Port-Blocker-Killer und Windows-Autostart-Toggle.
* **Crash- & Release-Diagnose:** Rust-Panic-Hook + rotierendes Logfile (`DB Studio Pro/logs/app.log`) mit direktem „Log-Ordner öffnen“ und „App-Log anzeigen“.
* **Plugin- / Add-In-System (`Datei → Optionen → Add-Ins & Plugins`):** Flexible Menüband-Buttons, abbrechbare Event-Hooks (`cancelable`), gesandboxter `plugin_view`, `%APPDATA%`-Persistenz sowie SHA-256/Ed25519-Manifest-Prüfung.
* **Native Rust-Performance-Engines & Hintergrundbetrieb:** Streaming-CSV/SQL-Import & -Export, natives Excel (`.xlsx`/`.xls` via `calamine` & `rust_xlsxwriter`), Vektor-PDF (`export_native_vector_pdf`), direktes ZIP-Bundling (`write_zip_bundle`), Schema-Diff/3-Wege-Merge, Tokio-Hintergrund-Scheduler, System-Tray (`minimize_to_tray`) sowie pixelgetreue HTML-Übernahme von MS-Access-Formularen.

---

## 📁 Verzeichnisstruktur

```text
DB Studio Desktop/
├── frontend/                 # React + TypeScript + Tailwind + Vite UI
│   ├── components/           # AppHeader, Ribbon, Modals, Settings
│   ├── features/             # Backstage, Tables, Forms, Queries, Reports, Runner, Sync
│   ├── services/             # Tauri IPC Wrapper (nativeDbService, localOpsService, ...)
│   └── stores/               # Zustand Stores (Project, UI, Config, Bridge)
├── src-tauri/                # Rust / Tauri v2 Backend
│   └── src/
│       ├── db/               # sqlite.rs, access_oledb.rs, excel_native.rs, streaming.rs, connections.rs, online_drivers.rs
│       ├── network/          # http_ai.rs, lan_server.rs, smtp.rs
│       ├── ops/              # backups.rs, ftp_deploy.rs, git.rs, packaging.rs, pdf_native.rs, process_manager.rs, scheduler.rs, zip_native.rs
│       ├── projects/         # commands.rs (atomares .dbsp), diff_merge.rs, paths.rs
│       ├── runtimes/         # cache.rs, deployer.rs, stacks.rs
│       ├── plugins.rs        # Add-Ins (%APPDATA%), Ed25519/SHA-256 Signatur, CLI-Sandbox
│       └── system/           # autostart.rs, files_secrets.rs (DPAPI), fs_watcher.rs, logger.rs, tray.rs, window_control.rs
├── docs/                     # Handbücher, API-Referenzen und Projektinformationen
├── LICENSE.txt               # Apache License 2.0
├── NOTICE.txt                # Urheberhinweis
└── THIRD-PARTY-NOTICES.txt   # Lizenztexte der Abhängigkeiten
```

---

## 💻 Lokale Entwicklung & Installer-Build

### Voraussetzungen
* **Node.js** >= 18.x & **npm**
* **Rust** (stable, MSVC-Toolchain auf Windows)
* **Visual Studio Build Tools** (Desktopentwicklung mit C++ für `link.exe`)

### Befehle
```bash
# 1. Tauri-CLI und Playwright im Stammverzeichnis installieren, danach das Frontend
npm ci
npm --prefix frontend ci

# 2. Frontend Produktions-Build erstellen
npm --prefix frontend run build

# 3. Rust-Backend prüfen
cargo check --manifest-path src-tauri/Cargo.toml

# 4. Desktop-App im Entwicklungsmodus starten
npm run tauri -- dev

# 5. Windows-Installer (.exe / .msi) bauen
npm run tauri -- build
```
