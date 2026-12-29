# Aktionsabfragen & Tabellenerstellung – Backend-Vertrag (Phase D)

Dieses Dokument definiert den verbindlichen Vertrag zwischen DB Studio Pro, den generierten Backends und den generierten Frontends für gespeicherte Tabellenerstellungsabfragen (`MakeTableQuery`).

## 1. Unterstützte Stack-Matrix

### Phase 4A – Vollunterstützung
| Ebene | Unterstützte Technologien | Generator |
|---|---|---|
| **Backends** | .NET 10 / ASP.NET Core | `dotnetGenerator.ts` / `dotnet10Generator.ts` |
| | PHP / Laravel 12 | `laravelGenerator.ts` |
| | Node.js / Express | `nodeGenerator.ts` |
| | Python / FastAPI | `pythonGenerator.ts` |
| **Frontends** | React, Angular, Vue, Blazor / MudBlazor | `react/`, `angular/`, `vueGenerator.ts`, `blazor/` |
| **Datenbanken** | SQLite, PostgreSQL, MySQL / MariaDB, Microsoft SQL Server | Dialekt-Quoting & Transaktions-Strategie |
| **Desktop-Wrapper** | Tauri, Electron | Nutzen das eingebettete Web-Frontend + gewählte Backend |

### Phase 4B – Explizit abgegrenzte Spezial-Exporte
Folgende Spezial-Exporte enthalten aktuell **keine** automatische Ausführung von `MakeTableQuery`-Definitionen und weisen beim Export ausdrücklich darauf hin (`getMakeTableUnsupportedStackNotice`):
- WordPress (`wordpressGenerator.ts`)
- Nextcloud (`nextcloudGenerator.ts`)
- Laravel Filament (`phpLaravelFilamentGenerator.ts`)
- Strapi / Directus (`strapiDirectusGenerator.ts`)
- .NET MAUI (`maui/`)
- Plain PHP (`phpGenerator.ts`), NestJS / Fastify (`nodeNestFastifyGenerator.ts`), n8n (`n8nGenerator.ts`)

---

## 2. Einheitliche REST-API (`/api/make-table`)

Alle 4 Phase-4A-Backends stellen exakt dieselben 7 Endpunkte bereit:

| Methode & Pfad | Zweck | Erfolgsantwort | Fehlercodes |
|---|---|---|---|
| `GET /api/make-table` | Liste der gespeicherten Tabellenerstellungsabfragen inkl. effektiver Rechte (`execute`, `overwrite`, `backups`, `restore`) für den angemeldeten Benutzer | `200 OK` | `401` |
| `POST /api/make-table/{id}/preview` | Validierte Vorschau ohne Schreibzugriff (`before`, `incoming`, `after`, `rows` max. 20, `destructive`) | `200 OK` | `403`, `404`, `409`, `422` |
| `POST /api/make-table/{id}/execute` | Ausführung mit `{ parameters, createBackup, trigger }` inkl. Lock, optionalem Backup, Transaktion & Audit | `200 OK` | `403`, `404`, `409`, `422` |
| `GET /api/make-table/{id}/backups` | Liste der Sicherungen (neueste zuerst) inkl. `backup_label` (`<Zieltabelle>_YYYYMMDD_HHMMSS`) | `200 OK` | `403`, `404` |
| `POST /api/make-table/{id}/backups/{backupId}/restore` | Abgesicherte Wiederherstellung (Herkunft, Beziehungen, Schema-Diff, PK-Prüfung, Transaktion) | `200 OK` | `403`, `404`, `409`, `422` |
| `DELETE /api/make-table/{id}/backups/{backupId}` | DSGVO-konforme dauerhafte Einzellöschung einer Sicherung | `200 OK` | `403`, `404` |
| `GET /api/make-table/{id}/history` | Datensparsames Ausführungs- und Änderungsprotokoll (max. 1000 Einträge) | `200 OK` | `403`, `404` |

---

## 3. Standardisierte Systemtabellen

1. **`_dbstudio_make_table_meta`**
   `target_table (PK)`, `created_by_query_id`, `schema_json`, `updated_at`
   → Garantiert, dass `recreate` ausschließlich Tabellen löscht und neu erstellt, die von derselben Abfrage angelegt wurden.
