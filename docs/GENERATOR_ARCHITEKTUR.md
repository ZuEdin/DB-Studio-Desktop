# Generator-Architektur: Schema, Schutz eigener Erweiterungen & Bewertung (P3)

Stand: 27.12.2026 · Referenzprojekt: Vereinsdemo (`Club`)

Dieses Dokument fasst die Umsetzung der Generator-Härtung sowie die Architektur-Bewertung zu **CLI**, **inkrementeller Generierung**, **MCP** und **kompakter Beschreibungssprache (DSL)** zusammen.

---

## 1. JSON-Schema-Validierung & Layout-Trennung

- **Kanonisches Schema:** [docs/schemas/dbsp-project.schema.json](schemas/dbsp-project.schema.json) (JSON Schema Draft 2020-12).
- **Laufzeit-Validator:** `frontend/utils/generators/projectSchemaValidator.ts` (`validateProjectSchema`) prüft vor dem Export Pflichtfelder, eindeutige Tabellen-/Feldnamen, gültige Beziehungs-Referenzen und Port-Grenzen.
- **Trennung von Datenmodell und Layout:** `extractLayoutSnapshot` und `applyLayoutSnapshot` erlauben es, visuelle Artefakte (`layout`, `tableGroups`, `forms`, `reports`) unabhängig vom relationalen Schema (`tables`, `relationships`, `data`) zu sichern und nach Modelländerungen erneut anzuwenden.
- **Nachweis:** `frontend/tests/projectSchema.test.ts`.

---

## 2. Schutz eigener Erweiterungen bei Neugenerierung

In `src-tauri/src/ops/zip_native.rs` (`write_generated_project_tree`) wurde ein **SHA-256-Manifest-Mechanismus** implementiert:
1. Jeder Export schreibt `.dbstudio-manifest.json` mit SHA-256-Prüfsummen aller generierten Dateien.
2. Bei `protect_custom_files = true` vergleicht der Exporter vor dem Schreiben jede Zieldatei gegen ihren Manifest-Hash:
   - **Unveränderte generierte Dateien** (Hash stimmt überein) werden automatisch aktualisiert.
   - **Manuell bearbeitete Dateien** (Hash weicht ab) werden **nicht überschrieben** (`protected_files`), sondern die neue Vorlage wird als Diff-Referenz unter `.dbstudio-generated/<rel>` abgelegt.
3. Bei `allow_overwrite = false` (Standard) blockiert der Exporter bereits vor dem ersten Schreibvorgang mit Konfliktliste; bei `allow_overwrite = true` entsteht vorab eine vollständige Sicherung unter `.dbstudio-backup-<timestamp>/`.
- **Nachweis:** `ops::zip_native::tests::write_generated_project_tree_protects_custom_modified_files_and_updates_unmodified_files`.

---

## 3. Bewertung am Referenzprojekt `Club`: CLI, Inkrementelle Generierung, MCP & DSL

| Option | Nutzen am Referenzprojekt `Club` | Aufwand / Risiko | Empfehlung |
| --- | --- | --- | --- |
| **Inkrementelle Generierung (Manifest + `.dbstudio-generated/`)** | **Sehr hoch:** Löst das zentrale Codegen-Problem (eigenen Code bei Modelländerungen behalten). | Gering (bereits in `zip_native.rs` umgesetzt). | **Umgesetzt & beibehalten.** Als nächsten Schritt 3-Wege-Diff-Ansicht im UI ergänzen. |
| **Headless CLI (`dbstudio-cli generate --project Club.dbsp --stack python`)** | **Hoch:** Ermöglicht deterministische Regeneration in CI/CD und Git-Hooks ohne GUI. | Mittel (Generator-Funktionen sind bereits reine TS-Funktionen ohne DOM). | **Als Nächstes nach erstem Feedback priorisieren.** |
| **MCP-Server (Model Context Protocol)** | **Mittel:** KI-Assistenten könnten Schema-Infos aus `.dbsp` direkt abfragen statt ganze JSON-Dateien einzulesen. | Mittel (eigener Server-Lebenszyklus + Pflegeaufwand). | **Erst nach CLI sinnvoll** (MCP kann dünner Wrapper um die CLI sein). |
| **Eigene kompakte Beschreibungssprache (DSL)** | **Niedrig bis mittel:** Für `Club` (2 Tabellen, 1 Beziehung) ist das validierte `.dbsp`-JSON bereits kompakt und eindeutig; eine eigene DSL schafft Parser-/Tooling-Ballast. | Hoch (Syntax, Formatter, Fehlermeldungen, Doku). | **Bewusst zurückstellen.** Solange `.dbsp` + JSON-Schema sauber validiert sind, kein eigener DSL-Dialekt nötig. |
