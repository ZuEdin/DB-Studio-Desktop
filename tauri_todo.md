# DB Studio Pro – Tauri Desktop Roadmap & ToDo

Dieses Dokument fasst den aktuellen Stand der Tauri-v2-Desktop-Integration sowie die nächsten Schritte zur schrittweisen Migration der `server.ts`-Schnittstellen auf native Rust-IPC-Commands zusammen.

---

## ✅ Bereits umgesetzt

### 1. Projektstruktur & Tauri v2 Setup
- [x] Frontend-Dateien in `frontend/` verschoben (`frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`)
- [x] Rust Tauri v2 (`src-tauri/`) eingerichtet inkl. Plugins: `dialog`, `fs`, `opener`, `shell`, `log`
- [x] Eigenes App-Icon (`src-tauri/app-icon.png`) erstellt und komplette Icon-Suite (`icon.ico`, `icon.icns`, PNGs) generiert
- [x] IPC-Brücke (`frontend/services/tauriIpc.ts`) mit automatischer Erkennung (`isTauriRuntime()`) und `server.ts`-Fallback

### 2. Native `.dbsp`-Dateiverwaltung auf dem PC
- [x] Lokale Projektspeicherung unter `Dokumente\DB Studio Pro\Projects\<Projektname>.dbsp` statt Browser-IndexedDB (`src-tauri/src/lib.rs`, `frontend/services/storageService.ts`)
- [x] Automatisches Umbenennen/Aufräumen der `.dbsp`-Datei bei Änderung des Datenbanknamens in der Titelleiste
- [x] Dateityp-Verknüpfung (`.dbsp`) in `src-tauri/tauri.conf.json` (`fileAssociations`)
- [x] Direktes Öffnen per Doppelklick ohne Zwischenschritte (`take_pending_open_file` + Auto-Load in `frontend/App.tsx`)
- [x] `.accdb` / `.mdb`-Import über „Öffnen → Durchsuchen“ direkt als `.dbsp` auf dem PC sichern

