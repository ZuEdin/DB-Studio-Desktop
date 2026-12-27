# Access-Import prüfen

Stand 27.12.2026 · Windows x64 · synthetische Daten

## Ablauf

PowerShell 7 im Projektverzeichnis, installierte Projektabhängigkeiten und Microsoft ACE mit DAO 12 sind erforderlich. Die Erstellung verweigert das Überschreiben vorhandener Access-Dateien. Für eine neue Messreihe einen neuen Ordner verwenden. Die Skripte und Tests schreiben nur synthetische Testdaten in den Messordner.

```powershell
$folder = 'access-p0.local'
pwsh -NoProfile -File scripts/access-fixtures.ps1 -OutputDirectory $folder
$env:ACCESS_FIXTURES = (Resolve-Path $folder).Path
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib access_fixture_roundtrip -- --ignored --nocapture
npm --prefix frontend run test -- tests/accessMigration.test.ts tests/accessProject.test.ts --reporter=verbose
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib access_fixture_restore -- --ignored
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run test:e2e -- access.spec.ts
Remove-Item Env:ACCESS_FIXTURES
```

Der erste Rust-Test liest die echten Dateien per OLEDB und speichert die Ausgabe als JSON. Vitest verwendet diese Ausgabe für den nativen Pfad und liest die Access-Dateien für den Browser-Pfad direkt mit mdb-reader. Beide Pfade erzeugen DBSP-Dateien und SQLite-Datenbanken. Der zweite Rust-Test stellt alle vier Projektdateien aus Sicherungen als Kopie wieder her. Playwright prüft die Benutzeroberfläche im Entwicklungsserver und wurde zusätzlich gegen den Produktionsbuild ausgeführt. Dabei kommen die ACCDB, das lokale SQLite-Modul und IndexedDB zum Einsatz.

## Sollwerte und Ergebnisse

Jede Tabelle MembersN enthält die IDs 1 bis N genau einmal. Der Sollbetrag in Cent ist `17 × N × (N + 1) / 2 − 42 × N`. Die Tests vergleichen alle IDs, Zeilenzahlen und Summen nach dem erneuten Einlesen.

| Quelle | Testgrößen N | DBSP | SQLite | Wiederherstellung |
| --- | --- | --- | --- | --- |
| Browser-Parser MDB | 0, 499, 500, 501, 10.001 | OK | OK | OK |
| Browser-Parser ACCDB | 0, 499, 500, 501, 10.001 | OK | OK | OK |
| Windows-OLEDB MDB | 0, 499, 500, 501, 10.001 | OK | OK | OK |
| Windows-OLEDB ACCDB | 0, 499, 500, 501, 10.001 | OK | OK | OK |

- Je Datei enthalten sieben Tabellen zusammen 11.507 Zeilen. Der native Aufruf einschließlich PowerShell-Start dauerte in den lokalen Läufen 1,09 bis 2,30 s für MDB und 1,00 bis 1,19 s für ACCDB. Diese Zeiten umfassen weder die Oberfläche noch das Speichern. Es liegt keine Messung des RAM-Höchstwerts der gesamten Desktop-App vor.
- Der Test prüft die Originaldateien vor und nach dem nativen Lesen byteweise. Er lehnt eine exklusiv gesperrte Datei, eine beschädigte MDB und ein falsches Passwort ab. Browser-Tests prüfen zusätzlich den Abbruch eines laufenden Workers und eine unvollständige Treiberantwort mit nur 500 von 501 Zeilen.
- Die gespeicherte Access-Abfrage LargeOrders liefert mit JOIN, Filter über 100.000 Cent und Gruppierung genau ID 2 mit 300.001 Cent. Eine unabhängige SQL-Abfrage im SQLite-Export liefert dasselbe Ergebnis. Die Access-Abfrage selbst bleibt zur manuellen Prüfung im Dialog. OLEDB liefert das Original-SQL, der Browser-Parser nur den Namen.
- Unter de-AT und en-US lieferte das OLEDB-Skript dieselben Werte für −123,4567, den 26.12.2026 um 14:35:42, Mitternacht am 29.03.2026 und die reine Uhrzeit 14:35:42. Der Browser-Parser erhält die von mdb-reader gelieferten Uhrzeitkomponenten ohne lokale Zeitzonenverschiebung.
- Die Tests für den Wert 9007199254740993, zusammengesetzte Schlüssel, verwaiste Datensätze sowie Sicherungs- und Schreibfehler verwenden simulierte Eingaben. Ein zusätzlicher Test importiert die echte MDB in ein bestehendes Testprojekt mit dateibasierter Testablage, prüft die Wiederholung und macht den Import rückgängig.

## Grenzen

- Der Vorschautisch zeigt bis zu 100 Zeilen. Alle Zeilen werden einmal geladen. Die Anwendung hält die ausgewählten Daten im Arbeitsspeicher. Ein Abbruch im Browser beendet den Worker. Beim nativen Lesen verwirft der Dialog eine verspätete Antwort, der laufende Treiberprozess kann noch zu Ende lesen.
- Die Browserbibliothek liefert keine gesicherten Schlüsselmetadaten. Vorschläge bleiben unverbindlich. Erkannte zusammengesetzte Schlüssel blockieren die Übernahme. Bei eindeutigen Elternspalten ohne bestätigten Primärschlüssel verwendet SQLite UNIQUE für die Referenz.
- Ohne Formatmetadaten ist ein Datumswert um Mitternacht nicht eindeutig von einem Zeitstempel zu unterscheiden. Die Uhrzeit bleibt in diesem Fall erhalten. Der Access-Basiswert 30.12.1899 dient zur Darstellung reiner Uhrzeiten.
- Der direkte SQLite-Export verwendet TEXT für exakte Dezimalwerte und große Ganzzahlen. Numerische Auswertungen müssen das berücksichtigen. Der Prüfbericht enthält keine SQL-Texte oder Datensätze.
- Die native Tabellenprüfung und der Browser-Test laufen getrennt. Der installierte Windows-Dialog sowie die vollständige Übernahme von Formularen, Berichten, Makros und VBA sind nicht abgenommen.
