# Export-Spezifikation & Testabdeckung (E1 / E3 / E4)

Stand: 27.12.2026 · DB Studio Pro 2.5.0

Dieses Dokument legt den getesteten Export-Umfang für die ersten Feedback-Kontakte fest (**E1**), beschreibt das Verhalten bei wiederholter Code-Generierung (**E3**) und dokumentiert ehrlich die aktuelle Testabdeckung pro Stack (**E4**).

---

## 1. Definierte Export-Varianten (E1)

### A) Allgemeines Feedback – Vereinsdemo (Python / FastAPI + SQLite)
- **Referenzprojekt:** `Club` (`Members` 1:N `Dues`, synthetische Daten: 2 Mitglieder, 3 Beiträge, Summe `7.075` Cent)
- **Generator:** `frontend/utils/generators/pythonGenerator.ts` (FastAPI + SQLAlchemy 2 Async + Pydantic v2)
- **Datenbank:** SQLite (`sqlite+aiosqlite`, `PRAGMA foreign_keys=ON`, `ondelete="RESTRICT"` standardmäßig, HTTP `400` bei ungültigen Fremdschlüsseln, HTTP `409 Conflict` beim Löschen referenzierter Datensätze)
- **Zielumgebung:** Python 3.12 (Windows / Linux / macOS)
- **Start & Prüfung (ohne DB Studio):** Siehe [docs/Vereinsdemo.md](Vereinsdemo.md) und [scripts/verify_club.py](../scripts/verify_club.py):
  ```powershell
  py -3.12 -m venv .venv
  .\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx
  .\.venv\Scripts\python.exe verify_club.py
  $env:DATABASE_URL = 'sqlite+aiosqlite:///./club-demo.db'
  .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 5050
  ```

### B) IONOS / Deploy Now Feedback – Laravel-Export
- **Konkrete gewählte Variante:** **Standard Laravel 11 REST-API + Blade/Frontend-Anbindung** über `frontend/utils/generators/laravelGenerator.ts` *(bewusste Abgrenzung zur separaten Admin-Panel-Variante `phpLaravelFilamentGenerator.ts`)*.
- **Zielumgebung:** PHP 8.2 / 8.3 (mit `pdo_sqlite` oder `pdo_mysql`), Composer 2, optional Node.js 22+ für Frontend-Assets.
- **Datenbank:** SQLite (lokaler Schnellstart) oder MySQL 8.x (Deployment).
- **Vorgesehene Startbefehle im leeren Export-Ordner (vor Versand in E2 separat zu verifizieren):**
  ```bash
  composer install
  cp .env.example .env
  php artisan key:generate
  php artisan migrate --seed
  php artisan serve --port=8000
  ```
- **Hinweis für den Kontakt:** Solange **E2** (separater End-to-End-Lauf des Laravel-Exports in einem leeren Ordner) noch nicht protokolliert ist, gilt die Laravel-Variante als *erzeugt & statisch geprüft*, noch nicht als *end-to-end gestartet*.

---

## 2. Determinismus & Schutz bei Neugenerierung (E3)

- **Deterministische Ausgabe:** Mehrfaches Exportieren desselben Modells in leere Ordner erzeugt **byte-identische Dateilisten und Dateiinhalte** (nachgewiesen in `frontend/tests/club.test.ts` → `E3: produces byte-identical files across repeated exports and isolates model field changes`).
- **Gezielte Modelländerungen:** Das Hinzufügen eines Felds in `Members` verändert ausschließlich `models/members.py`, `schemas/members.py` und `seed.sql`.
- **Überschreibungsschutz & Wiederherstellung:** Der native Ordner-Exporter `write_generated_project_tree` (`src-tauri/src/ops/zip_native.rs`) verweigert standardmäßig (`allow_overwrite = false`) das Überschreiben bestehender Dateien und bricht vor dem ersten Schreibvorgang mit klarer Konfliktliste ab. Wird Überschreiben ausdrücklich bestätigt (`allow_overwrite = true`), legt DB Studio vorab automatisch eine Sicherungskopie aller betroffenen Dateien unter `.dbstudio-backup-<timestamp>/` an (nachgewiesen im Rust-Test `ops::zip_native::tests::write_generated_project_tree_blocks_overwrite_by_default_and_backs_up_on_confirmed_overwrite`).
- **Empfohlener Arbeitsablauf:** Für saubere Weiterentwicklung generierten Code in einen neuen Ordner oder ein Git-Repository exportieren und spätere Modelländerungen per Diff / Branch übernehmen.

---

## 3. Testabdeckung pro Stack (E4)

Abgeglichen mit der GitHub-Actions-Pipeline [.github/workflows/desktop.yml](../.github/workflows/desktop.yml):

| Stack / Generator | Erzeugt (Unit-Test) | Syntax / Build geprüft | Gestartet | Mit Daten getestet | CI-Job (`desktop.yml`) | Offene Grenzen |
| --- | --- | --- | --- | --- | --- | --- |
| **Python / FastAPI** (`pythonGenerator.ts`) | Ja (`club.test.ts`) | Ja (`python -m compileall`) | Ja (`TestClient` / `uvicorn`) | Ja (`verify_club.py`: CRUD, FK `400`, Delete `409`/`204`, Views, Neustart) | `desktop` + `standalone` (Ubuntu, Python 3.12) | Keine Authentifizierung im Vereinsdemo-Export |
| **Laravel / PHP** (`laravelGenerator.ts`, `phpGenerator.ts`) | Ja (`codeGenerators.test.ts`, `sqlTypes.test.ts`) | Teilweise (Struktur & Typ-Zuordnung) | **Noch offen (E2)** | **Noch offen (E2)** | Nur Generator-Unit-Tests in `desktop` | Separater `composer install` + `artisan migrate` + CRUD-Lauf steht aus |
| **.NET 10 / C#** (`dotnet10Generator.ts`, Blazor/MudBlazor/MAUI) | Ja (`codeGenerators.test.ts`) | Manuell lokal (`dotnet build`, 0 Fehler für Blazor/MudBlazor/MAUI) | Manuell lokal geprüft | Manuell lokal geprüft | Nur Generator-Unit-Tests in `desktop` | Noch kein automatischer `dotnet build`/`dotnet test`-Job in CI |
| **Node.js / Express** (`nodeGenerator.ts`) | Ja (`codeGenerators.test.ts`, `sqlTypes.test.ts`) | Struktur & TypeORM-Typen geprüft | Noch nicht automatisiert | Noch nicht automatisiert | Nur Generator-Unit-Tests in `desktop` | Noch kein separater Standalone-CI-Job |
| **Frontends (React, Vue, Angular Classic & Modern)** | Ja (`excelDependencies.test.ts`) | SheetJS `0.20.3` & Export-/Import-Guards geprüft | Manuell lokal (React/Tauri) | Excel-Roundtrip in `excelDependencies.test.ts` | Vitest + Playwright (`club.spec.ts`, `access.spec.ts`) | Manueller Browser-Download-Check in Vue & beiden Angular-Vorlagen optional |