### 3. Zentrale Shared Runtimes & Lokale Ausführung
- [x] Zentraler Cache-Store unter `Dokumente\DB Studio Pro\Shared_Runtimes\` (`src-tauri/src/shared_runtimes.rs`) für `react-vite`, `node-express`, `tauri-desktop`, `dotnet-ef` und `cms-templates`
- [x] Windows-Directory-Junctions (`mklink /J`) statt tausender doppelter `node_modules`-Downloads
- [x] UI-Verwaltung („Einrichten“, „Update“, „Leeren“) unter **Datei → Optionen** (`SharedRuntimesPanel.tsx`)
- [x] Ribbon-Button **Auf PC ausführen** (`Lokal bereit (Tauri)`) mit dauerhaft pro `.dbsp`-Projekt gespeichertem Zielordner (`backendConfig.localDeployDir`)
- [x] Automatisches Starten des generierten Projekts inkl. eigenem nativen Tauri-Vorschaufenster (`open_runner_window`)

---

## 📋 Nächste Schritte (sortiert nach Aufwand)

### 🟢 Geringer Aufwand (Quick Wins)
- [x] **Automatische lokale Backups (`backupRouter` in `mailerRoutes.ts`)**
  - Konfigurierbarer Backup-Zielordner (Standard: `Dokumente\DB Studio Pro\Backups\`, optional NAS/OneDrive)
  - `.dbsp`-Snapshots mit automatischer Rotation (standardmäßig letzte 10 Stände behalten) via `create_local_backup` & `list_local_backups`
- [x] **Lokales Git via Rust (`gitRoutes.ts` ersetzen)**
  - IPC-Commands: `local_git_init`, `local_git_status`, `local_git_commit`, `local_git_branches`, `local_git_pull`, `local_git_push` (über installiertes `git`-CLI)
  - Direktes Ausführen im konfigurierten `localDeployDir` (Nutzung lokaler SSH-Keys & Windows Credential Manager)
  - UI-Panel unter **Datei → Optionen** (`LocalGitBackupPanel.tsx`)
- [x] **1-Klick Packaging & Docker Desktop**
  - Direktes Auslösen von `docker compose up -d` / `down` / `ps` (`run_docker_compose`) im `localDeployDir`
  - Direktes Bauen von `.exe` / `.msi`-Installern (`build_local_tauri_app`) für generierte Desktop-Apps
- [x] **Produktions-Build & Windows-Installer testen**
  - `npm run tauri build` erfolgreich durchgelaufen (`DB Studio Pro_2.5.0_x64_en-US.msi` & `DB Studio Pro_2.5.0_x64-setup.exe` inkl. `.dbsp`-Dateiverknüpfung erzeugt)

### 🟡 Mittlerer Aufwand
- [x] **Prozess-, Port- & Log-Verwaltung (`deployRoutes.ts` ersetzen)**
  - PID-Tracking gestarteter Runner (`npm run dev`, `dotnet run`) in Rust-State (`ProcessRegistry` in `src-tauri/src/process_manager.rs`)
  - IPC-Commands: `stop_local_runner`, `list_running_processes`, `check_port_in_use`
  - Live-Streaming von `stdout` / `stderr` per Tauri-Event (`runner-log`) direkt in `useBridgeStore` & Anzeige/Stop-Steuerung in `LocalGitBackupPanel.tsx`
  - Sauberes Beenden laufender Child-Prozesse (`taskkill /T /F`) beim Schließen der App (`RunEvent::Exit`)
- [x] **Restliche `server.ts`-Routen prüfen & migrieren**
  - `useAuthStore.ts` fängt fehlenden Express-Server im Offline-Desktop sauber ab (kein Login-Blocker)
  - `getApiUrl()` & `storageService.ts` routen im Tauri-Produktionsbuild sauber auf `http://localhost:3000/api/*` für optionale Sidecar-Routen (`reportRoutes`, `aiRoutes`, `webhookRoutes`, `mailerRoutes`)

### 🔴 Hoher Aufwand
- [x] **Echte lokale SQLite-Dateien & DB-Treiber (`dbRoutes.ts` ablösen)**
  - Direktes Lesen/Schreiben von `.sqlite` / `.db`-Dateien auf der Festplatte über Rust (`rusqlite` mit `bundled`-SQLite3 in `src-tauri/src/native_db.rs`)
  - IPC-Commands: `sqlite_inspect_file`, `sqlite_execute_query` & Frontend-Service (`frontend/services/nativeDbService.ts`)
- [x] **Native Windows MS Access Integration & „Öffnen mit“ (`accessRoutes.ts`)**
  - Nativer Zugriff auf installierte Microsoft ACE/Jet OLEDB-Treiber via `access_inspect_native_oledb` (für große oder passwortgeschützte `.accdb`/`.mdb`-Dateien)
  - Dateiverknüpfung für `.accdb` und `.mdb` in `src-tauri/tauri.conf.json` (Windows „Öffnen mit → DB Studio Pro“)
  - Automatisches Öffnen des MS Access Migrationsassistenten beim Rechtsklick/Doppelklick (inkl. Single-Instance-Unterstützung via `take_pending_access_file` & Event `open-access-file` in `frontend/App.tsx`)

---

## 🚀 Phase 2: IDE-Komfort, Desktop-UX & Profi-Features (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **`F5` / `Strg + F5` & „Projektordner säubern“**
  - `F5`: Generieren, per `Shared_Runtimes` verlinken & im eigenen Tauri-Runner-Fenster starten/fokussieren (`useGlobalShortcuts.ts`)
  - `Strg + F5`: Laufenden Runner stoppen, Projekt-Zielordner säubern (`.git` und `.env` behalten, Altlasten entfernen via `clean_local_deploy_dir`), neu generieren & starten
  - Eigene Buttons „Clean Rebuild & Start (Strg+F5)“, „Projektordner säubern“ & „Zielordner im Explorer öffnen“ im Dropdown von **Auf PC ausführen** (`CloudBridgeGroups.tsx`) + Shortcut-Einträge in `OptionenTab.tsx` & `StatusBar.tsx`
