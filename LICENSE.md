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
