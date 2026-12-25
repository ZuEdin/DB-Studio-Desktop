# DB Studio Pro Desktop – Entscheidungsreview

25. Dezember 2026 · Version 2.5.0 · Arbeitsbaum auf Basis von `4519023`

**Empfehlung für die nächste Version**  
Eine betreute Pilotphase mit synthetischen Vereinsdaten ist sinnvoll. Für eine öffentliche Beta mit echten Excel-Dateien würde ich zuerst die Vollständigkeit des Imports und die verwendeten Excel-Bibliotheken absichern. Der beste erste Verkaufsbeleg ist eine kleine Anwendung, die ein zweiter Entwickler ohne DB Studio starten und ändern kann.

Grundlage sind die [Marktanalyse](DBStudioProMarktanalyse.html), das [frühere Review](review.md), der [Arbeitsverlauf](thread://01a2a89e-e045-7eb0-8b28-c5608010d0da) und eine eigene Prüfung ausgewählter Datenwege im aktuellen Repository. Das frühere Review bezieht sich auf `e111aa4`. Die Versionsnummer allein unterscheidet die Stände nicht. [Aufgaben und Abnahmekriterien](todo.md#finalreview).

## 1. Was vor der Beta geklärt sein muss

### P0 · Der native Excel-Assistent kann Zeilen auslassen

[ExcelImportWizard.tsx](frontend/features/tools/ExcelImportWizard.tsx#L143) fordert beim Blattwechsel und beim [ersten Öffnen](frontend/features/tools/ExcelImportWizard.tsx#L186) höchstens 10.000 Datenzeilen an. [Rust](src-tauri/src/db/excel_native.rs#L136) zählt alle Zeilen und gibt die Gesamtzahl separat zurück. Der Assistent übernimmt die Vorschau in `rawRows` und erzeugt daraus [die fertige Tabelle](frontend/features/tools/ExcelImportWizard.tsx#L303). Ein vollständiges Nachladen fehlt in diesem Pfad.

Bei 10.001 fortlaufend nummerierten Datenzeilen fehlt nach dieser Logik die letzte ID. Die Quelldatei bleibt erhalten. Der Schaden entsteht, wenn etwa die Beitragssumme der neuen Tabelle als vollständig gilt. Das ist eine statische Ableitung, kein nachgestellter Desktop-Test.

**Sofort machbar** ist eine Sperre vor dem Abschluss, sobald die Vorschau unvollständig ist. Gesamtzahl und geladene Zeilen anzeigen. Für die endgültige Lösung Vorschau und Import trennen und die gewählte Spaltenzuordnung auf alle Zeilen anwenden. Der [direkte SQLite-Import](src-tauri/src/db/excel_native.rs#L161) liest bereits das ganze Blatt, legt jedoch TEXT-Spalten an. Eine einfache Umleitung würde die Typwahl des Assistenten umgehen.

### P0 · Gleiche Überschriften können Werte überschreiben

Die [native Vorschau](src-tauri/src/db/excel_native.rs#L121) verwendet getrimmte Überschriften als Schlüssel eines JSON-Objekts. Bei zwei Spalten namens „Betrag“ verdrängt der zweite Wert den ersten, bevor der Nutzer die Zuordnung korrigieren kann. Auch ein automatisch vergebener Name wie „Spalte_1“ kann mit einem vorhandenen kollidieren. Zeilenzählung erkennt diesen Fehler nicht. Werte nach Spaltenposition übertragen und Anzeigenamen getrennt halten. Bis dahin mehrdeutige Überschriften vor der Übernahme abweisen.

### P0 · Excel-Abhängigkeit reicht bis in erzeugte Apps

[frontend/package.json](frontend/package.json#L41) bindet `xlsx@0.18.5` ein. Die Version fällt in die betroffenen Bereiche von [CVE-2023-30533](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) und [CVE-2024-22363](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9). Vorrang haben Stellen, die fremde Dateien **lesen**. Beispiele sind der [Browser-Dateipfad](frontend/features/tools/ExcelImportWizard.tsx#L212), der [API-Import](frontend/features/tools/api-import/ExcelImportSection.tsx#L27) und die [generierte React-Abfrageseite](frontend/utils/generators/react/pages/queryPageGenerator.ts#L168).

Die Marktanalyse schlägt Rust als Ziel vor. Das ist für Desktop realistisch, da [calamine und rust_xlsxwriter](src-tauri/Cargo.toml#L41) schon eingebunden sind. Browser und eigenständige Web-Apps brauchen eine eigene Lösung. React, Angular, Angular Modern und Vue deklarieren die alte Paketreihe in Vorlagen. Deshalb auch frisch generierte Projekte installieren und prüfen. Für bereits exportierte Projekte einen Aktualisierungshinweis bereitstellen. Eine Änderung am Studio erreicht sie nicht automatisch.

## 2. Was vom alten Review übrig bleibt

| Thema | Befund am aktuellen Stand | Konsequenz |
|---|---|---|
| SQLite-Export | [Integritätsprüfung](src-tauri/src/db/sqlite.rs#L77) und [Ersetzen über temporäre Datei](src-tauri/src/db/sqlite.rs#L378) sind vorhanden. | Frühere Löschlogik als Regressionstest behalten. |
| Gleichnamige Projekte und Backups | [Pfadindex mit Eigentumsprüfung](src-tauri/src/projects/paths.rs#L103) und [projektbezogene Sicherungen](src-tauri/src/ops/backups.rs#L151) sind umgesetzt. | Vor Migration mit zwei gleichnamigen Projekten auch die Wiederherstellung praktisch prüfen. |
| Undo/Redo und Speichern | [Store](frontend/stores/useProjectStore.ts#L401) trennt Vorwärts- und Rückwärtspatches. Der Pfadindex erlaubt eine Suche bei veraltetem Eintrag. | Kein Anlass für einen neuen Store-Umbau. Die alte Einzelmessung ist keine allgemeine Laufzeitgarantie. |
| Lokalisierung | Der [Test](frontend/tests/i18nConsistency.test.ts#L73) nimmt dynamisch alle Schlüssel aus [resources](frontend/locales/resources.ts#L209), darunter die zwölf generierten Sprachen. Die Beschriftung nennt noch sechs. | Testnamen korrigieren und erwartete Sprachliste unabhängig prüfen. Eine entfernte Sprache verschwindet sonst auch aus der Testmenge. Gleiche Schlüssel belegen keine Übersetzungsqualität. |
| CI | [desktop.yml](.github/workflows/desktop.yml) enthält Windows-Tests und einen separaten Ubuntu-Job. Ein expliziter Aufruf von `npm run lint` fehlt. | Typprüfung ergänzen. Einen erfolgreichen externen Lauf am Freigabestand dokumentieren. |

## 3. Eigene Prüfungen und Grenzen

- **Frontend** — `npm test` lief in zwölf Testdateien erfolgreich durch. 75 Tests bestanden, vier wurden übersprungen.
- **Typprüfung** — `npm run lint` brach zunächst am Node-Speicherlimit ab. Mit `$env:NODE_OPTIONS='--max-old-space-size=6144'` ergab derselbe Befehl 35 TypeScript-Diagnosen und Exitcode 2. Die 37 aus dem Chat sind ein früherer Messstand. Die Differenz belegt für sich keine zwei behobenen Defekte.
- **Konkrete Auswirkung** — Zehn Meldungen entfallen auf [SmtpSettings.tsx](frontend/components/settings/SmtpSettings.tsx#L102). Der native Test sendet `body` statt des vorgesehenen Textfelds. Im Fehlerfall greift er ab Zeile 127 auf nicht definierte Namen wie `host` zu. Damit kann ein Folgefehler die ursprüngliche Ursache verdecken. Diesen zusammenhängenden Fehler zuerst beheben. Danach die abweichenden Projektfelder in `App.tsx` und die Tabellenzugriffe der Generatoren prüfen.
- **Grenzen** — Keine Desktop-Interaktion, Rust-Tests, Installerprüfung oder externe CI-Ausführung in diesem Review. Historische Testergebnisse sind im bisherigen TODO dokumentiert. Marktpreise, Konferenztermine und regulatorische Fristen fließen nicht als verifizierte Tatsachen in die Empfehlung ein.

## 4. Welche Produktidee sich praktisch testen lässt

**Erster Anwendungsfall** — Ein Verein führt Mitglieder und Beiträge in zwei Tabellen. Ein lokaler IT-Dienstleister importiert beides, prüft offene Beiträge, sichert das Projekt und übergibt eine lauffähige API mit Quellcode. Das zeigt dem Verein die Datenkontrolle und dem Dienstleister die Wartbarkeit. Beide können das Ergebnis anhand derselben Beitragssumme prüfen.

Der vorhandene [API-Test](scripts/verify_club.py) prüft unter anderem „Müller“, einen Beitrag von 4.200 Cent und eine Änderung auf 5.500 Cent über einen neuen Testclient hinweg. Er liefert einen guten Endpunkt für die Demo. Offen bleibt der lückenlose Nachweis vom Excel-Blatt über die wiederhergestellte Projektkopie bis zu genau diesem Export. Ein laufender API-Test allein belegt weder eine Access-Migration mit VBA noch die Vollständigkeit des Imports.

| Reihenfolge | Aufwand und Abhängigkeit | Entscheidung |
|---|---|---|
| Sofort | Klein für Schutzprüfungen, größer für vollständigen typisierten Import und Parserwechsel in mehreren Laufzeiten | Excel-Verluste verhindern, dann den Vereinsfall automatisieren. |
| Danach | Mittel für einen einzelnen FastAPI-Generator mit festem Testprojekt | Gleiche Eingabe zweimal exportieren, Unterschiede erklären und eigene Änderungen bei erneuter Erzeugung schützen. Erst danach eine CLI daraus ableiten. |
| Pilot | Drei betreute Sitzungen mit Vereinen oder deren IT-Betreuung | Als vorgeschlagene Schwelle sollten mindestens zwei von drei Teilnehmern die App innerhalb einer Stunde ohne Eingriff ins Repository starten können. Jede Datenabweichung stoppt die Freigabe. |
| Später | Hoher laufender Pflegeaufwand bei mehreren Zielplattformen und Fachstandards | MCP, neue Zielplattformen und länderspezifische Rechnungsfunktionen nach dokumentiertem Pilotbedarf auswählen. Konformitätsaussagen erst nach Prüfung je Profil und Version. |

**Vermarktung** — Zuerst eine deutschsprachige Demo und ein herunterladbares Testprojekt für Vereinsbetreuer und kleine IT-Dienstleister. Im Pilot nach konkretem Bedarf an Datenbereinigung, Schulung oder Wartung fragen. Erst bei wiederholter Nachfrage ein bezahltes Einführungspaket erproben. Eine allgemeine Access-Ablösung und pauschale Einsparversprechen wären mit dem aktuellen Nachweis zu weit gefasst.

**KI und Generatoren** — Die 85 Prozent Tokenersparnis aus dem alten Review sind ein Rechenbeispiel. Für einen belastbaren Vergleich dieselbe Feldänderung mit und ohne Generator durchführen, identische Tests verlangen und Eingabe-, Ausgabe- und Korrekturtokens sowie Arbeitszeit erfassen. Der erste Nutzen ist schon vorher messbar, wenn beim erneuten Export ausschließlich die erwarteten Dateien geändert werden.

**Lizenzentscheidung** — [LICENSE.md](LICENSE.md#L10) nennt Namensnennung und erlaubt ausdrücklich die private und kommerzielle Nutzung erzeugten Codes. Für Anwender würde ich an einem konkreten Export zeigen, welche Hinweise für Studio, Vorlagen und Fremdbibliotheken mitgeliefert werden. Ein Wechsel zu MIT oder Apache-2.0 ist eine separate Entscheidung der Rechteinhaber. Im Arbeitsbaum liegt `THIRD-PARTY-NOTICES.txt`. Die Archivgröße aus der Marktanalyse ist kein Grund, Nachweise zu löschen.
