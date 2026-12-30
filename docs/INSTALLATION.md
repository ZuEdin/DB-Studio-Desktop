# DB Studio Pro installieren und bauen

**Deutsch** · [English](INSTALLATION.en.md)

[Zur Projektübersicht](../README.de.md) · [Frontend](#2-frontend-installieren-und-bauen) · [Backend](#3-rust-backend-installieren-und-prüfen) · [Desktop-App](#4-desktop-app-starten-oder-bauen) · [Demo](#vereinsdemo-erzeugen)

Diese Anleitung baut **DB Studio selbst** aus dem Quellcode. Vite erzeugt die Weboberfläche. Tauri bindet sie mit dem Rust-Kern in eine Desktop-Anwendung ein. Eine selbst erzeugte Web-App oder API hat eine eigene Installation. Ein ausführbares Beispiel folgt am Ende.

## 1. Werkzeuge vorbereiten

Der lokal geprüfte Ablauf verwendet **Windows x64 und PowerShell**. Für [Linux und macOS](#linux-und-macos) sind die abweichenden Schritte unten zusammengefasst. Die [Systemvoraussetzungen für Tauri 2](https://v2.tauri.app/start/prerequisites/) beschreiben die Installation der Werkzeuge für jede Plattform. Nach der Einrichtung das Terminal neu starten.

| Werkzeug | Wofür es gebraucht wird |
| --- | --- |
| Git | Repository klonen. Bei einem entpackten Quellcodearchiv entfällt der Klon-Schritt. |
| Node.js 24 mit npm | Entspricht dem [Windows-Workflow](../.github/workflows/desktop.yml). Für den lokalen Prüflauf wurden Node.js 26.15.1 und npm 11.6.2 verwendet. |
| Visual Studio Build Tools mit **Desktopentwicklung mit C++** | MSVC für x64, Linker und Windows SDK für die native Kompilierung |
| Rust über rustup, Cargo, Toolchain **stable-x86_64-pc-windows-msvc** | [Cargo.toml](../src-tauri/Cargo.toml) verlangt Rust ab 1.94 und Edition 2024. Lokal geprüft mit Rust 1.100.1. |
| Microsoft Edge WebView2 Runtime | Zeigt die Oberfläche im Windows-Desktopfenster an. |
| PowerShell 7 (`pwsh`) | Für das projektspezifische MSI-Skript. Für die folgenden Befehle ebenfalls geeignet. |

Für den ersten Build Zugriff auf die npm-Paketquellen, das SheetJS-Archiv und die Rust-Paketquellen einplanen. Installationen aus einem leeren Cache brauchen die jeweiligen Pakete. Die eingebetteten Schriftarten und Stylesheets betreffen den späteren Anwendungsstart.

```powershell
git --version
node --version
npm --version
rustup show active-toolchain
rustc --version
cargo --version
```

Bei einer abweichenden Rust-Toolchain lässt sich im geklonten Projektordner mit `rustup toolchain install stable-x86_64-pc-windows-msvc` und `rustup override set stable-x86_64-pc-windows-msvc` die Windows-Toolchain einrichten.

```powershell
git clone https://github.com/ZuEdin/DB-Studio-Desktop.git
Set-Location DB-Studio-Desktop
```

Wer das Repository schon hat, öffnet direkt den Ordner mit `package.json`, `frontend` und `src-tauri`. Alle weiteren Befehle starten dort. Bei einem Fehler erst die Ursache beheben, bevor der nächste Schritt folgt.

## 2. Frontend installieren und bauen

Das Repository enthält zwei npm-Projekte. Beide Installationen sind erforderlich. `npm ci` ersetzt das jeweilige `node_modules` durch den Stand der Lockdatei. Die Entwicklungsabhängigkeiten müssen mitinstalliert werden.

```powershell
npm ci
npm --prefix frontend ci
npm run lint
npm test
npm run build
Test-Path frontend/dist/index.html
```

**Erwartetes Ergebnis:** Der letzte Befehl liefert `True`. Das Skript `lint` führt die TypeScript-Prüfung aus. Einzelne Integrationstests benötigen die weiter unten erzeugten Demodateien und werden im Standardlauf übersprungen.

| Pakete | Quelle und Aufgabe |
| --- | --- |
| `@tauri-apps/cli`, `@playwright/test`, `@types/node` | [Stammprojekt](../package.json) mit [Lockdatei](../package-lock.json) für Desktop-Befehle und Browsertests |
| React, React DOM, TypeScript, Vite, `@vitejs/plugin-react`, Zustand, i18next und Tauri-API | [Frontend-Manifest](../frontend/package.json) mit [Lockdatei](../frontend/package-lock.json) für Oberfläche und Desktop-Anbindung |
| Tailwind 4 und `@tailwindcss/vite`, Tailwind 3 als `tailwindcss-v3`, PostCSS, Bootstrap, Bootstrap Icons und sechs Fontsource-Pakete | Studio-Oberfläche und lokale Dateien für die Generatoren |
| `xlsx`, `mdb-reader`, `sql.js`, `jspdf`, `jszip` und weitere Bibliotheken | Import, lokale Datenverarbeitung und Export. Die vollständige Liste steht im Frontend-Manifest. |

npm löst die Gruppen gemeinsam auf. Eine globale Installation von Vite, Tauri oder Tailwind ist dafür entbehrlich. Bei einem geänderten Installationslink den [Ablauf für Paketquellen und Offline-Dateien](FRONTEND_ASSETS.md) verwenden.

Für die reine Browseransicht startet `npm run dev` Vite auf [localhost:5173](http://localhost:5173). Desktop-Funktionen brauchen das Tauri-Fenster. Den Browser-Entwicklungsserver mit **Strg+C** beenden, bevor Tauri seinen eigenen Vite-Prozess startet.

## 3. Rust-Backend installieren und prüfen

Cargo bezieht die Bibliotheken aus [Cargo.toml](../src-tauri/Cargo.toml) und [Cargo.lock](../src-tauri/Cargo.lock). Ein separat zu installierender Backend-Dienst ist für Studio nicht erforderlich.

```powershell
cargo fetch --manifest-path src-tauri/Cargo.toml --locked
cargo check --manifest-path src-tauri/Cargo.toml --locked
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
```

| Komponente | Pakete im Rust-Projekt |
| --- | --- |
| Desktop und Build | `tauri`, `tauri-build`, Plugins für Dialoge, Dateisystem, Shell, Logging, Öffnen und Einzelinstanz |
| Datenzugriff | `rusqlite` mit eingebetteter SQLite-Engine, `sqlx` und `tiberius` |
| Datenformate | `serde`, `serde_json`, `calamine`, `rust_xlsxwriter`, `zip` |
| Netzwerk und asynchrone Aufgaben | Unter anderem `tokio`, `axum` und `reqwest` |

Für das lokale SQLite-Beispiel genügt die eingebettete Engine. Die Verbindung zu einem externen Datenbankserver braucht erst beim Einsatz einen erreichbaren Server und passende Zugangsdaten.

## 4. Desktop-App starten oder bauen

Die folgenden Befehle sind Alternativen. Die [Tauri-Konfiguration](../src-tauri/tauri.conf.json) startet Vite im Entwicklungsmodus und baut bei einem Desktop-Build die Oberfläche erneut.

| Ziel | Befehl |
| --- | --- |
| Entwicklungsfenster mit laufendem Vite-Server | `npm run tauri -- dev` |
| Debug-Programm ohne Installer | `npm run tauri -- build --debug --no-bundle` |
| Release-Programm ohne Installer wie in der CI | `npm run tauri -- build --no-bundle` |
| Windows-Installer mit Lizenzverzeichnis und MSI-Nachbearbeitung | `npm run build:msi` |

Der Debug-Build ist der lokal geprüfte Pfad. Die letzte Tauri-Ausgabe nennt die ausführbare Datei. Bei einem abweichenden Cargo-Zielordner lässt sich der Pfad so ermitteln.

```powershell
$meta = cargo metadata --manifest-path src-tauri/Cargo.toml --no-deps --format-version 1 | ConvertFrom-Json
Join-Path $meta.target_directory 'debug/app.exe'
```

Für den MSI-Build werden zusätzlich die WiX-Werkzeuge von Tauri, `pwsh` und die Windows-Installer-Komponente benötigt. Beim ersten Paketbau können weitere Downloads anfallen. Das [Paketierungsskript](../scripts/package-msi.ps1) legt das Ergebnis unter `dist/DB-Studio-Pro-<Version>-x64.msi` ab. Der Debug-Build allein prüft weder Installation noch Deinstallation des MSI.

**Erster Funktionstest:** Im Desktopfenster ein leeres SQLite-Projekt erstellen, eine Tabelle mit einem Textfeld anlegen und einen Beispieldatensatz speichern. Das Projekt als `.dbsp` sichern, erneut öffnen und das Textfeld vergleichen.

## Linux und macOS

Die folgenden Schritte sind ein Build-Leitfaden für die plattformübergreifende Codebasis. Die native Kompilierung und die Desktop-Integration auf diesen Systemen sind in diesem Prüflauf offen. Für die verwendete Distribution und Version gelten die [Tauri-Systemvoraussetzungen](https://v2.tauri.app/start/prerequisites/).

- **macOS** benötigt für die Desktop-Entwicklung die Xcode Command Line Tools. Bei Bedarf mit `xcode-select --install` einrichten.
- **Debian und Ubuntu** benötigen unter anderem WebKitGTK 4.1, einen C/C++-Compiler und die Entwicklungsbibliotheken für die Systemintegration. Die folgende Paketliste orientiert sich an der Tauri-Anleitung.

```bash
sudo apt update
sudo apt install build-essential libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev curl wget file
```

Auf beiden Systemen Git, Node.js mit npm und Rust über rustup für den jeweiligen Host installieren. Für einen ersten Build im Terminal folgende Reihenfolge verwenden. Bei einer vorhandenen Arbeitskopie direkt im Repository mit `npm ci` beginnen.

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

Zum Entwickeln `npm run tauri -- dev` verwenden. Der Browser-Importer für Access ist unabhängig von Windows-OLEDB. Der native ACE-/Jet-Zugriff und das MSI-Paket sind Windows-spezifisch.

## 5. Optionale Funktionen und exportierte Anwendungen

| Ziel | Zusätzlich benötigt |
| --- | --- |
| Browser-End-to-End-Tests | Einmalig `npx playwright install chromium`, anschließend `npm run test:e2e`. Für den vollständigen Demolauf die Umgebungsvariablen im [Workflow](../.github/workflows/desktop.yml) beachten. |
| Nativer Access-Zugriff unter Windows | Windows PowerShell, passender ACE-/Jet-OLEDB-Provider für das Dateiformat und die Prozessarchitektur. Der native Export verwendet zusätzlich ADOX. [Implementierung](../src-tauri/src/db/access_oledb/mod.rs) |
| Generiertes React- oder Vue-Frontend | Im Exportordner mit eigener `package.json` bei vorhandener Lockdatei `npm ci`, sonst `npm install`. Dann `npm run build` und für die lokale Entwicklung `npm run dev`. Bei Angular das erzeugte `start`-Skript prüfen. |
| Generierte APIs | Python und pip für die Demo unten. Andere Vorlagen brauchen je nach Export Node.js und npm, ein passendes .NET SDK oder PHP und gegebenenfalls Composer. Versionen aus dem jeweiligen Export übernehmen. |

Wer Frontend und API zusammen betreibt, prüft zuerst den Frontend-Build und richtet dann die API ein. Vor dem ersten Datenabruf die API starten und Basis-URL sowie Port im Frontend abgleichen. Beim React-Export steht die Adresse in `VITE_API_URL`. Nach einer Änderung den Entwicklungsserver neu starten oder das Frontend neu bauen.

## Vereinsdemo erzeugen

Die folgenden Schritte bilden den Referenzfall der CI mit synthetischen Daten nach. Sie erzeugen eine **Python-API mit SQLite**, eine Excel-Datei und ein Studio-Projekt. Die grafische Ansicht öffnet man über `Club.dbsp` in Studio.

In einer neuen PowerShell im Repository-Stamm ausführen. Für jeden Lauf wird ein eigener Ordner angelegt.

```powershell
$demo = Join-Path (Get-Location) ("club-" + [guid]::NewGuid().ToString("N") + ".local")
$env:CLUB_EXPORT = $demo
try {
    npm --prefix frontend run test -- tests/club.test.ts
    if ($LASTEXITCODE) { throw 'Excel-Import fehlgeschlagen' }
    cargo test --manifest-path src-tauri/Cargo.toml --locked --lib club_excel_sqlite_restore -- --ignored
    if ($LASTEXITCODE) { throw 'SQLite-Wiederherstellung fehlgeschlagen' }
    $env:CLUB_RESTORED = $demo
    npm --prefix frontend run test -- tests/club.test.ts
    if ($LASTEXITCODE) { throw 'API-Export fehlgeschlagen' }
} finally {
    Remove-Item Env:CLUB_EXPORT, Env:CLUB_RESTORED -ErrorAction SilentlyContinue
}
Set-Location (Join-Path $demo 'standalone')
```

Die Demo verwendet Python 3.12. Die erzeugte `requirements.txt` nennt FastAPI, Uvicorn, Pydantic, pydantic-settings, SQLAlchemy mit asyncio und aiosqlite. Der Testclient braucht zusätzlich `httpx`.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx
.\.venv\Scripts\python.exe verify_club.py
```

Bei Erfolg erscheint `Club API OK: 2 members, 3 dues, 7075 cents. Views and restart verified.` Die [Anleitung zur Vereinsdemo](Vereinsdemo.md) zeigt den lokalen Serverstart und die Abfragen. Diese Demo hat keine Anmeldung und ist für lokale Beispieldaten gedacht.

## Wenn der Build abbricht

| Symptom | Erster Prüfschritt |
| --- | --- |
| `package.json` fehlt oder npm kennt das Skript nicht | In den Repository-Stamm wechseln und beide npm-Installationen prüfen. |
| `npm ci` meldet unterschiedliche Paketstände | Manifest und zugehörige Lockdatei aus demselben Stand verwenden. Bei einer beabsichtigten Änderung die [Paketquellen aktualisieren](FRONTEND_ASSETS.md). |
| `link.exe` oder Windows-Bibliotheken fehlen | In Visual Studio Installer die C++-Arbeitslast mit MSVC und Windows SDK prüfen. |
| `frontend/dist` fehlt | `npm run build` im Stammverzeichnis ausführen und den ersten Vite-Fehler prüfen. |
| Port 5173 ist belegt | Einen bereits gestarteten Studio-Vite-Prozess im zugehörigen Terminal beenden. |
| Ein Desktop-Befehl ist im Browser nicht erreichbar | Mit `npm run tauri -- dev` das Desktopfenster öffnen. |
