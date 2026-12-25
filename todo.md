# DB Studio Pro – Entwicklungs-TODO

Die Reihenfolge folgt dem Risiko für bestehende Daten und den technischen Abhängigkeiten. Grundlage ist das [Review zu Version 2.5.0](review.md) (Commit `e111aa4`). Die Befunde mit Tests am aktuellen Stand prüfen und jeden behobenen Fehler durch einen Regressionstest absichern.

<a id="finalreview"></a>

## Finalreview vom 25.12.2026 – nächste Schritte

Grundlage ist das [eigene Review](review%20final.md). Die folgenden Punkte ergänzen den bisherigen Arbeitsstand. Die älteren Häkchen beziehen sich auf die damals geprüften Funktionen.

### P0 – vor dem Import fremder Arbeitsmappen

- [x] **Teilimporte sperren.** Bei Erstwahl und Blattwechsel prüft [sheetData.ts](frontend/features/tools/excel-import/sheetData.ts) die geladene, gemeldete und erwartete Zeilenzahl. Bei Abweichung zeigt der Assistent die Zahlen an und verwirft die Zuordnung.
- [x] **Spalten eindeutig zuordnen.** [Rust](src-tauri/src/db/excel_native.rs) überträgt Zellen nach Position. Der Assistent vergibt eindeutige Zielnamen und blockiert manuell erzeugte Duplikate. Eine echte XLSX-Testdatei enthält „Betrag“, „ Betrag “ sowie einen leeren Kopf neben „Spalte_1“.
- [x] **Vollständiges Blatt importieren.** Der Assistent fordert über denselben Rust-Befehl die gesamte ermittelte Datenmenge an. Nur die Anzeige ist auf fünf Beispielzeilen begrenzt. [React-Tests mit simulierten IPC-Antworten](frontend/tests/excelImport.test.tsx) prüfen 9.999, 10.000 und 10.001 Zeilen, letzte ID, Cent-Summe und Abbruch während der Sicherung. Das Blatt liegt vollständig im Arbeitsspeicher. Ein manueller Desktop-Test mit großer Mappe steht aus.
- [x] **Excel-Lesepfade absichern.** Der native Lesepfad nutzt calamine. Browser-Assistent und API-Import verwenden SheetJS CE 0.20.3 und [gemeinsame Eingabeprüfung](frontend/features/tools/excel-import/readWorkbook.ts). [Tests](frontend/tests/excelDependencies.test.ts) für XLS, XLSX, Datum, Leerzellen, Umlaute, beschädigte Dateien und CSV bestanden.
- [x] **Generatoren mitprüfen.** React, Vue und beide Angular-Vorlagen verwenden dieselbe Paketquelle wie das Studio. Alle vier generierten Manifeste wurden separat installiert. [Paket- und Dateitests](scripts/verify-excel-exports.mjs) bestanden. Die gemeinsamen Laufzeiten einschließlich Tauri prüfen die Version vor dem Verknüpfen. [Update-Anleitung für frühere Exporte](docs/EXCEL_UPDATE.md).
- [ ] **Oberflächen der Exporte prüfen.** Je eine generierte Anwendung starten und einen Excel-Download über die Oberfläche überprüfen. In der React-Aktualisierungsabfrage zusätzlich eine beschädigte Datei nach einem gültigen Import auswählen und sicherstellen, dass keine alten Daten übernommen werden.

### P1 – vor der öffentlichen Beta

