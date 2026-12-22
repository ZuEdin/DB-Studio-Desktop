# DB Studio Pro – Master Roadmap & Entwicklungs-TODO (100% Gold Master)

> **Funktionsumfang (Feature-Roadmap):** 100% der Basis- & Erweiterungsmodule implementiert  
> **Aktueller Fokus (v1.0 Production-Hardening):** Sicherheit, Persistenz, Performance, UX & Automatisierte Tests  
> **Ziel:** Echter Enterprise Gold Master Status (ohne Simulationen & mit stabiler Produktiv-Architektur)

---

## 📊 Modul-Status & Reifegrad-Matrix

| Nr. | Modul / Bereich | Ist-Status | Ziel | Priorität |
|:---:|:---|:---:|:---:|:---:|
| 1 | **Local Bridge Daemon & Desktop Suite** | 100% | 100% | 🟢 Abgeschlossen |
| 2 | **Visuelle Workflow- & Automatisierungs-Engine (BPMN)** | 100% | 100% | 🟢 Abgeschlossen |
| 3 | **Offline-Sync & Outbox-Pattern** | 100% | 100% | 🟢 Abgeschlossen |
| 4 | **Berichts- & Druck-Engine (Banded Reports)** | 100% | 100% | 🟢 Abgeschlossen |
| 5 | **GAEB DA XML & DATANORM 5.0** | 100% | 100% | 🟢 Abgeschlossen |
| 6 | **ZUGFeRD 2.2 & E-Rechnungen (EN 16931)** | 100% | 100% | 🟢 Abgeschlossen |
| 7 | **Visueller QBE SQL Abfrage-Designer** | 100% | 100% | 🟢 Abgeschlossen |
| 8 | **Code-Generierungs-Engine & Desktop-Build** | 100% | 100% | 🟢 Abgeschlossen |
| 9 | **Formular-Studio & Subforms** | 100% | 100% | 🟢 Abgeschlossen |
| 10 | **In-Browser Tabellen- & Schema-Designer** | 100% | 100% | 🟢 Abgeschlossen |

---

## 🛠️ Detaillierte Aufgabenliste nach Modulen

### 1. 🔌 Local Bridge Daemon & Desktop Suite (100% ✅ Abgeschlossen)
- [x] **Auto-Reconnect & Heartbeat:**
  - WebSocket-Verbindung mit exponentiellem Backoff bei Verbindungsunterbrechung (1s, 2s, 4s, 8s, max 15s).
  - Automatisches Health-Check Ping/Pong alle 5 Sekunden mit visueller Latenzanzeige (ms) und Verbindungsampel im UI.
- [x] **MDB / ACCDB File-Locking Schutz:**
  - Erkennung von `.ldb` / `.laccdb` Sperrdateien bei paralleler Nutzung von MS Access.
  - Saubere Dialogmeldung statt unkontrolliertem Prozessabbruch bei Lese-/Schreibkonflikten mit Ausweichoption.
- [x] **Direct-Query Passthrough & Desktop-Aufarbeitung:**
  - Aufarbeitung der `bridge-app` (Tauri Suite, OLEDB/ACE-Transpilation, SQL-Dumps, SQLite-Sync).
  - Sicheres Escaping von Access-spezifischen Schlüsselwörtern und Streaming-Transpilation.

---

### 2. ⚡ Workflow- & Automatisierungs-Engine (100% ✅ Abgeschlossen)
- [x] **Ausführungs-Historie & Run-Logs:**
  - Persistentes Protokollieren aller Flow-Ausführungen mit Zeitstempeln, Dauer und Status (Success / Failed).
  - Detailansicht für jeden Knoten mit Input- und Output-Payloads zur Fehleranalyse.
  - JSON-Export aller Logs und Filter nach Status.
- [x] **Zeitgesteuerte Cron-Trigger:**
  - Implementierung von Cron-Intervallen (z. B. nächtlicher Datenabgleich, automatischer Rechnungs-Export am 1. des Monats).
  - Übersicht aller anstehenden geplanten Aufgaben im Scheduler-Tab mit Berechnung des nächsten Ausführungszeitpunkts.
  - Direkte manuelle Trigger-Ausführung mit Live-Persistierung im Store.
- [x] **Visueller Step-by-Step Debugger:**
  - Breakpoints auf Flow-Knoten per Klick oder Eigenschafts-Panel setzen.
  - Einzelschritt-Ausführung (Step Over) mit Live-Inspektion und Live-Modifikation der Variablen-Zustände im Editor.
  - Pause/Resume-Steuerung mit optischer Highlighting-Anzeige auf der Canvas-Arbeitsfläche.

---

### 3. 🔄 Offline-Sync & Outbox-Pattern (100% ✅ Abgeschlossen)
- [x] **Background Sync API Integration:**
  - Automatisches Leeren der IndexedDB-Outbox via Service Worker bei wiederkehrender Netzwerkverbindung.
- [x] **Payload-Kompression:**
  - Brotli/Gzip-Kompression für Offline-Pakete (z. B. Baustellenfotos, PDF-Dokumente) vor der Übertragung.
- [x] **CRDT-Konfliktbereinigung auf Feldebene:**
  - Automatisches Mergen geänderter Datensätze ohne Benutzerdialog, wenn unterschiedliche Spalten modifiziert wurden.

---

### 4. 🖨️ Berichts- & Druck-Engine (100% ✅ Abgeschlossen)
- [x] **Mehrseitige Gruppen-Umbruchsregeln:**
  - Striktes „Zusammenhalten“ (*KeepTogether*) von Tabellenzeilen, Unterberichten und Gruppenabschlüssen über Seitenränder hinweg.
  - Konfigurierbares „Auf neuer Seite beginnen“ für Hauptkategorien und Kostenstellen.
- [x] **ESC/POS Thermo-Bondrucker Integration:**
  - Natives Senden von Raw-ESC/POS-Steuerzeichen an 58mm und 80mm Thermo-Drucker (USB, Web Serial, Bluetooth & Netzwerk).
