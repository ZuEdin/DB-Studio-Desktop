# DB Studio Contract Test Standard (Generator-Parität)

**Version:** `1.0` · **Geltungsbereich:** `.NET 10`, `Laravel 12`, `Python/FastAPI`, `Node/Express`

Dieser Standard definiert das **verbindliche fachliche Verhalten** jeder von DB Studio Pro generierten REST-API, unabhängig vom gewählten Ziel-Stack.

---

## 1. Gemeinsamer Testvertrag

| Nr. | Vertragspunkt | Erwartetes Verhalten über alle 4 Backends |
| --- | --- | --- |
| **C1** | **Health & Metadaten** | `GET /api/health` liefert HTTP `200` mit JSON (`status: "ok"`). |
| **C2** | **Clean-Code-Routen** | Alle Entitätsrouten nutzen normalisierte `snake_case`-Namen (z. B. `/api/kunden`, `/api/bestellungen`). |
| **C3** | **Eingabevalidierung** | Fehlende Pflichtfelder oder ungültige Fremdschlüssel (z. B. `kunde_id = 9999`) werden mit HTTP `400` oder `422` abgelehnt (niemals `500`). |
| **C4** | **Referentielle Integrität** | Das Löschen eines Datensatzes mit bestehenden abhängigen Zeilen (z. B. Kunde mit Bestellungen) wird mit HTTP `409 Conflict` abgelehnt; Daten bleiben unverändert. |
| **C5** | **Fail-Closed Auth & RBAC** | Demo-Auth-Endpunkte antworten außerhalb von explizitem `ALLOW_DEMO_AUTH=true` mit HTTP `503`. Geschützte Endpunkte ohne Token liefern `401`, ohne Rolle `403`. |
| **C6** | **Tabellenerstellungsabfragen** | Einheitliche Endpunkte `/api/make-table`, `/{id}/preview`, `/{id}/execute`, `/{id}/target-data`, `/{id}/backups`, `/{id}/backups/{backupId}/data`, `/{id}/backups/{backupId}/restore`, `/{id}/history` mit Ownership-Prüfung, Transaktion, Backup-Rotation & Audit-Log. |
| **C7** | **Aktionsabfragen (`INSERT`/`UPDATE`/`DELETE`)** | Einheitlicher Vertrag `/api/action-queries` mit Pflicht-Dry-Run (`dryRunId`), Rollenprüfung und atomarer Transaktion. |

---

## 2. Ausführung

### A) Statische Generator-Parität (CI / Vitest)
```bash
npm --prefix frontend test -- --run tests/generatorContractParity.test.ts
```

### B) Live-Test einer laufenden generierten App

Nur gegen eine entbehrliche Testdatenbank ausführen. Der Test sendet POST und DELETE. Er erwartet einen Kunden mit ID 1, eine zugehörige Bestellung, eine Tabellenerstellungsabfrage und eine Aktionsabfrage. Für andere Feldnamen und Zugangsdaten stehen `--fk-field`, `--parent-id` und `--token` zur Verfügung.

```bash
node scripts/run-contract-tests.mjs --parent kunden --child bestellungen --base-url http://127.0.0.1:5050
```

### C) Lokale Testmatrix mit vier SQLite-Backends

Die folgenden Schritte erzeugen vier Testprojekte aus den TypeScript-Generatoren. In PowerShell ein neues Verzeichnis für jeden frischen Durchlauf verwenden. Die Testdaten enthalten zwei Kunden und eine Bestellung über 149,90 Euro. Es werden nur die generierten Testprojekte gestartet.

```powershell
$env:CONTRACT_EXPORT = Join-Path (Get-Location) 'contract-run.local'
npm --prefix frontend test -- --run tests/generatorContractParity.test.ts
$root = $env:CONTRACT_EXPORT
py -3.12 -m venv "$root/venv"
$env:CONTRACT_PYTHON = "$root/venv/Scripts/python.exe"
& $env:CONTRACT_PYTHON -m pip install -r "$root/python/Backend/ContractParityApp/requirements.txt"
dotnet build "$root/dotnet/Backend/ContractParityApp"
Push-Location "$root/node/Backend/ContractParityApp"
npm pkg set allowScripts.sqlite3=true --json
npm install --no-audit --no-fund
Pop-Location
Push-Location "$root/laravel/Backend/ContractParityApp"
php -d extension=fileinfo -d extension=pdo_sqlite C:/ProgramData/ComposerSetup/bin/composer.phar install --no-plugins --no-scripts
Copy-Item .env.example .env
php -d extension=fileinfo -d extension=pdo_sqlite artisan key:generate
New-Item database/database.sqlite -ItemType File
php -d extension=fileinfo -d extension=pdo_sqlite artisan migrate --seed --no-interaction
Pop-Location
node scripts/run-contract-matrix.mjs "$root"
```

