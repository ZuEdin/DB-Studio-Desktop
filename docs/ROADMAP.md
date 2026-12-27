# Öffentliche Roadmap – DB Studio Pro Desktop

Stand: 27.12.2026 · Version 2.6.0

Diese Roadmap zeigt transparent, welche Meilensteine bereits abgeschlossen und getestet sind und welche Schwerpunkte für die nächsten Ausbaustufen geplant sind. Es handelt sich um eine priorisierte Reihenfolge ohne verbindliche Liefertermine.

---

## Bereits erreicht (Stand 2.6.0)

- **Datenintegrität & Access-Migration (P0 komplett):** Vollständiges Lesen ohne 500er-Limit (Browser `mdb-reader` & Windows-OLEDB bis 10.001 Zeilen/Tabelle), explizite Lesefehler-Meldungen, nativer Prozessabbruch (`access_cancel_native_oledb`), exakte Zahlen/Datum/Uhrzeit-Übernahme, Primärschlüssel-/Beziehungsprüfung, JSON-Prüfbericht sowie atomares Speichern mit SHA-256-Backups ([Access-Prüfung](Access-Pruefung.md)).
- **Excel-Import & Export:** Web-Worker-Verarbeitung, getestete Belastungsgrenze bis 100.000 Zeilen, gepinntes SheetJS `0.20.3` in React, Vue, Angular Classic & Angular Modern inkl. State-Reset bei beschädigten Dateien.
- **Typkatalog & Dialekte:** Vereinheitlichte Datentypen für SQLite (inkl. `STRICT`), MySQL und Microsoft SQL Server inkl. Präzision/Skala, `UNSIGNED`, `ENUM`/`SET` und Kompatibilitätshinweisen.
- **Eigenständige Code-Exporte (getestete Referenzpfade):**
  - **Python / FastAPI + SQLite:** Vollständiger CRUD-, FK-(`400`), Löschschutz-(`409`/`204`), View- und Neustart-Test (`verify_club.py`, CI-Job `standalone`).
  - **Laravel 12 REST-API:** Vollständiger Bootstrap (`artisan`, `bootstrap/app.php`, `public/index.php`), deterministische & FK-sortierte Migrationen, CRUD-, FK-, Löschschutz- und Neustart-Test lokal verifiziert ([Export-Spezifikation](Export-Spezifikation.md)).
  - **Determinismus & Überschreibungsschutz:** Wiederholte Exporte erzeugen byte-identische Dateien; `write_generated_project_tree` warnt vor Überschreiben und legt bei Bestätigung automatische Backups unter `.dbstudio-backup-*` an.

---

## Kurzfristig (Beta-Stabilisierung & erstes Feedback)

- **Offline- & Frischsystem-Abnahme:** Vollständiger Offline-Export ohne Netz sowie Installer-/Deinstallations- und Standalone-Starttest auf einem zweiten, sauberen Windows-System.
- **Weitere Datenbankserver-Praxistests:** Direkter Roundtrip auf MySQL 8.4 sowie nativem `JSON`/`VECTOR` auf unterstützten SQL-Server-Versionen.
- **Erste betreute Praxisversuche:** 3 reale Durchläufe mit synthetischen Daten und externen Entwicklern (Ziel: eigenständiger Start innerhalb einer Stunde).

---

## Mittelfristig (Verlustfreie Weiterentwicklung & Plattformen)

- **Inkrementelle & verlustfreie Neugenerierung:** Klare Trennung von generierten Basisklassen und benutzerdefiniertem Code (Partial Classes / Extension-Hooks / Diff-Vorschau), sodass manuelle Anpassungen bei späteren Modelländerungen dauerhaft erhalten bleiben.
- **Ausbau der CI-Testabdeckung:** Automatisierte Build- und CRUD-CI-Jobs für Laravel/PHP, .NET 10 und Node.js zusätzlich zum bestehenden Python-`standalone`-Job.
- **Komplexe Referenzfälle:** Lagerbewegungen, Aufträge mit Positionen, mehrseitige Berichte mit Gruppierungen/Seitenumbrüchen und parallele Änderungen.
- **Native Builds für Linux & macOS:** Eigene CI-Builds und Smoke-Tests für `.deb`/`.AppImage` und `.dmg`/`.app`.

---

## Langfristig (Ökosystem & Enterprise)

- **Erweiterbares Plugin-Ökosystem:** Ausbau der [Plugin-API](PLUGIN_API.md) inkl. Generator-SDK und signiertem Community-Katalog.
- **CLI & Automatisierung:** Headless-CLI / Schema-Validierung für automatisierte Projekt-Regenerierung in bestehenden DevOps-Pipelines.
- **Rollen, RBAC & Audit-Trails:** Durchgängige, getestete Benutzer-/Rechtekonzepte für generierte Backends und Multi-User-Szenarien.