- [x] **Vektorgrafik-Einbettung (SVG) in PDF/A:**
  - Skalierbare Firmenlogos und Vektorsignaturen ohne Raster-Verluste direkt im PDF/A-3b Dokument einbetten.

---

### 5. 🏗️ GAEB DA XML & DATANORM (100% ✅ Abgeschlossen)
- [x] **Strukturierter GAEB XML 3.3 Re-Export:**
  - Erzeugung valider GAEB XML-Dateien für Phase **X83** (Angebotsaufforderung) und **X84** (Angebotsabgabe).
  - Schema-Validierung gegen offizielle GAEB DA XML 3.3 XSD-Schemata.
- [x] **DATANORM 5.0 Rabattstaffel-Matrix:**
  - Automatische Verrechnung von 10-stufigen Warengruppen-Rabatten und Teuerungszuschlägen in der Positionskalkulation.

---

### 6. 💼 ZUGFeRD 2.2 & E-Rechnungen (100% ✅ Abgeschlossen)
- [x] **Erweiterte EN 16931 Validierungsregeln:**
  - Ergänzung branchenspezifischer Schematron-Regeln für Bauleistungen (z. B. §13b UStG Steuerschuldnerschaft des Leistungsempfängers).
  - Automatische Überprüfung der Leitweg-ID für B2G-Portale (ZRE / OZG-RE).

---

### 7. 🖥️ DevOps, Desktop-Build & Code-Generierung (100% ✅ Abgeschlossen)
- [x] **1-Klick Tauri 2.0 / Electron Package:**
  - Generierung sofort ausführbarer Windows `.exe` / `.msi` Installer und macOS `.dmg` Bundles ohne Terminal-Befehle (`DesktopPackageModal.tsx` & Generator).
- [x] **Erweiterte C# .NET 10 & Entity Framework Core Generierung:**
  - Automatische Erstellung von Migrations-Klassen (`DbContext`, Fluent API Mappings, FluentValidation und Seed-Dateien).

---

### 8. 📝 Formular-Studio & Tabellen-Designer (100% ✅ Abgeschlossen)
- [x] **Echtzeit-Regex-Validierungsregeln:**
  - Benutzerdefinierte Validierungsausdrücke für Eingabefelder mit sofortigem Inline-Feedback im Formular.
- [x] **Automatische Normalisierungs-Empfehlungen (3NF):**
  - Assistent erkennt redundante Datenfelder und schlägt automatische Tabellen-Splits mit 1:n-Fremdschlüsseln vor.

---

## 🚀 9. Agency & Headless CMS Multi-Generator Suite (Geplante Erweiterung)

> **Fokus:** Enterprise-Agentur-Fähigkeit, Headless-CMS Anbindung, schlüsselfertige Admin-Panels & White-Label Dokumentation für Kundenübergaben.

### 9.1. 🏛️ Headless CMS & WordPress Full-Stack Generatoren
- [x] **Strapi v5 & Directus Schema Engine:**
  - 1-Klick Export von Tabellenschemata in native Strapi v5 `schema.json` Content-Types und Directus API Collections.
  - Generierung von Relationen, Validierungsregeln und RBAC-Rollenberechtigungen.
- [x] **WordPress & ACF Pro (Advanced Custom Fields) Suite:**
  - Generierung von `acf-json` Feldgruppen-Definitionen für nahtlosen Import in WordPress.
  - Automatisches Scaffolding von Custom Gutenberg-Blöcken (React + PHP Server-Side Rendering) für Tabellen und Erfassungsformulare.
  - CPT (Custom Post Type) Registrierung mit REST-API-fähigen Endpunkten.
- [x] **Nextcloud OCP App & Ecosystem:**
  - Weiterer Ausbau des OCP REST API Generators für Nextcloud 28-30 Apps (`apps/` Verzeichnis Archiv).

### 9.2. 🎛️ Modern Admin-Panel & Dashboard Frameworks
- [x] **Laravel Filament v3 Resource Generator:**
  - Generierung fertiger Filament v3 `Resource`-, `Pages`- und `Form`-Klassen inkl. Tabellen-Filtern, Bulk-Actions und Formular-Validierungen.
- [x] **Next.js 15 & Refine Admin-Panel Boilerplate:**
  - Generierung von Next.js App-Router Dashboards mit Server Actions, TanStack Table v8, Zod-Validierung und Tailwind CSS.
- [x] **Supabase & PocketBase Bootstrap:**
  - Erstellung von Supabase SQL Migrationen inkl. Row-Level Security (RLS) Policies und typisierten TypeScript-Clients.

### 9.3. 💼 Agentur-Kollaboration & Kunden-Übergabe Tools
- [x] **White-Label Kunden-Dokumentation (PDF & Interaktives HTML):**
  - Automatisch generiertes, CI-konformes Datenmodell-Handbuch mit interaktivem ER-Diagramm, Datenlexikon und API-Endpoints für den Endkunden.
- [x] **Kunden-Abnahme-Modus (Client Read-Only Preview):**
  - Sicherer Präsentationsmodus für Agenturkunden zur Vorab-Freigabe und Kommentierung des Datenmodells.
- [x] **OpenAPI 3.1 & Postman Collection Exporter:**
  - Schlüsselfertige `swagger.json` und Postman Collection mit parametrisierten Mock-Requests für externe Agentur-Teams.
- [x] **Intelligenter CSV/Excel-Migration Wizard:**
  - Automatische Erkennung und Normalisierung unstrukturierter Kunden-Tabellen (Split von Adressen/Namen, Dublettenprüfung).

---

## 📐 Menüband-Reorganisation: „Bereitstellung & Generatoren“

Um das Menüband übersichtlich, aufgeräumt und auch bei vielen Generatoren skalierbar zu halten, wird die Registerkarte **„Bereitstellung & Generator“** in logische Dropdown-Zentren gegliedert:

1. **Gruppe 1: Ziel-Konfiguration & Live-Status**
   - Aktive Konfiguration (Stack-Übersicht: DB, API, Frontend, Port) & Bridge-Status.
