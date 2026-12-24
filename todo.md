# DB Studio Pro – Entwicklungs-TODO

Die Reihenfolge folgt dem Risiko für bestehende Daten und den technischen Abhängigkeiten. Grundlage ist das [Review zu Version 2.5.0](review.md) (Commit `e111aa4`). Die Befunde mit Tests am aktuellen Stand prüfen und jeden behobenen Fehler durch einen Regressionstest absichern.

## P0 – Datenverlust verhindern und Wiederherstellung nachweisen

- [x] **SQLite-Export absichern** (`src-tauri/src/db/sqlite.rs`). Temporäre Datenbank im Zielordner vollständig schreiben, Transaktion abschließen und Integrität prüfen. Erst dann das Ziel sicher ersetzen. Bei Schreibfehlern, Dateisperren oder aktiven SQLite-Journalen muss die bisherige Datenbank intakt bleiben.
- [x] **Fremde Backups sofort vor Löschung schützen** (`src-tauri/src/ops/backups.rs`). Keine Sicherung allein anhand eines Namenspräfixes löschen. Mit `Firma`, `Firma_2025` und `Firma_2026` prüfen, dass die Rotation nur eigene Sicherungen entfernt. Zwei Sicherungen in derselben Sekunde müssen getrennt erhalten bleiben.
- [x] **Projekt-ID für Datenbanken und Backups verwenden.** Die unveränderliche ID vom Frontend bis zu den Rust-Dateipfaden durchreichen. Pro ID eine eigene SQLite-Datei und ein eigenes Backup-Verzeichnis anlegen. Gleichnamige Projekte getrennt synchronisieren und nach einer Umbenennung wieder öffnen.
- [x] **Bestehende Daten sicher migrieren.** Alte namensbasierte Dateien nur bei eindeutiger Zuordnung übernehmen. Bei Konflikten Originale erhalten und die Zuordnung erfragen. Abbruch und erneuten Start der Migration ohne Datenverlust testen.
- [x] **Wiederherstellung testen.** Alte und neue Backups in einer isolierten Umgebung einspielen, Projekt-ID, Schema und Datensätze vergleichen. Beschädigte Sicherungen und abgebrochene Wiederherstellungen dürfen das aktive Projekt nicht verändern.

Bei der ersten Synchronisierung einer alten SQLite-Datei die Zuordnung bestätigen oder eine neue Datenbank wählen. Die Originaldatei bleibt erhalten. Unter **Optionen → Lokale Backups** erstellt „Als Kopie wiederherstellen“ ein lokales Projekt mit neuer ID. Alte Sicherungen bleiben von der Rotation ausgenommen.

Regressionstests mit `cargo test --manifest-path src-tauri/Cargo.toml --lib` und `npm --prefix frontend run test -- tests/projectStorage.test.ts` ausführen.

## P1 – Stabilität und automatisierte Prüfungen

- [x] **Build und Tests automatisieren.** [Desktop-Workflow](.github/workflows/desktop.yml) für Pull Requests, Pushes auf `main` und manuelle Starts eingerichtet. Windows führt Vitest, Playwright, Rust einschließlich P0 und den Tauri-Build aus. Lokal wurde der Debug-Build ohne Installer geprüft. Der erste GitHub-Lauf steht aus.
- [x] **Undo/Redo korrigieren.** Vorwärts- und Rückwärtspatches je Änderung speichern. Mehrere Zyklen, neue Bearbeitungszweige, unveränderte Aktionen, SQL-Synchronisierung und das Limit von 50 Schritten sind durch Tests abgedeckt.
- [x] **Fehler sichtbar machen.** Bei Speicherfehlern Änderungen offen halten. Serverfehler melden, unvollständige Projektdateien ablehnen und vor Import, Schemaänderung und Clean Rebuild die Sicherung abwarten. Beschädigte Sicherungen kennzeichnen. SQLite-Export im Browser inklusive Datensätzen testen.
- [x] **Speicheraufwand messen.** Der Pfadindex wird beim Auflisten, Laden und Speichern aufgebaut. Vor dem Überschreiben wird die ID geprüft. Bei fehlendem oder veraltetem Eintrag bleibt die Verzeichnissuche möglich. Im lokalen Debug-Test mit 32 Projekten à rund 1 MiB sank die gelesene Datenmenge von 34.605.191 auf 2.097.330 Byte und die Laufzeit in einem Durchlauf von 237 auf 49 ms. Die Messung zählt gelesene Projektbytes, keine physischen Datenträgerzugriffe.
- [x] **Vereinsverwaltung lokal prüfen.** Aus synthetischen Access-Metadaten ein Projekt mit Mitgliedern, Beiträgen, Formularen und Berichten erzeugt. Playwright prüft den Import der Projektdatei, das Mitgliederformular und den Beitragsbericht. Rust vergleicht nach Wiederherstellung alle Projektdaten mit 50.000 Beiträgen. Die exportierte Python-API wurde separat mit SQLite gestartet und nach einer Änderung erneut geöffnet.
- [ ] **Export auf einem zweiten Rechner bestätigen.** Der Job `standalone` lädt ausschließlich den erzeugten Export samt Prüfskript auf einen eigenen Ubuntu-Runner. Ein erfolgreicher Lauf mit Installation, Kompilierung und API-Test steht aus.

