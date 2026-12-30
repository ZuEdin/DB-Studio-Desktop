# DB Studio Projektformat (`.dbsp`) – Offene Spezifikation

**Aktuelle Formatversion:** `2.0` · **JSON-Schema:** [`docs/schemas/dbsp-project.schema.json`](schemas/dbsp-project.schema.json) · **Lizenz:** Apache 2.0

Das `.dbsp`-Format ist eine offene, UTF-8-kodierte JSON-Spezifikation für relationale Datenmodelle, Abfragen, Formulare, Berichte und Code-Generierungs-Konfigurationen. Es ist bewusst unabhängig von der Desktop-Oberfläche entworfen, damit sowohl `dbstudio-cli` als auch Drittanbieter-Werkzeuge Projekte validieren, vergleichen, migrieren und weiterverarbeiten können.

---

## 1. Versionierung & Abwärtskompatibilität

| Feld | Typ | Bedeutung |
| --- | --- | --- |
| `formatVersion` | `string` (`MAJOR.MINOR`) | Eindeutige Schema-Version. Fehlt das Feld, gilt automatisch `"1.0"` (Legacy). |
| `generatorVersion` | `string` | Version von DB Studio / `dbstudio-cli` beim letzten Speichern oder Export. |
| `templateVersion` | `string` | Version der Generator-Templates für reproduzierbare Exporte. |
| `checksumSha256` | `string` (64 Hex-Zeichen) | Deterministische SHA-256-Prüfsumme über das kanonische `data`-Objekt zur Korruptionserkennung. |
| `migrationHistory` | `array` | Nachvollziehbare Kette aller Format-Upgrades (`fromVersion`, `toVersion`, `migratedAt`, `backupPath`). |

### Kompatibilitätsregeln
1. **Stabile interne IDs:** Jede Tabelle (`table.id`), jedes Feld (`field.id`), jede Beziehung (`relationship.id`) und jede Abfrage (`query.id`) besitzt eine unveränderliche ID. Umbenennungen ändern `name` (und optional `caption`), **niemals** `id`. Dadurch kann die Schema-Evolution eine Umbenennung zuverlässig von *Löschen + Neu anlegen* unterscheiden.
2. **Automatische Migrationskette:** Ältere Projekte (`1.0` → `2.0`) werden beim Upgrade automatisch hochgezogen.
3. **Pflicht-Backup vor Migration:** `dbstudio-cli upgrade-format <project.dbsp>` legt vor jedem Schreiben automatisch eine unveränderte Kopie `<name>.bak.<YYYYMMDD_HHMMSS>.dbsp` an.
4. **Vorwärts-Schutz:** Enthält eine Datei eine unbekannte höhere `formatVersion`, meldet die Validierung eine klare Warnung statt stillschweigend Daten zu verwerfen.

---

## 2. Prüfsummen-Berechnung (`checksumSha256`)

Die Prüfsumme wird als lowercase Hex-SHA-256 über die kanonische JSON-Serialisierung von `project.data` berechnet. Ist `checksumSha256` vorhanden und weicht vom berechneten Wert ab, meldet `validate_dbsp_project` einen Fehler (`severity: "error"`), damit beschädigte oder unvollständig geschriebene Projektdateien sofort erkannt werden.

---

## 3. CLI-Werkzeuge (`dbstudio-cli`)

```bash
# Projekt gegen Format- & Integritätsregeln prüfen
dbstudio-cli validate projekt.dbsp

# Legacy-1.0-Projekt inkl. Pflicht-Backup auf Format 2.0 anheben
dbstudio-cli upgrade-format projekt.dbsp

# Semantischen Modell-Diff zwischen zwei Projektständen berechnen
dbstudio-cli diff projekt-v1.dbsp projekt-v2.dbsp --dialect postgres

# SQL-Migrationsplan inkl. Rollback & Destructive-Schutz als Dry-Run erzeugen
dbstudio-cli migrate projekt-v1.dbsp projekt-v2.dbsp --dry-run --dialect sqlite

# Schema-Drift zwischen .dbsp-Modell und laufender SQLite-Datenbank prüfen
dbstudio-cli migrate projekt.dbsp --dry-run --db ./app.sqlite
```