2. **Gruppe 2: CMS & Ecosystems (Dropdown-Hub)**
   - 📦 **WordPress Suite**: Plugin Generator, ACF Pro JSON, Gutenberg Blöcke, Shortcodes
   - ☁️ **Nextcloud Suite**: OCP App Generator, REST Controller, App ZIP
   - 🚀 **Headless CMS Hub**: Strapi v5 Schemas, Directus Collections, Supabase
3. **Gruppe 3: Admin & Dashboard-Frameworks (Dropdown-Hub)**
   - 🐘 **Laravel Filament v3**: Resource & Table Generator
   - ⚛️ **Next.js 15 & Refine**: Modern Dashboard Boilerplate
4. **Gruppe 4: Cloud, DevOps & API (Dropdown-Hub)**
   - 🐳 **Docker & CI/CD**: Docker Compose, GitHub/GitLab Actions
   - 🌐 **API & Mocking**: OpenAPI 3.1, Postman Collections, Live Mock Server
   - ⚡ **Automatisierung**: n8n / Zapier Workflow Bridge, Webhook Ingestion Hub
5. **Gruppe 5: Export & Desktop-Build (Dropdown-Hub)**
   - 💻 **Desktop Wrapper**: Tauri 2.0 / Electron (.msi, .exe, .dmg)
   - ⚙️ **Backend & EF Core**: .NET 10 EF Core, Node.js, Python FastAPI, PHP
   - 📦 **Projekt ZIP**: Komplettes Projektpaket exportieren

---

## 🎯 10. Detaillierte Verbesserungs- & Production-Readiness ToDo-Liste (v1.0 Gold)

Priorisierte Aufgabenliste für den Sprung von der funktionsstarken Beta zu einer produktionsreifen, schnellen und wartbaren Enterprise-Plattform.

### 🔴 P0 – Sicherheit, Authentifizierung & echte Backend-Persistenz ✅ Abgeschlossen
- [x] **Echtes Passwort-Hashing & signierte JWTs (`server/security.ts`, `server/authRoutes.ts`, `stores/useAuthStore.ts`):**
  - [x] Klartext-Passwortvergleich durch `scrypt` (16-Byte Salt) + `timingSafeEqual` ersetzt; Mindestlänge 8 Zeichen bei Registrierung & Admin-Setup.
  - [x] Unsignierte Base64-Tokens durch signierte HS256-JWTs (inkl. Ablaufprüfung, `Authorization: Bearer` nur im Speicher statt `localStorage`/`sessionStorage`) ersetzt.
  - [x] Passwortlosen Hardcoded-Admin-Fallback & Auto-Login entfernt; abgesicherter `.env`-Admin (`ADMIN_EMAIL`/`ADMIN_PASSCODE`) sowie einmaliges Erst-Einrichtungs-Setup (`POST /api/auth/setup-admin`) im Login-UI integriert.
- [x] **API-Auth-Middleware & Secrets-Schutz (`server.ts`, `server/*Routes.ts`, `server/utils.ts`):**
  - [x] Zentrale Express Auth- & Rollen-Middleware (`requireAuth` / `requireAdmin`) für alle sensiblen `/api/*`-Routen (Projekte, Team, Chat, DB-Introspection/DDL, Deploy, Mailer, Backup, Reports, AI, API-Configs) aktiviert.
  - [x] Gespeicherte API-Keys, Bearer-Tokens und Passwörter mit AES-256-GCM verschlüsselt (`SECRETS_ENCRYPTION_KEY`) und in API-Antworten maskiert; DB-Passwörter werden bei Introspection nicht im Klartext gespeichert.
  - [x] Ziel-URL-Prüfung gegen interne/private Netze (inkl. DNS-Auflösung, `redirect: "manual"`, konfigurierbar über `ALLOWED_EXTERNAL_HOSTS` / `ALLOW_PRIVATE_NETWORK_FETCH`) sowie Pfad- & Dateinamen-Bereinigung ergänzt.
- [x] **Persistenter Server-Speicher statt RAM-State (`server/persistence.ts`, `server/state.ts`, `server/projectRoutes.ts`, `server/dbRoutes.ts`):**
  - [x] Server-Zustand (`claimedAdmin`, `registeredUsers` nur Hashes, `teamProjects`, `teamMembers`, `chatMessages`, `serverProjectsStore`, `isAdConfigured`, `sqlSyncHistoryLogs`) wird atomar in `data/server_store.json` persistiert und beim Serverstart wiederhergestellt.

### 🟠 P1 – Performance, Stabilität & Absturzsicherheit (Frontend Quick-Wins) ✅ Abgeschlossen
- [x] **Code-Splitting & Lazy Loading (`components/ModalLayer.tsx`, `components/ViewRouter.tsx`, `vite.config.ts`):**
  - [x] Alle 58 Feature-Modals (`components/modals/lazyModals.ts`) und alle 36 Views (`components/lazyViews.ts`) auf `React.lazy()` + `<Suspense>` (`LazyFallback.tsx`) umgestellt.
  - [x] `manualChunks` in `vite.config.ts` für schwere Pakete (`monaco-editor`, `recharts`, `jspdf`, `xlsx`, `@faker-js/faker`, `@xyflow/react`, `sql.js`, `mdb-reader`, `jszip`, `lucide-react`, `react-markdown`, `i18next`) konfiguriert.
  - [x] Bundle-Split verifiziert: 127 separate JS-Chunks (u. a. `vendor-faker` 2,3 MB, `vendor-charts` 450 KB, `vendor-xlsx` 415 KB, `vendor-pdf` 389 KB sowie alle Designer-Views ausgelagert; optionaler Follow-up: statische Projekt-Templates dynamisch nachladen).
- [x] **Error Boundaries & Notfall-Recovery (`components/common/ErrorBoundary.tsx`, `App.tsx`, `components/Workspace.tsx`):**
  - [x] Wiederverwendbare `ErrorBoundary`-Komponente erstellt und um `ViewRouter`, `ModalLayer`, `AccessBackstageView` und `ChatPanel` gelegt.
  - [x] Fallback-UI mit „Ansicht neu laden“, „Zum Dashboard“, Fehlerdetails-Kopie und **1-Klick Projekt-Notfall-Export (`.dbsp`)** gegen Datenverlust.
