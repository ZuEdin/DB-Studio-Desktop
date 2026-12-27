# Praxistest-Leitfaden – Drei betreute Versuche (P2)

Ziel aus dem Finalreview: **Mindestens 2 von 3 Testern** starten den Export mit synthetischen Daten **eigenständig innerhalb von 60 Minuten** und verifizieren das erwartete Ergebnis. Bei Datenabweichungen wird der betroffene Ablauf gestoppt.

---

## Vorbereitung (durch den Projektleiter)
1. Bereitstellen:
   - Export-ZIP der Vereinsdemo (`standalone` inkl. `README.md`, `Club.dbsp`, `Club.xlsx`, `verify_club.py`) **oder** Laravel-12-Export.
   - Keine vorab lokal angepassten Pfade oder Zugangsdaten.
2. Stoppuhr starten, erst eingreifen, wenn der Tester ausdrücklich blockiert ist (jede Hilfestellung kurz notieren!).

---

## Aufgaben für den Tester (max. 60 Minuten)
1. **Entpacken & Einrichten:** Paket in einen leeren Ordner entpacken und den Schritten in der beiliegenden `README.md` folgen.
2. **Prüflauf starten:** `verify_club.py` (Python) bzw. `php artisan migrate --seed` (Laravel) ausführen.
3. **Sichtbare Änderung testen:**
   - Über API/Swagger (`http://127.0.0.1:5050/docs` bzw. `:8000`) einen neuen Beitrag anlegen und den Betrag von Beitrag `#1` ändern.
   - Ungültige Mitgliedsnummer `9999` testen → muss mit HTTP `400` abgelehnt werden.
   - Löschen eines Mitglieds mit Beiträgen testen → muss mit HTTP `409 Conflict` abgelehnt werden.
4. **Neustart prüfen:** Server beenden, neu starten und prüfen, ob die Änderung persistent gespeichert ist.

---

## Protokoll-Tabelle

| Versuch | Datum | Tester-Profil (z. B. Azubi / Backend-Dev / Admin) | Gewählter Stack | Dauer bis Start | Hilfestellungen nötig? | Daten korrekt nach Neustart? | Fehlendes / Stolpersteine |
| --- | --- | --- | --- | ---: | --- | :---: | --- |
| **Versuch 1** | — | — | Python / Laravel | — min | — | [ ] Ja / [ ] Nein | — |
| **Versuch 2** | — | — | Python / Laravel | — min | — | [ ] Ja / [ ] Nein | — |
| **Versuch 3** | — | — | Python / Laravel | — min | — | [ ] Ja / [ ] Nein | — |
