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

### B) Live-HTTP-Contract-Runner gegen eine laufende generierte App
```bash
node scripts/run-contract-tests.mjs --base-url http://127.0.0.1:5050
```

### C) Clean Code 2.0 Quality Gate (15 Kriterien)
```bash
dbstudio-cli quality-check projekt.dbsp --stack dotnet-react
```