- [x] **Runner-Indikator in der Statusleiste (`StatusBar.tsx`)**
  - Live-Badge `Runner aktiv · Port …` mit Klick zum Öffnen der Live-Konsole und direktem Stop-Button
- [x] **Schutz beim Schließen (`CloseRequested`)**
  - Rückfrage & optionales Speichern der `.dbsp`-Datei bei ungespeicherten Änderungen in `frontend/App.tsx`
- [x] **„Im Explorer anzeigen“ für `.dbsp` & Zielordner**
  - IPC-Command `reveal_in_explorer` in `src-tauri/src/local_ops.rs` + Ribbon-Aktion `reveal_deploy_dir`

### 🟡 Mittlerer Aufwand
- [x] **Nativer Berichtsdruck & PDF-Speicherdialog**
  - IPC-Command `save_native_file_bytes` (`src-tauri/src/desktop_features.rs`) & `savePdfWithNativeDialog` (`frontend/services/nativeDesktopService.ts`) zum Speichern & automatischen Öffnen im Windows-PDF-Viewer
- [x] **Nativer E-Mail-/SMTP-Versand in Rust (`mailerRoutes.ts` ablösen)**
  - IPC-Command `send_local_smtp_email` via `lettre` (`tokio1-rustls-tls`) in `src-tauri/src/desktop_features.rs` + direkter Offline-Fallback in `SmtpSettings.tsx`
- [x] **System-Tray-Modus für laufende lokale Apps**
  - `TrayIconBuilder` (`tray-icon` Feature) in `src-tauri/src/lib.rs` mit Menü („DB Studio Pro öffnen“, „In Tray minimieren“, „Beenden“ inkl. sauberem Stopp aller Runner)

### 🔴 Hoher Aufwand
- [x] **Direkte `.sqlite`-Live-Persistenz pro `.dbsp`-Projekt**
  - IPC-Commands `sqlite_sync_project_tables` & `sqlite_query_project_page` (`src-tauri/src/native_db.rs`, `frontend/services/nativeDbService.ts`) für begleitende `<Name>.sqlite`-Dateien und paginiertes Lesen direkt von Festplatte
  - 1-Klick-Sync-Button in `LocalGitBackupPanel.tsx`
- [x] **Eingebetteter LAN-Team-Server in Rust (`axum` / WebSocket)**
  - Eingebetteter `axum`-HTTP-Server (`src-tauri/src/lan_server.rs`) mit `start_lan_team_server`, `stop_lan_team_server` & `get_lan_server_status` (`/api/health`, `GET/POST /api/project`)
  - LAN-IP-Erkennung, Live-Event `lan-project-updated`, sauberes Beenden bei `RunEvent::Exit` & UI-Steuerung in `LocalGitBackupPanel.tsx` (`frontend/services/lanServerService.ts`)

---

## 📦 Phase 3: 100 % Standalone & Offline-Reife (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **100 % Offline-Assets (CDNs aus `frontend/index.html` entfernen)**
  - `sql-wasm.js` & `sql-wasm.wasm` lokal nach `frontend/public/sqljs/` kopiert und in `frontend/index.html` & `frontend/services/sqlEngine.ts` lokal eingebunden
  - `https://cdn.tailwindcss.com` durch `@tailwindcss/vite` (`tailwindcss` v4) ersetzt (`frontend/vite.config.ts`, `frontend/index.css`)
- [x] **Standalone „Access-Runtime-Modus“ (`--runtime` / Startformular)**
  - `runtimeMode` & `startFormId` in `BackendConfig` + IPC-Command `is_runtime_mode_requested` (`--runtime` CLI-Flag)
  - Endanwender-Ansicht ohne Designer-Ribbon/Sidebar in `frontend/App.tsx` (mit „Designer öffnen“-Button) & Konfiguration in `LocalGitBackupPanel.tsx`