### P1 lokal wiederholen

PowerShell im Projektverzeichnis mit installierten Abhängigkeiten und Playwright-Chromium ausführen. Für die isolierte Prüfung des Exports Python 3.12 verwenden.

```powershell
$env:CLUB_EXPORT = Join-Path (Get-Location) 'club-export.local'
npm test
npm run test:e2e
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- --nocapture
npm run tauri -- build --debug --no-bundle
py -3.12 -m venv club-venv.local
.\club-venv.local\Scripts\python.exe -m pip install -r .\club-export.local\requirements.txt httpx
.\club-venv.local\Scripts\python.exe -m compileall -q .\club-export.local
.\club-venv.local\Scripts\python.exe .\club-export.local\verify_club.py
```

Vier Tests der früheren Server-Bridge werden nur bei vorhandenem Servercode ausgeführt. Die projektweite TypeScript-Prüfung ist weiterhin fehlerhaft.

## P2 – Wartbarkeit und Mehrsprachigkeit

- [x] **Abhängigkeiten und Typen bereinigen.** Von 35 gemeinsam deklarierten Paketen bleibt nur `@types/node` in identischer Version. Tauri-CLI und Playwright liegen im Stammverzeichnis, die Anwendungsabhängigkeiten im Frontend. Projektverlauf, Beziehungen und Formularbereinigung sind typisiert. Die Regressionstests prüfen auch das Löschen und Wiederherstellen verknüpfter Felder.
  - Beide npm-Abhängigkeitsbäume und Lockfiles geprüft. Frontend-Produktionsbuild und Tauri-Debug-Build ohne Installer erfolgreich. 48 Vitest-Tests und beide Playwright-Tests bestanden. Vier Tests der fehlenden Server-Bridge blieben übersprungen.
  - Die Zahl der TypeScript-Fehler sank von 82 auf 37. Alle verbleibenden Meldungen waren bereits vor dieser Bereinigung vorhanden.

### Mehrsprachigkeit & i18n-Konsistenz (DE / EN / ...)

> **Hintergrund:** Bei umgestellter App-Sprache (z. B. Englisch) erscheinen noch einzelne fest einprogrammierte deutsche Texte in Ribbons, Vorlagen und Untermenüs.

- [ ] **Create → Table → „Vorlagen“ (`CreateTab.tsx` / `tableTemplateService.ts` / `IndustryTemplatesModal.tsx`):**
  - Alle Tabellen-Vorlagen und deren Kategorien/Beschreibungen über `i18next` (`t(...)`) mehrsprachig machen (aktuell sind alle Vorlagen auf Deutsch hinterlegt).
- [ ] **DACH Vorlagen Hub (`DachTemplateHubModal.tsx` & `Ribbon`):**
  - Titel, Kategorien, Beschreibungen und Template-Karten im DACH Vorlagen Hub an die gewählte App-Sprache anpassen (`t(...)`-Keys in `frontend/locales/` ergänzen).
- [ ] **External Data (`ExternalDataTab.tsx`):**
  - Gruppenbezeichnungen und Buttons überprüfen und über `t(...)` lokalisieren:
    - *Baustelle Offline-Sync*
    - *Baubranche & Schnittstellen* (`GAEB / DATANORM / ZUGFeRD`)
    - *Multi-DB Sync & Replikation*
    - *Lokaler Import & Export* / *Cloud & APIs* / *No-Code & Webhooks* / *Speichern & Sichern*