- [x] **SMTP-Test korrigieren.** Der native Aufruf verwendet `text`. [Zwei simulierte Fehlerfälle](frontend/tests/smtpSettings.test.tsx) prüfen jeweils einen Versandaufruf und die sichtbare Originalmeldung. Keine echte E-Mail versendet.
- [x] **Typprüfung verbindlich machen.** Die 35 Diagnosen aus dem Finalreview sind behoben. `npm run lint` läuft lokal mit einem Node-Speicherlimit von 6.144 MiB erfolgreich durch und ist im [Desktop-Workflow](.github/workflows/desktop.yml) vor Vitest eingetragen. Der externe Lauf steht aus.
- [x] **Bericht und Projektsicherung prüfen.** Der [Vereinstest](e2e/club.spec.ts) prüft den erzeugten PDF-Inhalt einschließlich 4.200 Cent mit simuliertem Tauri-Dialog und Schreibzugriff. Der [Browser-Smoke-Test](e2e/smoke.spec.ts) prüft die heruntergeladene Projektdatei. Die Titelleiste verwendet denselben lokalen Sicherungsweg wie der Projektexport. Die automatische Kopie in die Zwischenablage und der Server-Fallback entfallen.
- [x] **Vereinsdemo lokal durchgängig prüfen.** Der [Excel-Assistent](frontend/tests/club.test.ts) liest beide Blätter. Das Vereinsschema ergänzt Formulare, Berichte und die Beziehung. Der [Rust-Test](src-tauri/src/ops/backups.rs) vergleicht den nativen Excel-Import mit SQLite, sichert die zurückgelesenen Zeilen und stellt das Projekt mit neuer ID wieder her. Die [API-Prüfung](scripts/verify_club.py) bestätigt für die Kopie zwei Mitglieder, drei Beiträge und 7.075 Cent, davon 4.575 für Müller und 2.500 für O'Neil. Das entpackte ZIP lief in einer frischen Python-3.12-Umgebung. [Startanleitung](docs/Vereinsdemo.md). Der externe Zweitrechner-Test bleibt unten offen.
- [ ] **Neue Beitragszuordnungen validieren.** Die Demo prüft vorhandene Zuordnungen. Für neue Beiträge eine unbekannte Mitgliedsnummer bei POST und PUT ablehnen und das Verhalten beim Löschen eines Mitglieds mit Beiträgen festlegen.
- [x] **Sprachen absichern.** [Sprachtests](frontend/tests/i18nConsistency.test.ts) vergleichen das Register mit einer unabhängigen Liste aller 18 Sprachen. Ein Negativtest entfernt `zh-CN` aus der geprüften Liste.
- [ ] **Veröffentlichung vorbereiten.** Hinweise für Studio, Vorlagen und generierten Code in beiden Lizenzfassungen abgleichen. Im gebauten Installer die mitgelieferten Drittanbieterhinweise prüfen. Beta-Grenzen und Anleitung für die Vereinsdemo veröffentlichen.

### P2 – nach erfolgreicher Demo