### 🟡 Mittlerer Aufwand
- [x] **Webhooks & KI-Calls nativ in Rust (`reqwest`)**
  - `execute_native_http_request` & `call_gemini_native` in `src-tauri/src/desktop_features.rs` (kein Browser-CORS, kein Express-Server nötig)
  - Lokale Secret-/API-Key-Verwaltung (`save_secure_secret`, `load_secure_secret` in AppData `dbstudio_secrets.json`) & Frontend-Service (`frontend/services/nativeDesktopService.ts`)
- [x] **Update-Check (`check_app_update`)**
  - Native Versionsprüfung gegen ein `latest.json`-Manifest über `reqwest` in `desktop_features.rs` & `nativeDesktopService.ts` (ohne Signatur-Zwang beim Build)

### 🔴 Hoher Aufwand
- [x] **`server.ts` vollständig ersetzen oder als Tauri-Sidecar (`externalBin`) bündeln**
  - Eingebetteter Express-Sidecar-Manager (`src-tauri/src/sidecar.rs` mit `start_express_sidecar`, `stop_express_sidecar`, `get_sidecar_status` + `RunEvent::Exit` Cleanup) für optionale externe DB-Treiber (`dist/server.cjs` via `npm run build:server`), während alle Hauptfunktionen nativ in Rust laufen
- [x] **Code-Signing für Windows-Installer (`.exe` / `.msi`)**
  - Fertiges PowerShell-Signatur-Skript `scripts/sign-release.ps1` (SHA256 + RFC3161-Timestamp via `signtool.exe` für `app.exe`, `.msi` & `-setup.exe` per `.pfx` oder Zertifikat-Thumbprint)

---

## ✨ Phase 4: Usability & Feinschliff (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **Runner-Konsole automatisch einklappen (`RunnerWindowView.tsx`)**
  - Bei `100 %` (`ready === true`) Konsole nach ~1,5 s automatisch einklappen, damit die App sofort vollen Platz hat (per Button jederzeit wieder aufklappbar)
- [x] **Klartext-Fehlerbanner im Runner-Fenster**
  - Typische Fehler in `stderr` (`EADDRINUSE`, fehlendes `npm`/`dotnet`, fehlgeschlagene Imports) erkennen und verständliche Lösungshinweise anzeigen
- [x] **OneDrive-Warnung für `localDeployDir`**
  - Beim Auswählen des Bereitstellungsordners warnen, falls der Pfad in OneDrive liegt (vermeidet File-Locking beim Build)
- [x] **Speicher-Status-Badge in der Titelleiste (`AppHeader.tsx`)**
  - Dezentes Badge `Gespeichert` vs. `Ungespeichert · Strg+S` neben dem Datenbanknamen
- [x] **„Im Explorer anzeigen“ in „Zuletzt verwendet“ (`RecentProjectRow.tsx`)**
  - Direktes Ordner-Icon an jeder `.dbsp`-Zeile auf der Startseite zum Öffnen des Speicherorts

### 🟡 Mittlerer Aufwand
- [x] **„Neu starten“-Button direkt im Runner-Fenster**
  - Laufenden Server stoppen und im selben Fenster sauber neu starten, ohne ins Hauptfenster wechseln zu müssen
- [x] **Globales Drag & Drop auf das gesamte Programmfenster**
  - `.dbsp`, `.accdb`, `.mdb` oder `.sqlite` aus dem Windows Explorer überall ins Fenster ziehen → öffnet/importiert sofort
- [x] **Git-Remote-URL nachträglich setzen (`git remote add/set-url origin`)**
  - Eingabefeld in `VersionControlView.tsx` & `LocalGitBackupPanel.tsx` für Projekte, die lokal mit `git init` gestartet wurden