- [ ] **Deploy & Generator → „Run Locally“ (`CloudBridgeGroups.tsx` / `EcosystemRibbonGroups.tsx` / `CoreOpsGroups.tsx`):**
  - Alle Untermenüs (`RibbonDropdownButton`-Items: Titel, Beschreibungen, Badges & `menuHeader`) von festem Deutsch auf `t(...)`-Übersetzungen umstellen, damit bei *Run Locally* / *Bereitstellung* auch die Submenüs zur gewählten Sprache passen.

## P3 – Generatoren und Open-Source-Veröffentlichung

- [ ] **Generierung reproduzierbar machen.** JSON-Schema validieren, Layoutänderungen separat anwenden und bei erneuter Generierung individuelle Änderungen schützen. Identische Eingaben müssen identische Ausgaben liefern.
- [ ] **Automatisierung erproben.** Generator ohne Oberfläche per CLI ausführbar machen. Danach inkrementelle Generierung, MCP-Anbindung und eine kompakte Beschreibungssprache anhand eines Referenzprojekts bewerten.
- [ ] **Tokenverbrauch messen.** Dieselben Anforderungen mit KI allein und mit DB Studio plus KI umsetzen. Ergebnisse mit denselben Funktionstests prüfen und tatsächliche Tokenzahlen dokumentieren.
- [ ] **Open-Source-Start vorbereiten.** Entwicklerdokumentation, Beitragsleitfaden, Plugin-Schnittstellen, Beispielprojekte und öffentliche Roadmap bereitstellen.

---

## Erledigte Aufgaben

### 🚀 Lokaler Runner & Shared Runtimes (`src-tauri/src/runtimes/`)
- [x] **PHP-, Laravel- & Python-Starter im `process_launcher.rs` ergänzen:** Lokales Starten für PHP (`php -S 127.0.0.1:<port>` bei `index.php`/`public/index.php`), Laravel (`php artisan serve` + optional `composer install`/`.env`) und Python (`uvicorn`/`python` + `.venv`-Prüfung) implementieren.
- [x] **`vue-vite`-Pool in `Shared_Runtimes` (`stacks.rs` & `deployer/fs_helpers.rs`):** Eigenen zentralen Pool für Vue 3 (`vue`, `vue-router`, `pinia`, `lucide-vue-next`, `@vitejs/plugin-vue`, `vue-tsc`, `vite`, `tailwindcss`) anlegen und bei Vue-Projekten statt `react-vite` verknüpfen.
- [x] **Dynamisches Nachinstallieren von Extra-Paketen (`deployer/fs_helpers.rs`):** Wenn eine Projekt-`package.json` benutzerdefinierte oder zusätzliche Pakete (`customNpmPackages`) enthält, die noch nicht im `Shared_Runtimes`-Pool liegen, diese gezielt per `npm install --no-save` im Pool nachinstallieren statt nur die statische `stack_package_json` auszuführen.
- [x] **Automatische Port-Freigabe vor Neustart (`deployer/process_launcher.rs`):** Vor dem Starten von Backend/Frontend prüfen, ob der Zielport noch durch einen alten Runner-Prozess blockiert ist (`EADDRINUSE` vermeiden).
- [x] **Backstage `build_local_tauri_app` (`packaging.rs`):** Automatisch `Backend\*\src-tauri` erkennen und `npm run tauri:build` (inkl. `copy-dist.js`) unterstützen, damit auch der Root-Exportordner direkt gebaut werden kann.

### 🎨 Generierte Frontends & Tauri-Parität (`frontend/utils/generators/`)
- [x] **Angular- & Vue-Parität für Tauri-Offline-Modus & Exports:**
  - `save_export_file`-Anbindung (XLSX/PDF direkt in `Downloads` statt blockiertem WebView2-Blob-Download) auch in den Angular- und Vue-Generatoren ergänzen.
  - `execute_local_query` (Tauri SQLite) und IndexedDB-Offline-Fallback für Abfragen auch in `vueGenerator.ts` (und `angular/services.ts`) ergänzen.
