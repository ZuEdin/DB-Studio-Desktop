# Vereinsdemo mit SQLite und FastAPI

**Deutsch** · [English](Vereinsdemo.en.md)

Das Paket enthält eine kleine Vereinsverwaltung mit synthetischen Testdaten. Die API läuft unabhängig von DB Studio. Für die grafische Ansicht lässt sich die wiederhergestellte Datei `Club.dbsp` in DB Studio öffnen. Die Excel-Quelle liegt als `Club.xlsx` bei.

## Start unter Windows

PowerShell im erzeugten Ordner `standalone` öffnen oder das ZIP in einen leeren Ordner entpacken und dort starten. Für die Erstinstallation werden Python 3.12 und Zugriff auf die Paketquellen benötigt. Wer die Installationsanleitung bereits ausgeführt hat, kann bei `DATABASE_URL` einsteigen.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx
.\.venv\Scripts\python.exe verify_club.py
$env:DATABASE_URL = 'sqlite+aiosqlite:///./club-demo.db'
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 5050
```

Unter [localhost:5050/docs](http://127.0.0.1:5050/docs) lassen sich die Abfragen ausführen. Zum Beenden im Terminal Strg+C drücken. Der lokale Server speichert Änderungen in `club-demo.db`. Die Beispieldaten werden beim ersten Start in die leere Datenbank geladen. Der Prüflauf mit `verify_club.py` verwendet eine separate temporäre Datenbank.

## Erwartetes Ergebnis

| Mitglied | Beiträge in Cent | Summe in Cent |
|---|---|---:|
| Müller | 4.200 und 375 | 4.575 |
| O'Neil | 2.500 | 2.500 |
| Gesamt | 3 Beiträge | 7.075 |

1. Über `GET /api/members/` beide Mitglieder abrufen.
2. Über `GET /api/dues/` die drei Beiträge prüfen. Das Feld `member` verweist auf die Mitgliedsnummer `id`.
3. Die Abfragen `GET /api/queries/abfrageMembers` und `GET /api/queries/abfrageDues` müssen dieselben Datensätze zurückgeben. Die Ergebnisse stehen unter `data`, die Anzahl unter `total`.

Die Demo verwendet das vorhandene Vereinsschema für Formulare, Berichte und Beziehungen. Der Prüflauf vergleicht die Zuordnungen anhand der Daten, prüft die Fremdschlüssel-Validierung (`PRAGMA foreign_keys=ON`, HTTP `400` bei unbekannter Mitgliedsnummer in `POST`/`PUT`) sowie den Löschschutz (HTTP `409 Conflict` beim Löschen eines Mitglieds mit Beiträgen, HTTP `204` ohne Beiträge). Die API hat keine Anmeldung und ist für lokale Tests mit Beispieldaten vorgesehen.