- [ ] **Bedarf prüfen.** Drei betreute Versuche mit synthetischen Daten durchführen. Zeit bis zum unabhängigen Start, Hilfestellungen und fehlende Funktionen protokollieren. Entscheidungskriterium im Finalreview anwenden.
- [ ] **Ersten Generatorvergleich aus P3 vorziehen.** Vereinsprojekt zweimal in leere Ordner exportieren und Dateilisten sowie Inhalte vergleichen. Danach ein Feld ergänzen und prüfen, ob eine eigene Erweiterung erhalten bleibt.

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
npm run lint
npm test
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib -- --nocapture
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib club_excel_sqlite_restore -- --ignored
$env:CLUB_RESTORED = $env:CLUB_EXPORT
npm --prefix frontend run test -- tests/club.test.ts
$env:CLUB_EXPORT = Join-Path $env:CLUB_RESTORED 'standalone'
Remove-Item Env:CLUB_RESTORED
npm run test:e2e
npm run tauri -- build --debug --no-bundle
py -3.12 -m venv club-venv.local
.\club-venv.local\Scripts\python.exe -m pip install -r "$env:CLUB_EXPORT/requirements.txt" httpx
.\club-venv.local\Scripts\python.exe -m compileall -q $env:CLUB_EXPORT
.\club-venv.local\Scripts\python.exe "$env:CLUB_EXPORT/verify_club.py"
Remove-Item Env:CLUB_EXPORT
```

Lokaler Stand nach dem Finalreview vom 25.12.2026 — Typprüfung und Frontend-Produktionsbuild erfolgreich, 93 Vitest-Tests im ersten Lauf, ein separater Vitest-Test für die wiederhergestellte Kopie, 20 Rust-Tests und neun Playwright-Tests bestanden. Vier Tests der früheren Server-Bridge werden nur bei vorhandenem Servercode ausgeführt. Ältere Messwerte unten dokumentieren die jeweiligen Zwischenstände.

## P2 – Wartbarkeit und Mehrsprachigkeit

- [x] **Abhängigkeiten und Typen bereinigen.** Von 35 gemeinsam deklarierten Paketen bleibt nur `@types/node` in identischer Version. Tauri-CLI und Playwright liegen im Stammverzeichnis, die Anwendungsabhängigkeiten im Frontend. Projektverlauf, Beziehungen und Formularbereinigung sind typisiert. Die Regressionstests prüfen auch das Löschen und Wiederherstellen verknüpfter Felder.
  - Beide npm-Abhängigkeitsbäume und Lockfiles geprüft. Frontend-Produktionsbuild und Tauri-Debug-Build ohne Installer erfolgreich. 48 Vitest-Tests und beide Playwright-Tests bestanden. Vier Tests der fehlenden Server-Bridge blieben übersprungen.
  - Die Zahl der TypeScript-Fehler sank von 82 auf 37. Alle verbleibenden Meldungen waren bereits vor dieser Bereinigung vorhanden.

### Mehrsprachigkeit und i18n-Konsistenz

- [x] **Create → Table → Vorlagen.** Menü, Katalog, Branchenvorlagen und Suche verwenden übersetzte Texte. Auch Rechnungsvorlagen sind im Menü verfügbar. Die beiden Steuersatzvorlagen haben eindeutige IDs. Tabellen- und Feldnamen bleiben sprachunabhängig. Eigene Beschreibungen bleiben erhalten. Automatisch erzeugte Beschreibungen neuer Vorlagen, Importfehler und Erfolgsmeldungen folgen der App-Sprache.
- [x] **DACH Vorlagen Hub.** Ribbon, Kategorien, Karten, Kennzeichnungen, Detailansicht und Suche verwenden die gewählte Sprache.
- [x] **External Data.** Gruppen, Schaltflächen und Import-/Exportmenüs einschließlich Baustellen-Synchronisierung und Bauschnittstellen lokalisiert.
- [x] **Deploy & Generator → Run Locally.** Menüüberschriften, Einträge, Beschreibungen und Statusanzeigen für Tauri, lokale Bridge und PHP-Relay sowie die übrigen Bereitstellungsmenüs lokalisiert.

[Vitest](frontend/tests/catalogTranslations.test.tsx) prüft Deutsch, Englisch, Französisch, Italienisch, Bosnisch und Norwegisch ohne deutschen Sprachfallback. [Playwright](e2e/catalog.spec.ts) prüft alle vier Bereiche auf Englisch. Insgesamt 56 Vitest-Tests bestanden, vier Server-Bridge-Tests übersprungen. Alle drei Playwright-Tests und der Frontend-Produktionsbuild waren erfolgreich. Die 37 TypeScript-Fehlermeldungen sind gegenüber dem vorherigen Stand unverändert.

### P2 – Projektweite Prüfung der Schaltflächen

Ausgangsstand der React-Oberfläche am 24.12.2026, ohne generierte Apps. Unter 2.308 Button-Stellen enthielten 811 feste Texte einschließlich technischer Begriffe. 50 Schlüssel fehlten in allen Sprachen, drei in einzelnen Sprachen. Bei 29 weiteren Schlüsseln stand in allen Sprachen derselbe deutsche Text. Die Gruppen überschneiden sich.

Je Bereich Beschriftungen, Tooltips, Menüs und vorhandene ARIA-Texte in DE, EN, FR, IT, BS und NO ohne Fallback prüfen. Eigennamen, technische Kennungen und Nutzerdaten erhalten.

- [x] **Ribbon** einschließlich Gruppen, Untermenüs und dynamischer Beschriftungen. Die erneute Suche fand keine festen Button-Texte und keine fehlenden statischen Schlüssel. Plug-in-Namen und benutzerdefinierte Beschriftungen bleiben erhalten.
- [x] **Fehlende Button-Schlüssel** in allen sechs Sprachen ergänzen oder auf vorhandene Schlüssel umstellen. Die erneute Prüfung aller 2.308 Stellen fand keine fehlenden statischen Schlüssel.
- [x] **Allgemeine Komponenten** einschließlich App-Kopfzeile, Arbeitsbereich und Kontextmenüs. Direkte Texte und Symbolbuttons geprüft.
- [x] **Berichte und Druck** einschließlich der 40 fehlenden Schlüssel. Schlüssel, Formelbeschriftungen und Symbolbuttons geprüft. Produktnamen, Drucksysteme und Min/Max bleiben unverändert.
- [x] **Backend** einschließlich der 29 unverändert deutschen Übersetzungen. Zusätzlich 68 aus Englisch übernommene Einträge für FR, IT, BS und NO übersetzt. Alle statischen Schlüssel und Platzhalter geprüft.
- [x] **Backstage und Projekte**. Auch Datenbankauswahl und Startmodi lokalisiert.
- [x] **Tabellen, Beziehungen und Schema-Vergleich**. Technische Kennungen und Beispielnummern beibehalten.
- [x] **Formulare und Formular-Designer**. Formelhinweise und Vorlagen übersetzt. Die Formelsyntax und die Feldnamen bleiben erhalten.
- [x] **Seiten und Seiten-Designer**. Auch Stil-, Farb- und Ausrichtungsoptionen sowie Standardaktionen lokalisiert.
- [x] **Tools und Schnittstellen**. Import-, Export-, Synchronisierungs- und Git-Aktionen geprüft. Technische Kürzel und Befehle bleiben erhalten.
- [x] **Weitere Module** einschließlich Access-Migration, Generatoren, OpenAPI, Runner, Scheduler, WordPress und Workflows. Direkte Texte, Schaltflächen zum Schließen und weitere Symbolbuttons geprüft.
- [x] **Dynamische Beschriftungen und Symbolbuttons** prüfen und echte Textlücken schließen. AST-Prüfung über alle 753 UI-Dateien (ohne Generatoren) durchgeführt: 6 fehlende Sprachschlüssel in `resources.ts` (`app.description`, `ribbon.actions.query_update`), `ribbon.security`, `sidebar.multi_import`, `sidebar.schema_diff`, `mid_mod.schema_diff.title` sowie 182 fehlende `reports.*`-Schlüssel in `reportsTranslations.ts` für DE, EN, FR, IT, BS und NO ergänzt.
- [x] **Automatisierte Prüfung** für fehlende Schlüssel, feste Texte und Platzhalter ergänzen und Regressionstests ausführen. [i18nConsistency.test.ts](frontend/tests/i18nConsistency.test.ts) prüft Vollständigkeit aller 6 Sprachen, identische `{{placeholder}}`-Variablen, alle statischen `t(...)`-Schlüssel sowie Button-Attribute und Symbolbuttons. 59 Vitest-Tests bestanden (4 Server-Bridge-Tests übersprungen), Frontend-Produktionsbuild erfolgreich.

### P2 – Weitere Übersetzungssprachen (Roadmap)

Bereits vorhanden (6 Sprachen): Deutsch (`de`), Englisch (`en`), Französisch (`fr`), Italienisch (`it`), **BKS – Bosnisch/Kroatisch/Serbisch** (`bs`, Umbenennung von „Bosnisch“) und Norwegisch (`no`).
Arabisch (`ar`) und weitere RTL-Sprachen bleiben vorerst ausgeschlossen, bis ein separates RTL-Layout-Testing (Ribbon, Tabellen, Designer) erfolgt.

- [x] **Sprachbezeichnung `bs` auf BKS umstellen.** „Bosnisch“ in der Sprachauswahl ([LanguageSelector.tsx](frontend/components/LanguageSelector.tsx)) und Dokumentation als **BKS** (Bosnisch / Kroatisch / Serbisch) umgestellt.
- [x] **Batch 1 – Europäische & globale Kernmärkte:**
  - [x] **Spanisch (`es`)** (Europa & Lateinamerika) — [es.ts](frontend/locales/generated/es.ts) (7.528 Schlüssel, in `resources.ts`, `i18n.ts` und `LanguageSelector.tsx` eingebunden; alle 60 Vitest-Tests bestanden)
  - [x] **Niederländisch (`nl`)** (Benelux / DACH-Nachbarmarkt) — [nl.ts](frontend/locales/generated/nl.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Polnisch (`pl`)** (Mittel-/Osteuropa) — [pl.ts](frontend/locales/generated/pl.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Portugiesisch (`pt` / `pt-BR`)** (Portugal & Brasilien) — [pt.ts](frontend/locales/generated/pt.ts) (7.528 Schlüssel, eingebunden und geprüft)
- [x] **Batch 2 – DACH-Nachbar- & Nordic-Abrundung:**
  - [x] **Schwedisch (`sv`)** — [sv.ts](frontend/locales/generated/sv.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Dänisch (`da`)** — [da.ts](frontend/locales/generated/da.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Tschechisch (`cs`)** — [cs.ts](frontend/locales/generated/cs.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Ukrainisch (`uk`)** — [uk.ts](frontend/locales/generated/uk.ts) (7.528 Schlüssel, eingebunden und geprüft)
- [x] **Batch 3 – Globale Reichweite & Open-Source-Community (P3):**
  - [x] **Japanisch (`ja`)** — [ja.ts](frontend/locales/generated/ja.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Chinesisch vereinfacht (`zh-CN`)** — [zh-CN.ts](frontend/locales/generated/zh-CN.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Koreanisch (`ko`)** — [ko.ts](frontend/locales/generated/ko.ts) (7.528 Schlüssel, eingebunden und geprüft)
  - [x] **Türkisch (`tr`)** — [tr.ts](frontend/locales/generated/tr.ts) (7.528 Schlüssel, eingebunden und geprüft)
- [x] **i18n-Prüfung mitziehen.** Alle 7 neuen europäischen Sprachen (`es`, `nl`, `pl`, `pt`, `sv`, `da`, `cs`) werden in [i18nConsistency.test.ts](frontend/tests/i18nConsistency.test.ts) und [catalogTranslations.test.tsx](frontend/tests/catalogTranslations.test.tsx) ohne Fallback geprüft (alle 66 Vitest-Tests bestanden, Produktionsbuild erfolgreich).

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
