# DB Studio Pro – Lizenz, Urheberrecht & System-Architektur

**Copyright (c) 2026 EdinZubovic (Grundlage & ursprünglicher Autor)**  
Alle Rechte vorbehalten im Rahmen der nachfolgenden offenen Lizenzbedingungen.

---

## 1. Lizenzbedingungen & Namensnennung (Grundlage)

Jede natürliche und juristische Person ist berechtigt, diese Software (**DB Studio Pro**) sowie den zugehörigen Quellcode, die generierten Projektvorlagen und die Installationspakete **kostenlos zu verwenden, zu kopieren, zu modifizieren, zusammenzuführen, zu veröffentlichen und weiterzugeben**, sofern folgende Bedingungen eingehalten werden:

1. **Beibehaltung des Urheber- und Grundlagen-Hinweises:**  
   Der Name **`EdinZubovic`** als ursprünglicher Autor und **Grundlage** dieser Software sowie dieser vollständige Lizenz- und Architektur-Hinweis müssen in allen Kopien, abgeleiteten Werken, Forks und wesentlichen Teilen der Software sowie in der Dokumentation sichtbar erhalten bleiben.
2. **Transparenz bei Änderungen:**  
   Werden Änderungen oder Erweiterungen vorgenommen, dürfen diese nicht als unverändertes Originalwerk von `EdinZubovic` ausgegeben werden; eigene Änderungen sind kenntlich zu machen, während der Hinweis auf die Grundlage (`EdinZubovic`) bestehen bleibt.
3. **Nutzung generierter Projekte:**  
   Mit DB Studio Pro erzeugter Quellcode (Backends, Frontends, SQL-Skripte, Desktop-Wrapper) darf frei für private und kommerzielle Projekte genutzt werden.

---

## 2. Haftungsausschluss & Gewährleistung (Disclaimer of Liability)

**DIE SOFTWARE WIRD „WIE BESEHEN“ (*AS IS*) UND OHNE JEGLICHE AUSDRÜCKLICHE ODER STILLSCHWEIGENDE GEWÄHRLEISTUNG BEREITGESTELLT.**

Dies umfasst insbesondere, aber nicht abschließend, den Ausschluss jeglicher stillschweigender Garantien hinsichtlich Marktgängigkeit, Eignung für einen bestimmten Zweck, Fehlerfreiheit oder Nichtverletzung von Rechten Dritter.

**KEINE HAFTUNG FÜR SCHÄDEN AM PC, DATENVERLUST ODER FOLGESCHÄDEN:**  
In keinem Fall haftet der Autor (**EdinZubovic**) oder Mitwirkende für direkte, indirekte, zufällige, besondere oder exemplarische Schäden sowie Folgeschäden — einschließlich, aber nicht beschränkt auf:
- **Schäden am PC, Betriebssystem oder installierten Entwicklungsumgebungen/SDKs**,
- **Datenverlust, beschädigte Datenbanken oder fehlgeschlagene Migrationen**,
- **Unterbrechungen durch laufende lokale Prozesse, Ports, Builds oder Installer**,
- **entgangenen Gewinn, Geschäftsausfälle oder Sicherheitsvorfälle** bei selbst gehosteten bzw. generierten Systemen.

Die Nutzung der Software, das Ausführen generierter Skripte/Apps sowie die Installation über die bereitgestellten Installer erfolgen **ausschließlich auf eigenes Risiko des Benutzers**.

---

## 3. Technische Architektur – Wie DB Studio Pro gebaut wurde

DB Studio Pro ist eine **Local-First Desktop-Engineering-Suite**, aufgebaut als hybride **Rust + Web-Frontend**-Anwendung auf Basis von **Tauri v2**.

### 3.1 Desktop-Shell & Natives Backend (Rust / Tauri v2)
- **Framework:** Tauri v2 (`tauri 2.13`, Rust Edition 2024) mit nativem Windows-Tray, Dateizuordnung (`.dbsp`, `.accdb`, `.mdb`) und Single-Instance-Steuerung.
- **Asynchrone Runtime & LAN-Server:** `tokio` + `axum` (HTTP/HTTPS & WebSocket LAN-Teamserver für Multi-User-Zusammenarbeit im lokalen Netzwerk).
- **Native Datenbank-Treiber:** `rusqlite` (SQLite mit gebündelter Engine), `sqlx` (PostgreSQL, MySQL/MariaDB), `tiberius` (Microsoft SQL Server / T-SQL).
- **Datei-, Office- & Sicherheits-Engines:** `rust_xlsxwriter` & `calamine` (natives Excel), `zip` (sicheres ZIP-Packing mit Path-Traversal-Schutz), `ed25519-dalek` & `sha2` (signierte Add-Ins/Plugins), `lettre` (SMTP-Mail).
- **Lokaler Runner & Runtime-Pools (`Shared_Runtimes`):** Automatische Prozessverwaltung (`dotnet`, `npm`/Vite/Angular/Vue, `php`/Laravel, `python`/Uvicorn), Windows-Junction-Verlinkung für `node_modules` sowie automatische Port-Freigabe und Prozess-Cleanup beim Schließen des Runner-Fensters.