- [x] **Automatisches Vorher-Backup vor `Strg + F5` & Schema-Importen**
  - Erstellt vor destruktiven/größeren Aktionen automatisch einen `.dbsp`-Snapshot im Backup-Ordner

---

## 🌉 Phase 5: Verbleibende Bridge-App-Funktionen (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **System-Diagnose / SDK-Scanner (`get_environment_health`)**
  - Prüft lokal installierte Tools & Versionen (`.NET SDKs`, `Node.js`, `npm`, `Docker`, `Git`, `Rust`) und zeigt sie übersichtlich in `OptionenTab.tsx` an
- [x] **Port-Blocker gezielt beenden (`kill_port_process`)**
  - Ermittelt den Prozess auf einem belegten Port (`netstat`/`taskkill`) und erlaubt das Freigeben direkt per Button (z. B. aus dem Runner-Fehlerbanner oder den Optionen)
- [x] **Windows-Autostart-Toggle**
  - Option „Mit Windows starten“ in `OptionenTab.tsx` (Registry / `tauri-plugin-autostart`) passend zum vorhandenen Tray-Icon (`tray.rs`)

### 🟡 Mittlerer Aufwand
- [x] **Docker-Compose-Presets & -Generator**
  - Vorlagen-Auswahl (SQLite/Postgres/MySQL + API + Frontend) und automatisches Erzeugen der `docker-compose.yml` im `localDeployDir` vor `docker compose up`
- [x] **Tauri-Icon-Sync für exportierte Projekte**
  - Synchronisiert gewählte App-Icons automatisch in `src-tauri/icons` des Zielprojekts
- [x] **CI/CD-Pipeline-Generator & Remote-Repo-Erstellung**
  - Neues Repository per API auf GitHub/GitLab anlegen und `.github/workflows/*.yml` bzw. `.gitlab-ci.yml` im Zielordner generieren

### 🔴 Hoher Aufwand
- [x] **FTP / SFTP-Upload & Deployment-Profile**
  - Gespeicherte Deployment-Profile (Host, Port, Pfad, Health-Check-URL), Verbindungstest, Dateierkennung im Build-Ordner und direkter Upload per FTP/SFTP auf Webhosting-Server

---

## 🛡️ Phase 6: Rust-Stabilität & Datensicherheit (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **Atomares Speichern für `.dbsp`-Dateien (`projects/commands.rs`)**
  - Erst in `*.dbsp.tmp` schreiben + `sync_all()`, danach per `fs::rename` atomar ersetzen (verhindert korrupte Projektdateien bei Abstürzen)
- [x] **Typsicheres SQLite-Binding (`db/sqlite.rs`)**
  - Native `rusqlite::types::Value`-Bindung (`Null`, `Integer`, `Real`, `Text`) statt pauschaler String-Konvertierung bei `sqlite_sync_project_tables` & `sqlite_export_to_file`
- [x] **Tauri-HTTP-Fallback für externe Template-Hubs (`externalTemplateService.ts`)**
  - In `fetchRemoteJson` bei Tauri-Runtime direkt `execute_native_http_request` statt `/api/backend-apis/proxy-fetch` verwenden (CORS-frei ohne Express)

### 🟡 Mittlerer Aufwand
- [x] **Natives Logfile & Panic-Hook für Release-Diagnose (`lib.rs`)**
  - `std::panic::set_hook` + rotierendes Logfile unter `DB Studio Pro/logs/app.log` mit Button „Log-Ordner öffnen“ in `OptionenTab.tsx`
- [x] **Live-Fortschritt & Abbruch für lange Tasks (`Tauri Build`, `FTP Upload`)**
  - Asynchrone Ausführung mit Live-Events (`upload-progress`, `build-log`) und Abbruch-Button in der UI

### 🔴 Hoher Aufwand
- [x] **Verschlüsselung gespeicherter Passwörter & Tokens (Windows DPAPI)**
  - FTP-Passwörter in `deploy_profiles.json` und Git-PATs über Windows DPAPI (`CryptProtectData` / `CryptUnprotectData`) benutzergebunden verschlüsseln