2. **`_dbstudio_make_table_backups`**
   `id (PK)`, `query_id`, `target_table`, `backup_label` (`<Zieltabelle>_YYYYMMDD_HHMMSS`), `created_at`, `row_count`, `schema_json`, `payload_json`
   → Atomare Durchsetzung von `backupLimit` (`1`, `5`, `10`) in derselben Transaktion wie das neue Backup.
3. **`_dbstudio_make_table_locks`**
   `query_id (PK)`, `locked_at`, `locked_by`, `trigger_type`, `expires_at`
   → Datenbankgestützte Sperre gegen Doppelausführung (Timeout 10 Minuten gegen hängende Locks); parallele Auslösung liefert HTTP `409` mit `reason_code: "already_running"`.
4. **`_dbstudio_make_table_audit`**
   `id (PK)`, `query_id`, `query_name`, `target_table`, `mode`, `trigger_type`, `actor_id`, `started_at`, `finished_at`, `rows_before`, `rows_after`, `status`, `reason_code`, `backup_label`
   → **DSGVO-datensparsam:** Es werden niemals Zeileninhalte, personenbezogene Feldwerte oder eingegebene Parameterwerte gespeichert.

---

## 4. Sicherheits-, Transaktions- & Unbeaufsichtigte-Lauf-Regeln

- **Rollenprüfung (`403`):** Auswertung von `roleGrants` (`execute`, `overwrite`, `backups`) serverseitig gegen den authentifizierten Benutzer (Admin immer berechtigt).
- **SQL-Injection-Schutz (`422`):** Tabellen- und Spaltennamen stammen ausschließlich aus der generierten Whitelist; alle Parameterwerte laufen über Prepared Statements / gebundene Parameter.
- **Konfliktschutz (`409`):** `exists` (`create` bei vorhandener Tabelle), `owner` (`recreate` bei fremder Tabelle), `relations` (Fremdschlüssel auf/von Zieltabelle), `noRows` (0 Treffer bei `allowEmpty = false`), `already_running` (aktiver Lock).
- **Transaktionen:** Alle Schreibschritte laufen atomar in einer Transaktion (`ROLLBACK` bei Fehler). Bei **MySQL / MariaDB** (impliziter Commit bei DDL) wird bei `recreate` über eine Staging-Tabelle + atomares `RENAME TABLE` bzw. vorangehendes Backup abgesichert.
- **Unbeaufsichtigte Läufe (`startup`, `schedule`, `workflow`):**
  - Nur ausführbar, wenn alle Pflichtparameter über `parameterDefaults` belegt sind (`reason_code: "params"`).
  - Sicherungsmodus `ask` wird automatisch zu `always` eskaliert, sodass unbeaufsichtigte Läufe niemals ungesichert überschreiben.
  - Jeder Lauf erfordert einen aktiven Lock und schreibt einen Eintrag in `_dbstudio_make_table_audit`.

---

## 5. Standardisierte `reason_code`-Werte (für Frontend-i18n)

`denied` · `invalid` · `collision` · `exists` · `owner` · `self` · `relations` · `dependencies` · `source` · `params` · `noRows` · `schema` · `pk` · `already_running` · `backupError` · `all` · `preview_required`

---

## 6. Erweiterung auf `INSERT`, `UPDATE` und `DELETE` (`/api/action-queries`, Phase G)

- **Umsetzungsreihenfolge:** `INSERT` (Anfügen) → `UPDATE` (Aktualisieren) → `DELETE` (Löschen).
- **Wiederverwendete Infrastruktur:** Rollenprüfung (`403`), Pflicht-Testlauf (`POST /api/action-queries/{id}/preview` + `dryRunVerified: true` → sonst `422 preview_required`), Schutz gegen ungefilterte Gesamttabellen-Bearbeitung (`allowAllRows` → sonst `422 all`), zeilenbasiertes Vorher-Backup (`<Tabelle>_YYYYMMDD_HHMMSS`) bei `UPDATE` / `DELETE` und datensparsame Protokollierung in `_dbstudio_make_table_audit`.