Der Composer-Pfad gilt für die lokale Windows-Installation. Die Matrix startet die vier Prozesse nacheinander auf freien Loopback-Ports und beendet sie nach den Prüfungen. Die JSON-Ausgabe enthält HTTP-Status und Dauer je Fall. Bei Fehlern liefert der Prozess einen von null verschiedenen Exitcode.

**Prüfumfang der Live-HTTP-Matrix (`scripts/run-contract-matrix.mjs`).** C1 prüft den Statuswert (`status: "ok"`), C2 die zwei Listen mit verknüpften Daten, C3 und C4 die Ablehnung (`400`/`422` bzw. `409`) sowie unveränderte Datensätze. C5 prüft den gesperrten Demo-Login (`503`), die verweigerte anonyme Aktionsvorschau sowie explizit die Ablehnung gefälschter Bypass-Header (`X-User-Role: admin` und `Bearer dummy-jwt-token-for-admin` → `401`/`403`). C6 prüft die Liste und Bestellung 10 samt Betrag in der Vorschau. C7 prüft den Fehlergrund `preview_required` (`422`), die Aktionsvorschau und bei `DELETE`-Aktionen mit Treffern die reale Zeilenänderung plus `backupLabel`. Für autorisierte Testaufrufe signiert die Matrix ein echtes **HS256-JWT** mit einem pro Lauf erzeugten 256-Bit-`JWT_SECRET`.

**Aktuelle CI-Abdeckung nach Einstiegspunkt (Stand 02.01.2027):**
- **Klassischer Desktop-GUI-Export (`.github/workflows/desktop.yml` → `live-contract-matrix`):** Live-HTTP-Matrix `C1–C7` läuft für **`python`**, **`node`** und **`dotnet`**. **`laravel`** wird in der CI bislang nur statisch (`generatorContractParity.test.ts`) geprüft (lokal mit PHP + Composer über `scripts/run-contract-matrix.mjs` ausführbar).
- **Quick-CodeGen-Modal (`FullStackCodeGenModal`):** Experimentelle Prototyping-Vorlagen; nicht Teil der Live-HTTP-Contract-CI.
- **Rust-CLI (`dbstudio-cli` / `scripts/test-native-exports.mjs`):** 25 Live-HTTP-Checks je Stack laufen in der CI für **`python-react`**, **`node-angular`**, **`node-vue`** und **`dotnet-react`**; die CLI-Frontends sind explizit experimentelle Fragmente.

Offen bleiben u. a. die 401/403-Differenzierung mit einem externen Identitätsanbieter (OIDC/AD), die vollständige Backup-/Restore-Kette im Produktivbetrieb sowie Laravel in der automatisierten CI-Matrix.

### D) CLI-Strukturprüfung und Grenzen

14 Kriterien erfassen statische Befunde im frisch erzeugten Rust-Dateibaum. Das 15. Kriterium erfordert einen nachgewiesenen Frontend-Build und -Start. Ohne Ausführung steht es auf `NOT_RUN` und zählt nicht als erfüllt. Fehlt eine Frontend-Voraussetzung, lautet der Gesamtstatus unabhängig vom Prozentwert `FAIL`. Auch bei vollständiger Struktur bleibt der Status ohne Nachweis der Ausführbarkeit höchstens `WARN`. Die Browser-Vorschau bewertet separat die GUI-Dateien.

Alle fünf CLI-Frontends sind experimentell. Aktuell ist bei jedem Stack ein Fehlercode zu erwarten. Mit `--out <Verzeichnis>` schreibt die CLI zusätzlich `.dbstudio/quality-report.json` und `QUALITY_REPORT.md`. Das Verzeichnis dient nur als Ausgabeziel. Änderungen an einem früheren Export werden dabei nicht geprüft.

- `frontend.issues` benennt fehlende oder leere Dateien, ein ungültiges Paketmanifest, fehlende Abhängigkeiten sowie fehlende Build- und Startskripte.
- `frontend.build` und `frontend.start` bleiben `not_run`. Die CLI installiert keine Frontend-Pakete und führt keine npm-Skripte aus.
- `--run-analyzers` prüft zusätzlich den TypeScript-API-Client und je nach Stack Backend-Syntax oder den .NET-Backend-Build. Diese Ergebnisse stehen in `staticAnalyzers`.


```bash
dbstudio-cli quality-check projekt.dbsp --stack dotnet-react --run-analyzers
```