### 3.2 Frontend & Visuelle Designer (React / TypeScript)
- **Core Stack:** React 18, TypeScript, Vite 6, Tailwind CSS, Zustand (State Management), `i18next` (Mehrsprachigkeit).
- **Visuelle Editoren:**
  - **ERD- & Tabellen-Designer** (`@xyflow/react` für Beziehungen, Indizes, Datentypen).
  - **Visueller Abfrage-Designer & SQL-Editor** (Drag-and-Drop-Tabellen, Joins, Aggregate, Live-Ausführung).
  - **Formular- & Subform-Designer** (inkl. MS-Access-Formularübernahme, Master-Detail, Validierung).
  - **Berichts-Designer** (Excel-, PDF- und CSV-Export über `xlsx`, `jspdf`, `jspdf-autotable` sowie native Tauri-Speicherung).
  - **Pages- & Workflow-Designer** (Custom Pages, Logik-Flows, Monaco Code-Editor).
- **MS-Access-Migration:** Integrierter binärer `.mdb`/`.accdb`-Parser (`mdb-reader`) zur Übernahme von Tabellen, Beziehungen, Abfragen, Formularen und Berichten.

### 3.3 Integrierte Code-Generatoren (Ziel-Stacks)
- **Backends:** `.NET 10 / 11` ASP.NET Core Web-API (EF Core, Swagger/OpenAPI, Quartz Scheduler, RBAC & Windows Auth), `Node.js / Express`, `PHP 8 / Laravel`, `Python / FastAPI`.
- **Web-Frontends:** `React + Vite`, `Angular 19` (Standalone & Signals), `Vue 3 + Vite + Pinia`, `Blazor (Bootstrap 5 WASM)`, `MudBlazor (Material Design WASM)`.
- **Desktop & Mobile Apps:** `.NET MAUI (Blazor Hybrid)`, `.NET MAUI Native (XAML)` für Windows, `Tauri v2` Desktop-Apps, `Electron`.
- **CMS, Cloud & DACH:** `WordPress` Plugin/ACF/Gutenberg, `Strapi v5`, `Directus 10`, `Nextcloud App`, Docker Compose, CI/CD-Pipelines sowie DACH E-Invoicing (`ZUGFeRD`, `XRechnung`, `Swiss QR`).

---

## 4. Unterstützte Betriebssysteme & Plattform-Hinweise

- **DB Studio Pro Desktop-App (Installer):**
  - Das bereitgestellte Installationspaket (`.msi` via WiX) ist für **Windows (x64)** gebaut und getestet.
  - **Linux & macOS:** Da die Anwendung auf **Tauri v2**, **Rust** und **React** basiert, kann der Quellcode grundsätzlich auch auf **macOS** (`.dmg` / `.app`) und **Linux** (`.deb` / `.AppImage`) kompiliert werden. Einzelne Systemfunktionen der Desktop-App (z. B. `winget`-Tool-Updates, Windows-Junctions im `Shared_Runtimes`-Pool, Windows-AD-Benutzererkennung und `.msi`-Bundling) sind jedoch Windows-spezifisch und unter Linux/macOS eingeschränkt bzw. nicht nativ getestet.
- **Generierte Ziel-Projekte (Code-Export):**
  - `.NET 10 / 11` APIs, `Blazor`, `MudBlazor`, `Node.js / Express`, `PHP / Laravel`, `Python / FastAPI`, `React`, `Angular`, `Vue` und `Tauri` sind **plattformübergreifend** auf **Windows, macOS und Linux** lauffähig.
  - `.NET MAUI` / `MAUI Native` nutzt in den generierten `.csproj`-Dateien plattformabhängige Target-Frameworks (Windows-Desktop unter Windows; macOS/iOS/Android auf entsprechenden Build-Hosts).

---

## 5. Drittsoftware und Lizenzverzeichnis

Die Abschnitte 1 und 2 betreffen die eigenen Bestandteile von DB Studio Pro. Für eingebundene Drittsoftware gelten die jeweiligen Lizenzbedingungen ihrer Rechteinhaber. Auch generierte Projekte können separat lizenzierte Bibliotheken enthalten.

Die Datei **THIRD-PARTY-NOTICES.txt** enthält das Verzeichnis mit Versionen, Bezugsquellen sowie den verfügbaren Originaltexten und Urheberrechtshinweisen. Die Einträge basieren auf den npm-Lockdateien und den für Windows x64 aufgelösten Cargo-Metadaten. Die Liste erfasst auch Entwicklungswerkzeuge und optionale npm-Plattformpakete. Sie ist kein Nachweis dafür, dass jedes Paket im ausgelieferten Programm enthalten ist.

- React und viele weitere Bibliotheken verwenden MIT. Für SheetJS (`xlsx`) gilt Apache-2.0. Tauri bietet MIT oder Apache-2.0 an.
- Lucide verwendet ISC und enthält Teile von Feather unter MIT. JSZip bietet MIT oder GPL-3.0-or-later zur Wahl an.
- Der SQLite-Kern ist laut SQLite-Projekt gemeinfrei (https://www.sqlite.org/copyright.html). Für die Anbindungen `sql.js` und `rusqlite` gelten eigene Lizenzen.
- `OR` kennzeichnet Alternativen, `AND` eine Kombination von Bedingungen. Historische Schreibweisen mit Schrägstrich sind unverändert übernommen. Für Einzelheiten gelten die Originaltexte.
- `metadata only` bedeutet, dass im Paketverzeichnis kein separater Hinweistext gefunden wurde. `lockfile only` kennzeichnet lokal nicht installierte Pakete. Die jeweilige Quelle ist im Verzeichnis angegeben.

### 5.1 Direkte Abhängigkeiten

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

### 5.2 Lizenzangaben einschließlich indirekter Abhängigkeiten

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