---

## 🌐 Phase 7: Native Online-Datenbank-Treiber (MySQL, PostgreSQL, MS SQL) (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **Gespeicherte DB-Verbindungsprofile mit DPAPI-Schutz (`db/connections.rs`)**
  - CRUD für Server-Profile (`postgres`, `mysql`, `mssql`) inkl. Host, Port, Datenbank, Benutzer, DPAPI-verschlüsseltem Passwort, SSL-Modus und `readOnly`-Flag
- [x] **SQL-Sicherheits-Guard (Read-Only & Destruktiv-Schutz)**
  - Blockiert schreibende/destruktive Queries im Read-Only-Modus und verlangt Bestätigung bei `DROP`, `TRUNCATE`, `ALTER` oder `DELETE` ohne `WHERE`

### 🟡 Mittlerer Aufwand
- [x] **Native Rust-Treiber für PostgreSQL & MySQL/MariaDB (`tokio-postgres` / `mysql_async` oder `sqlx`)**
  - Verbindungstest, Schema-Inspektion (Tabellen, Spalten, Primär-/Fremdschlüssel), Live-Vorschau (`SELECT ... LIMIT`) und SQL-Ausführung direkt aus DB Studio Pro
- [x] **Direkt-Import & Live-Sync in `.dbsp` (`LiveDatabaseSyncView.tsx` / `ConnectionSettingsModal.tsx`)**
  - Tabellen und Datensätze von Online-PostgreSQL/MySQL-Servern direkt ins aktive `.dbsp`-Projekt importieren oder abgleichen

### 🔴 Hoher Aufwand
- [x] **MS SQL Server Treiber (`tiberius`) & integrierter SSH-Tunnel**
  - Native Unterstützung für Microsoft SQL Server (T-SQL / Azure SQL) sowie optionaler SSH-Port-Forwarding-Tunnel für geschützte Online-Datenbanken ohne offene DB-Ports

---

## 🧩 Phase 8: Verbleibende Server-/Team-Funktionen in Rust (`server/`-Ablösung) (nach Aufwand)

### 🟢 Geringer Aufwand
- [x] **Lokaler API-Daten-Cache in Rust (`network/http_ai.rs` / `apiRoutes.ts`)**
  - Speichert und aktualisiert externe REST-API-Imports lokal in `DB Studio Pro/api_cache.json` (ersetzt `/api/backend-apis/:name/*`)
- [x] **Eingehende Webhook-Queue im LAN-Server (`network/lan_server.rs`)**
  - Nimmt `POST /webhooks/ingest/:hookId` im Axum-LAN-Server entgegen, speichert Events in einer lokalen Queue und liefert `/webhooks/queue` + `ack`

### 🟡 Mittlerer Aufwand
- [x] **Lokale Benutzer-, Rollen- & Team-Mitgliederverwaltung (`authRoutes.ts` / `projectRoutes.ts`)**
  - Benutzer-Login, Passwort-Hashing, Admin-Setup und Team-Projekt-Freigaben in `DB Studio Pro/users.json` (mit DPAPI-geschütztem Session-Secret)
- [x] **Windows Active Directory / LDAP-Abfrage in Rust (`adRoutes.ts`)**
  - Native Windows-ADSI/PowerShell-Abfrage für `/whoami`, `/me` und Benutzer-Suche ohne Node.js-Express-Server

### 🔴 Hoher Aufwand
- [x] **Echtzeit-WebSocket-Collaboration in Axum (`collabWsServer.ts`)**
  - WebSocket-Räume pro `projectId` direkt im Rust-`lan_server.rs` (Live-Cursor, Objekt-Locks und Broadcasts im lokalen Netzwerk)
- [x] **Natives Headless-PDF-Rendering (`reportRoutes.ts`)**
  - Automatisches PDF-Rendering über Edge/WebView2-Print-to-PDF oder Headless-Chromium ohne Puppeteer/Node.js