- [x] **Zustand Re-Render-Optimierung (`Workspace.tsx`, `ModalLayer.tsx`, `Ribbon.tsx`, `AppHeader.tsx`, `Sidebar.tsx`, `App.tsx`):**
  - [x] Ungesteuerte Voll-Subscriptions (`useProjectStore()`, `useUIStore()`, `useBridgeStore()`, `useAuthStore()`) durch gezielte `useShallow`-Selektoren ersetzt.

### 🟡 P2 – UX-Upgrade, Multi-Tab Workflow & Fokus-Profile ✅ Abgeschlossen
- [x] **Echter Multi-Tab Workspace (`stores/useWorkspaceTabsStore.ts`, `components/Workspace.tsx`, `components/workspace/WorkspaceTabBar.tsx`, `components/workspace/SplitViewPane.tsx`):**
  - [x] Mehrere gleichzeitig geöffnete Objekt-Tabs (Tabellen, Abfragen, Formulare, Berichte, Pages, Workflows, Werkzeuge) inkl. Dirty-Indikator (`*`), Drag-&-Drop-Sortierung, Mittelklick- & Kontextmenü-Schließen (`Andere schließen`, `Alle schließen`) sowie `Alt+W` / `Strg+W`.
  - [x] Optionaler **Split-View Modus** (`Strg+\`) mit Side-by-Side `ViewRouter`, Tab-Auswahl im rechten Bereich, Ansichten-Tausch und eigener Error Boundary.
- [x] **Globale Keyboard-Shortcuts & Power-Command-Palette (`hooks/useGlobalShortcuts.ts`, `components/CommandPalette.tsx`, `components/StatusBar.tsx`):**
  - [x] Zentraler Shortcut-Handler für `Strg+K` (Suche), `Strg+S` (Speichern), `Strg+Z` / `Strg+Y` (Undo/Redo), `Alt+W` / `Strg+W` (Tab schließen), `Strg+\` (Split-View), `Alt+1..9` (Tab-Sprung) mit sauberem Input-/Monaco-Editor-Guard und synchronisiertem Hotkeys-Modal.
  - [x] `CommandPalette` um **geöffnete Tabs, Pages, Workflows, Diagramme, Ribbon-Befehle, Code-Generatoren, schnelle Modal-Sprünge und Arbeitsprofile** inkl. Kategorie-Filter & Dark-Mode erweitert.
- [x] **Arbeitsprofile gegen Feature-Überfrachtung (`components/ribbon/WorkspaceProfileSwitcher.tsx`, `components/Ribbon.tsx`, `stores/useWorkspaceTabsStore.ts`):**
  - [x] Persistenter Profil-Umschalter im Ribbon (und über die Command Palette): **Standard (Access-Ersatz)**, **Bau & Handwerk (GAEB/DATANORM/ZUGFeRD)**, **Agentur & Full-Stack (CMS/Code-Gen)** und **Alle Tools**.
  - [x] Ribbon-Tabs dynamisch nach gewähltem Profil gefiltert inkl. automatischem Fallback auf `Start`, wenn der aktive Tab ausgeblendet wird.
- [x] **Konsistente Mehrsprachigkeit (i18n) (`locales/shellTranslations.ts`, `locales/resources.ts`, `Ribbon.tsx`, `Sidebar.tsx`, `StatusBar.tsx`, `Workspace.tsx`, `AppHeader.tsx`):**
  - [x] Hartcodierte deutsche Texte in zentralen Shell-Komponenten vollständig in konsistente `de`/`en` `t(...)`-Keys überführt.

### 🔵 P3 – Echte Dienste statt Simulationen, Tests & Code-Wartbarkeit
- [x] **Automatisierte Test-Suite aufbauen (`package.json`, `vitest.config.ts`, `tests/`, `e2e/`):**
  - [x] `vitest`, `@testing-library/react` und `jsdom` installiert, `vitest.config.ts` angelegt sowie `npm run test` / `npm run test:watch` ergänzt.
  - [x] Unit-Tests für kritische Kernlogik geschrieben (33 grüne Tests in 4 Suiten):
    - [x] `tests/formulaEngine.test.ts`: `utils/formulaEvaluator.ts` & `features/pages/utils/expressionEngine.ts` (Formeln, Subtable-Aggregate, Datumslogik, Bedingungen, Randfälle).
    - [x] `tests/schemaDiff.test.ts`: `features/schema-diff/` (PostgreSQL/MySQL/SQLite DDL-Diffs, Risk-Scoring, Flyway/Liquibase/ORM-Bundles & 3-Schritt SQLite-Rebuild).
    - [x] `tests/dachFormats.test.ts`: GAEB X83/X84 Parser/Exporter/Validator/EFB-221, DATANORM 4.0/5.0 Reader & 10-Stufen-Rabattmatrix sowie ZUGFeRD 2.2 / XRechnung Builder & EN 16931 / §13b UStG Validator.
    - [x] `tests/codeGenerators.test.ts`: Code-Generatoren (SQL DDL / NoSQL, .NET 10 Clean Architecture, Node.js Express, PHP PDO/MongoDB).
  - [x] Smoke-E2E-Tests mit Playwright (`playwright.config.ts`, `e2e/smoke.spec.ts`, `npm run test:e2e`: Projekt anlegen -> Tabelle erstellen -> Query ausführen -> JSON & `.dbsp` Export).
- [x] **Simulationen durch echte Integrationen ablösen:**
  - [x] **SMTP-Mailer (`server/mailerRoutes.ts`, `components/settings/SmtpSettings.tsx`):** Echte Zustellung via `nodemailer` (SMTP Host/Port/TLS/Auth aus `.env` oder verschlüsselt gespeicherten UI-Settings, Transport-Verifikation & Demo-Fallback).
  - [x] **Inbound Webhook Engine (`server/webhookRoutes.ts`, `server.ts`, `features/webhooks/`):** Echte Express-Endpunkte `POST /api/webhooks/ingest/:hookId` & `/inbound/:hookId` mit timing-sicherer HMAC-SHA256-Signaturprüfung über Raw-Body, JSON-Schema-Validierung und persistenter Event-Queue (`data/server_store.json`).
  - [x] **Echtzeit-Kollaboration (`server/collabWsServer.ts`, `services/collabSocketService.ts`):** Echte WebSocket-Synchronisation (`ws` auf Port 3000 HTTP-Upgrade) für Live-Cursor, Präsenz, serverseitige Locks und Schema-Sync statt lokaler Simulation.
  - [x] **Git-Integration (`server/gitRoutes.ts`, `features/tools/VersionControlView.tsx`):** Echte GitHub & GitLab REST-API-Commits, Branch-Abgleich, Pull/Push von `.dbstudio/schema.json` und Pull/Merge Requests über sicheren Server-Proxy.
  - [x] **Plattformunabhängige Access-Migration (`server/accessRoutes.ts`, `features/access-migration/`):** `mdb-reader` sowohl im Browser/WASM als auch im Node-Server (`/api/access/inspect`) für macOS/Linux/Windows, zzgl. direktem `.sqlite`-WASM-Export (`sql.js`) neben optionaler Windows-OLEDB-Bridge.
- [x] **Refactoring übergroßer Dateien & Design-Hygiene:**
  - [x] **Übergroße Core-Dateien modularisiert (< 350 Zeilen pro Datei):**
    - `hooks/useAppController.ts` (von ~1.840 Z. auf 344 Z. reduziert) sauber zerlegt in Sub-Hooks (`useAppLockingAndSync`, `useAppContextMenu`) und domain-spezifische Ribbon-Action-Handler (`workflowRibbonActions`, `erDiagramRibbonActions`, `tableRibbonActions`, `queryRibbonActions`, `generalRibbonActions`, `systemFormTemplates`).
    - `features/forms/FormDesignerView.tsx` (von ~1.890 Z. auf 283 Z. reduziert) sauber zerlegt in modulare Komponenten (`FormCanvasElement`, `FormToolboxSidebar`, `FormUxLogicTab`), Hook `useFormDragAndDrop` und Helfer `formLayoutUtils`.
    - `features/navigation/NavigationDesigner.tsx` (~1.581 Z. → 8 Module), `features/logic/WorkflowEngine.ts` (~1.064 Z. → 6 Module) und `utils/generators/phpGenerator.ts` (~1.013 Z. → 5 Module) jeweils in fokussierte Dateien < 350 Zeilen aufgeteilt.
  - [x] Verbleibende Inline-SVG-Icons & CSS-Gradients in `components/` und `features/` vollständig durch `lucide-react`-Icons und Flat-Design-Klassen ersetzt.
  - [x] Status-Angaben zwischen `todo.md`, `features/tools/RoadmapView.tsx` und `docs/1_ARCHITECTURE_AND_ROADMAPS.md` synchronisiert.
  - [x] Weitere Großdateien > 500 Zeilen modularisiert (< 350 Zeilen pro Datei): `components/ribbon/tabs/DeployTab.tsx` (→ `deploy/`), `features/reports/ReportDesignerView.tsx` (→ `designer/`), `features/tables/TableView.tsx` (→ `components/` + `hooks/useTableDataOperations.ts`) und `features/forms/designer/PropertiesPanel.tsx` (→ `properties/`).

---

### 🌍 P4 – Vollständige Mehrsprachigkeit (i18n: `de` → `en` → `fr`, `it`, `bs`, `no`)
> **Verbindlicher Workflow:** Jede Änderung zuerst in der deutschen Sprachdatei (`de`) manifestieren, anschließend ins Englische (`en`) und danach in `fr`, `it`, `bs` und `no` übersetzen.

#### 1. i18n-Basis & Backstage (`Datei`-Menü)
- [x] **Basis-Konfiguration & Sprachumschalter (`i18n.ts`, `resources.ts`, `LanguageSelector.tsx`, `backstageTranslations.ts`):**
  - [x] `supportedLngs` (`de`, `en`, `fr`, `it`, `bs`, `no`) & `nonExplicitSupportedLngs: true` in `i18n.ts` aktiviert; `i18n.resolvedLanguage` im Dropdown genutzt.
  - [x] `backstageTranslations.ts` mit Referenz-Manifest `de` und vollständigen Übersetzungen für `en`, `fr`, `it`, `bs`, `no` angelegt.
- [x] **Backstage-Haupttabs auf `useTranslation()` (`t(...)`) umgestellt:**
  - [x] `BackstageNavSidebar.tsx` (komplette Seitenleiste)
  - [x] `StartseiteTab.tsx` & `RecentProjectRow.tsx` (Begrüßung, Filter, Projektliste, Kontextmenü)
  - [x] `NeuTab.tsx` (Leere Datenbank, Merge-Banner, Vorlagen-Katalog)
  - [x] `OeffnenTab.tsx` (Seitenleiste, Speicherorte, Import-Dropzone)
  - [x] `ExportTab.tsx` (`.dbsp`, `.db` SQLite, `schema.sql`, `.accdb`, `.mdb`)
  - [x] `InfoTab.tsx` & `KontoTab.tsx` (Projektinfo, Wartung, Benutzerprofil, AD-Domäne, Theme)
  - [x] `OptionenTab.tsx` (Auto-Save, Haftungsausschluss, Tastaturkürzel, Speichern-Toast)
  - [x] `about/UeberDbStudioHeader.tsx` (Hero-Banner, Laufzeit-Anzeige, 5 Tab-Buttons)
- [x] **Verbleibende Backstage-Unterkomponenten (15 Dateien in `features/backstage/`):**
  - [x] `about/`-Inhaltssektionen (`DesktopOverviewSection`, `DatabasesAndDriversSection`, `CodegenAndDevopsSection`, `DachAndSecuritySection`, `FaqAndTechStackSection`)
  - [x] Options-Panels (`SharedRuntimesPanel`, `SystemHealthPanel`, `FtpDeployPanel`, `LocalGitBackupPanel`) & `FeedbackBugReportTab`
  - [x] Hilfs- & Rahmenkomponenten (`AccessBackstageView`, `NewDatabaseModal`, `TemplateFilterToolbar`, `AccessDatabaseCard`, `UeberDbStudioTab`)

#### 2. Shell & Ribbon (`frontend/components/ribbon/`, `locales/shellTranslations.ts`)
- [x] `HomeTab.tsx` auf `t(...)` umgestellt (`home_ribbon.*` in allen 6 Sprachen).
- [x] **Shell-Übersetzungen für `fr`, `it`, `bs`, `no` vervollständigen** (`extraShellTranslations.ts` → `resources.ts`).
- [x] **Verbleibende 6 Haupt-Ribbon-Tabs auf `t(...)` umstellen:**
  - [x] `TableDesignTab.tsx`
  - [x] `QueryDesignTab.tsx`
  - [x] `DeployTab.tsx` (`deploy/ActiveConfigCard.tsx`, `CloudBridgeGroups.tsx`, `CoreOpsGroups.tsx`, `EcosystemRibbonGroups.tsx`)
  - [x] `SecurityTab.tsx`
  - [x] `ProjectsTab.tsx`
  - [x] `PageDesignTab.tsx`

#### 3. Globale Modals (`frontend/components/modals/` – 9 Dateien erledigt)
- [x] `ConnectionSettingsModal.tsx`
- [x] `ConfirmationModal.tsx`, `InputModal.tsx`, `MessageModal.tsx`, `SaveChangesModal.tsx`
- [x] `CodeGenDisclaimerModal.tsx`, `RecordDetailModal.tsx`, `ButtonInfoModal.tsx`, `BridgeRunnerModal.tsx`

#### 4. Feature-Module & Designer (`frontend/features/` – nach Dateianzahl aufsteigend sortiert)
- [x] `automation/` (`1 / 1` – erledigt)
- [x] `collaboration/` (`1 / 1` – erledigt)
- [x] `event-bus/` (`1 / 1` – erledigt)
- [x] `templates/` (`1 / 1` – erledigt)
- [x] `themes/` (`1 / 1` – erledigt)
- [x] `versioning/` (`1 / 1` – erledigt)
- [x] `ast-sync/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `charts/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `codegen/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `dashboard-builder/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `excel-engine/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `runner/` (`1 / 1` auf `useTranslation` umgestellt)
- [x] `scheduler/` (`2 / 2` auf `useTranslation` umgestellt)
- [x] `webhooks/` (`2 / 2` auf `useTranslation` umgestellt)
- [x] `access-migration/` (`3 / 3` auf `useTranslation` umgestellt)
- [x] `audit-trail/` (`3 / 3` auf `useTranslation` umgestellt)
- [x] `logic/` (`3 / 3` auf `useTranslation` umgestellt)
- [x] `shared-ui-kit/` (`3 / 3` auf `useTranslation` umgestellt)
- [x] `agency/` (`4 / 4` auf `useTranslation` umgestellt)
- [x] `generators/` (`4 / 4` auf `useTranslation` umgestellt)
- [x] `offline-sync/` (`4 / 4` auf `useTranslation` umgestellt)
- [x] `schema-diff/` (`4 / 4` auf `useTranslation` umgestellt)
- [x] `deployment/` (`5 / 5` ohne `useTranslation` -> erledigt)
- [x] `industry-interfaces/` (`5 / 5` ohne `useTranslation` -> erledigt)
- [x] `ai/` (`6 / 6` ohne `useTranslation` -> erledigt)
- [x] `navigation/` (`6 / 6` ohne `useTranslation` -> erledigt)
- [x] `openapi/` (`6 / 6` ohne `useTranslation` -> erledigt)
- [x] `sync-matrix/` (`6 / 6` ohne `useTranslation` -> erledigt)
- [x] `wordpress/` (`6 / 6` ohne `useTranslation` -> erledigt)
- [x] `nextcloud/` (`7 / 7` ohne `useTranslation` -> erledigt)
- [x] `workflows/` (`7 / 7` -> erledigt)
- [x] `security/` (`8 / 8` -> erledigt)
- [x] `projects/` (`11 / 11` -> erledigt)
- [x] `relationships/` (`16 / 16` -> erledigt)
- [x] `dashboard/` (`21 / 21` -> erledigt; 19 UI-Dateien auf `useTranslation` umgestellt, 2 reine Wrapper ohne UI-Text)
- [x] `queries/` (`23 / 23` auf `useTranslation` umgestellt – u. a. `QueryDesignerView`)
- [x] `tables/` (`28 / 28` auf `useTranslation` umgestellt – u. a. `TableView`, `TableDesigner`)
- [x] `reports/` (`31 / 31` – 30 UI-Komponenten auf `useTranslation` umgestellt, `ReportDesignerModals.tsx` reiner Wrapper ohne UI-Texte; `reportsTranslations.ts` angelegt)
- [x] `backend/` (`37 / 37` – alle UI-Komponenten auf `useTranslation` umgestellt; `backendTranslations.ts` angelegt)
- [x] `forms/` (`50 / 50` – alle UI-Komponenten auf `useTranslation` umgestellt; `formsTranslations.ts` angelegt)
- [x] `tools/` (`52 / 52` – alle UI-Komponenten inkl. `OnlineDbManagerPanel`, `VersionControlView`, `RoadmapView` auf `useTranslation` umgestellt; `toolsTranslations.ts` angelegt)
- [x] `pages/` (`67 / 67` – alle UI-Komponenten auf `useTranslation` umgestellt; `pagesTranslations.ts` angelegt)

---

## 5. Multi-Window-Architektur (Komponenten für eigene Desktop-Fenster)

Für komfortables Arbeiten (insbesondere im 2-Bildschirm-Betrieb parallel zur Hauptdatenbank) sollten folgende Komponenten über eigene Tauri-Fenster (`WebviewWindow`) geöffnet werden können:

### Hohe Priorität (Haupt-Designer & Vorschau)
- [x] **`ReportDesignerView` + `ReportView` (Live-Vorschau)** – Entwurf auf Bildschirm 1, DIN-5008-/PDF-Vorschau auf Bildschirm 2
- [x] **`FormDesignerView` + `FormView`** – Formular-Editor und Live-Datenerfassung parallel
- [x] **`QueryDesignerView` + `QueryResultsView`** – SQL-/Abfrage-Designer und Ergebnistabelle nebeneinander
- [x] **`TableDesigner` + `TableView`** – Tabellenschema bearbeiten, während Datensätze im zweiten Fenster sichtbar bleiben
- [x] **`RelationshipsView` (`ERDiagramCanvas`)** – ER-Beziehungsdiagramm dauerhaft als Referenz auf dem zweiten Monitor

### Mittlere Priorität (Workflows, Pages & Live-Datenbanken)
- [x] **`PageDesigner` + `PageView`** – App-/SDUI-Seitendesigner getrennt von der Vorschau
- [x] **`WorkflowDesigner` / `LogicDesigner`** – Automatisierungen & Makros parallel zu Tabellen/Formularen
- [x] **`LiveDatabaseSyncView` (`OnlineDbManagerPanel`)** – Online-Datenbank-Explorer (MySQL/Postgres/MSSQL) als eigenes Fenster
- [x] **`ChartView` / `DashboardDesigner`** – Live-BI-Dashboards & Diagramme abdockbar auf den zweiten Monitor

### Niedrige Priorität (Kollaboration, Dev-Tools & Backstage)
- [x] **`BackendView` / `DbstudioBackendView` / `ApiRoutingDesigner`** – Generierter Code & API-Routen im separaten Fenster
- [x] **`VersionControlView` & `AuditTrailView`** – Git-Historie / Diffs & Audit-Protokoll separat
- [x] **`TicketBoard` & `ChatPanel`** – Team-Chat und Aufgabenboard als schwebendes/eigenes Nebenfenster
- [x] **`AccessMdbMigrationModal` / `SchemaDiffModal`** – Große Import- und Schema-Vergleichs-Assistenten als eigenes Fenster (über „Eigenes Fenster“-Button im Header abdockbar)

### Offene Bugs / Nacharbeiten (Multi-Window)
- [x] **Zweitfenster-Bug behoben (`detached_*` / `open_detached_window`)**:
  - [x] Zweites Fenster lässt sich über die Fensterkontrolle (Schließen-Button) schließen (`capabilities/default.json` auf `"*"`, `open_detached_window` als `async fn`)
  - [x] Zweites Fenster zeigt Inhalt an und unterstützt auch neu erstellte Tabellen (`table_create`) vor dem ersten Speichern inkl. **Speichern**-Button & Live-Sync ins Hauptfenster

---

## 6. Rust-Backend-Auslagerung & Plugin-Architektur-Ausbau

### Sinnvolle Aufgaben für Rust statt React/JS
- [x] **Streaming-Import & -Export für große Datenmengen:** CSV, Excel (`.xlsx`), SQL-Dumps und große Access-Importe (`.mdb` / `.accdb`) in Rust streamen, damit der WebView-UI-Thread nicht blockiert und der RAM-Verbrauch niedrig bleibt (`db/streaming.rs` + `access_oledb.rs`).
- [x] **Atomares Speichern & Backups (`.dbsp`):** Projektdateien, ZIP/JSON-Pakete und lokale Backups atomar über temporäre Dateien in Rust schreiben, um Datenverlust bei Abstürzen auszuschließen (`write_atomic` in `projects/commands.rs`, `plugins.rs`, `files_secrets.rs`).
- [x] **Sichere Speicherung von Zugangsdaten:** Datenbank-Passwörter, FTP/SFTP-Credentials und API-Keys aus dem Frontend-`localStorage` in den Windows Credential Manager / eine verschlüsselte Rust-Ablage verlagern (`files_secrets.rs` DPAPI `save_secure_secret` / `load_secure_secret` / `delete_secure_secret`).
- [x] **Native Datenbank-Treiber & Connection-Pooling:** Direkte TCP-Verbindungen, TLS und Query-Ausführung für PostgreSQL, MySQL, MS SQL und SQLite dauerhaft im Rust-Backend bündeln (`OnlinePoolRegistry` in `db/online_drivers.rs`).
- [x] **Dateisystem- & Prozess-Integration:** Datei-Watcher (`system/fs_watcher.rs`), lokale Git-Backups, Port-Prüfungen und Runner-Prozesse zentral über Rust-Commands statt Frontend-Workarounds steuern.

### Erweiterung der Plugin- / Add-In-Architektur (Frontend & Rust)
- [x] **Persistente Plugin-Ablage in Rust (`%APPDATA%`):** Installierte `.dbplugin.json`-Dateien zusätzlich über Rust im Benutzerverzeichnis speichern/laden, statt nur im WebView-`localStorage`.
- [x] **Abbrechbare Event-Hooks (`cancelable`):** `GlobalEventBus` um Rückgabewerte/Abbruch-Flags erweitern (`eventBus.publish` + `ctx.cancel(...)` / `return false`), sodass z. B. `FORM_BEFORE_SAVE` einen Speichervorgang bei fehlgeschlagener Plugin-Validierung gezielt blockieren kann.
- [x] **Eigener `plugin_view` im `ViewRouter`:** Plugin-eigene HTML-/Iframe-Panels (`PluginPanelView`) direkt als Arbeitsbereichs-Tab im Hauptfenster oder Zweitfenster darstellen können.
- [x] **Berechtigungs- & Signaturprüfung (Rust-Sandbox):** Rechte-System für Plugins (`allowProjectRead`, `allowProjectWrite`, `allowUiNavigation`, `allowNetwork`, `allowCliExecution`) sowie Manifest-Prüfung (`verify_plugin_manifest`) und geschützte CLI-Ausführung (`execute_plugin_cli_command`) in Rust.

### Weitere sinnvolle Auslagerungen nach Rust (Performance, Stabilität & Bundle-Größe)
- [x] **Natives Excel-Streaming (`.xlsx` / `.xls`):** Lesen/Schreiben großer Excel-Mappen über Rust (`calamine` / `rust_xlsxwriter` in `db/excel_native.rs`) statt `vendor-xlsx` (~425 KB) im Browser-RAM.
- [x] **Vektor-PDF-Export in Rust:** Durchsuchbare, scharfe Vektor-PDFs für Berichte und Formulare direkt in Rust erzeugen (`ops/pdf_native.rs` `export_native_vector_pdf` + `render_html_to_pdf`).
- [x] **Konsequente SQLite-Paginierung & Volltextsuche (`TableView`):** Große Tabellen (>10.000 Zeilen) vollständig in Rust/SQLite filtern, sortieren und seitenweise laden (`sqlite_search_project_page` in `db/sqlite.rs`), statt komplette Datensätze im JS-State zu halten.
- [x] **ZIP- & Code-Generierung direkt auf Platte:** Projekt-ZIPs und Generator-Ausgaben per `zip`-Crate/`BufWriter` direkt in Rust schreiben (`ops/zip_native.rs` `write_zip_bundle` & `write_generated_project_tree`).
- [x] **Tokio-Hintergrund-Scheduler & Webhook-Queue:** Geplante Backups, Sync-Jobs und Webhooks zuverlässig in einem Rust-Hintergrunddienst (`ops/scheduler.rs` `SchedulerState`) statt über gedrosselte Browser-Timer (`setInterval`) ausführen.
- [x] **Großprojekt Schema-Diff & 3-Wege-Merge in Rust:** Vergleich und Zusammenführung großer `.dbsp`-Projekte in Rust berechnen (`projects/diff_merge.rs`), ohne den UI-Thread zu blockieren.
- [x] **Kryptografische Plugin- & Update-Signaturen (`sha2` / `ed25519`):** Fälschungssichere kryptografische Signaturprüfung (`generate_plugin_signing_keypair`, `sign_plugin_manifest`, `verify_plugin_manifest` in `plugins.rs`) ergänzend zum FNV-128-Digest.

### UI-Umstellung auf native Rust-Engines & Desktop-Feinschliff
- [x] **1. `ExcelImportWizard` auf Rust-Excel (`calamine`) umstellen:** In Tauri `.xlsx`/`.xls` direkt über `excelInspectWorkbook` & `excelImportSheetPreview` einlesen (`xlsx` nur noch dynamischer Browser-Fallback).
- [x] **2. `TableView` auf `sqliteSearchProjectPage` & Rust-Export anbinden:** Große Tabellen in Tauri über Rust/SQLite suchen, sortieren, paginieren und nativ nach `.xlsx` / `.csv` / Vektor-`.pdf` exportieren.
- [x] **3. `SchemaDiffModal` & `ProjectMergeModal` auf Rust-Diff/Merge umstellen:** Projekt-Vergleiche und 3-Wege-Merges in Tauri über `computeProjectSchemaDiff` & `mergeProjectsThreeWay` beschleunigen.
- [x] **4. `SchedulerView` an Tokio-Hintergrund-Scheduler anbinden:** Geplante Jobs & Webhooks mit `registerScheduledJob` / `removeScheduledJob` / `runScheduledJobNow` in Rust synchronisieren.
- [x] **5. Code-Generatoren auf Rust-ZIP (`writeZipBundle`) umstellen:** Generierte Projekt-Bundles in Tauri direkt über Rust auf Platte schreiben (`ZipPackageService`, `BackendView`).
- [x] **6. Globale Suche (`Strg+K` `CommandPalette`) über Rust/SQLite:** Volltextsuche über Tabellen & Datensätze per Rust-Command `sqlite_global_search`.
- [x] **7. System-Tray-Hintergrundmodus (`system/tray.rs`):** Fenster in den Tray minimieren/wiederherstellen (`minimize_to_tray`), damit der Tokio-Scheduler im Hintergrund weiterläuft.
- [x] **8. Abschließender Build & Windows-Installer:** `cargo check`, `npm --prefix frontend run build` und `npm run tauri build` (MSI 12.91 MiB & NSIS 10.08 MiB).

---

## 7. Bereinigter Gesamtstatus & Offene Dokumentation / Optionale nächste Schritte

### Stand der offenen Checklisten
* **`todo.md`:** Alle Punkte aus Phase 1–6 (inkl. Mehrsprachigkeit in allen 6 Sprachen, Multi-Window, Add-In/Plugin-System, Rust-Engines, Access-Formular-HTML-Übernahme und Windows-Installer) sind **100 % erledigt (`[x]`)**.
* **`tauri_todo.md`:** Alle Tauri-Migrationsphasen (Phase 1–8) sind **abgeschlossen (`[x]`)**.
* **`docs/1_ARCHITECTURE_AND_ROADMAPS.md`:** Der Webhook-Ingest-Endpunkt wurde auf Rust (`lan_server.rs`) aktualisiert und abgeschlossen (`[x]`).

### Optionale nächste Schritte (Qualität & Release-Pflege)
- [x] **Automatisierte Rust-Unit-Tests (`cargo test`):** Tests für `plugins.rs` (Ed25519/SHA-256), `zip_native.rs` (Path-Traversal), `streaming.rs` (CSV/SQL-Escaping) und `diff_merge.rs` ergänzt.
- [x] **Frontend-Bundle weiter entschlacken (optional):** `@faker-js/faker` in `MockDataGeneratorModal.tsx` auf dynamischen Import (`await import('@faker-js/faker')`) umgestellt.
- [x] **Dokumentations-Abgleich (`docs/` & `README.md`):** Plugin-/Add-In-System, System-Tray, Tokio-Scheduler, native Rust-Excel/PDF/ZIP-Engines sowie Access-Formular-HTML-Übernahme in `README.md` nachgetragen.
