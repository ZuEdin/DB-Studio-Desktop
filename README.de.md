# DB Studio Pro Desktop

[English](README.md) · **Deutsch**

DB Studio Pro ist eine **plattformübergreifende Open-Source-Alternative zu Microsoft Access** für die visuelle Datenbankentwicklung. Importiere eine vorhandene **ACCDB- oder MDB-Datei**, übernimm Excel-Tabellen oder entwirf eine neue Datenbank. Gestalte Abfragen, Formulare und Berichte und erzeuge aus deinem Datenmodell Quellcode für Webanwendungen und APIs.

[Installation und Build](docs/INSTALLATION.md) · [Vereinsdemo](docs/Vereinsdemo.md) · [Entwicklerdoku](docs/DEVELOPER_GUIDE.md) · [Plugin-API](docs/PLUGIN_API.md) · [Roadmap](docs/ROADMAP.md) · [Mitwirken](CONTRIBUTING.md) · [Apache 2.0](LICENSE.txt)

## Wofür eignet sich DB Studio?

| Ausgangspunkt | Was du mit DB Studio ausprobieren kannst |
| --- | --- |
| Bestehende Access-Anwendung | Tabellen und Daten aus einer `.accdb` oder `.mdb` übernehmen, Feldtypen zuordnen und das Ergebnis als SQLite-Datenbank exportieren |
| Excel-Listen | Mitglieder und Zahlungen verknüpfen, Beiträge summieren und eine eigene API erzeugen |
| Lager und Inventar | Artikel, Lagerorte und Bestände modellieren, Eingabemasken entwerfen und Bestandslisten auswerten |
| Projekte und Aufträge | Kunden, Aufträge und Aufgaben über Schlüssel verbinden und offene Positionen abfragen |
| Softwareentwicklung | Ein relationales Schema als Ausgangspunkt für ein React-, Angular- oder Vue-Frontend und ein separates Backend verwenden |

## Bestehende Access-Datenbank importieren

1. **Datei auswählen.** Eine Kopie der `.accdb` oder `.mdb` öffnen. Dateien mit der Endung `.laccdb` oder `.ldb` sind Sperrdateien.
2. **Tabellen prüfen.** Im Importassistenten die erkannten Tabellen ansehen und die benötigten auswählen.
3. **Typen zuordnen.** Besonders Primärschlüssel, Datumsfelder, Beträge und Beziehungen mit der Quelle vergleichen.
4. **Ziel wählen.** Als neues Studio-Projekt öffnen, in ein bestehendes Projekt übernehmen oder eine SQLite-Datei erzeugen. Anschließend Zeilenzahlen und Stichproben kontrollieren.

Der [Browser-Importer](frontend/features/access-migration/services/accessMdbParser.ts) liest die Datei über `mdb-reader`. Für Windows gibt es zusätzlich einen nativen OLEDB-Weg. Beide Pfade sind mit echten `.mdb`- und `.accdb`-Testdateien bis 10.001 Zeilen je Tabelle (11.507 Zeilen gesamt) inkl. SQLite-Export und Prüfbericht getestet ([Prüfprotokoll](docs/Access-Pruefung.md)).

**Grenzen der Migration.** Gespeicherte Access-Abfragen werden nicht stillschweigend durch Ersatzabfragen ersetzt, sondern im Prüfbericht als „manuell prüfen“ ausgewiesen (Windows-OLEDB zeigt das Original-SQL). Formulare, Berichte, Makros und VBA werden getrennt nach Status (`teilweise übernommen` / `nicht unterstützt`) ausgewiesen und benötigen einen eigenen Abgleich. Weitere Details zur Stack-Testabdeckung stehen in der [Export-Spezifikation](docs/Export-Spezifikation.md).

## Plattformen und geprüfter Stand

DB Studio Pro 2.5.0 nutzt React, Rust und Tauri 2 für eine plattformübergreifende Desktop-Architektur. Welche Funktionen verfügbar sind, hängt vom Betriebssystem und dem gewählten Export ab.

| Umgebung | Stand |
| --- | --- |
| Windows x64 | Frontend und nativer Desktop-Debug-Build lokal geprüft. Das Repository enthält außerdem ein Skript für MSI-Pakete. |
| Linux und macOS | Zielplattformen der Desktop-Architektur. [Systempakete und Build-Schritte](docs/INSTALLATION.md#linux-und-macos) sind dokumentiert. Native Builds wurden hier auf diesen Systemen nicht geprüft. |
| Browser | Oberfläche über Vite und dateibasierter Access-Import. Desktop-Befehle benötigen die Tauri-Laufzeit. |
| Exportierte Anwendungen | Eigener Quellcode mit eigenen Abhängigkeiten. Die [CI](.github/workflows/desktop.yml) sieht einen separaten Ubuntu-Test der Python-Demo vor. Die übrigen Kombinationen müssen je Zielsystem geprüft werden. |

## Vom ersten Start zur eigenen Anwendung

1. **Studio einrichten.** Die [Installationsanleitung](docs/INSTALLATION.md) führt vom leeren Arbeitsordner über das React-Frontend und das Rust-Backend bis zur Desktop-App.
2. **Projekt anlegen.** Für den Einstieg SQLite wählen und eine leere Tabelle anlegen oder eine Excel-Datei mit Beispieldaten importieren.
3. **Daten modellieren.** Primärschlüssel festlegen und Tabellen verbinden. Im Vereinsbeispiel verweist `Dues.member` auf `Members.id`. So können zu einem Mitglied mehrere Zahlungen gehören.
4. **Ergebnisse prüfen.** Eine Abfrage entwerfen, die Beträge je Mitglied summiert. Anschließend eine Eingabemaske und einen Bericht gestalten. Projekt als `.dbsp` sichern.
5. **Ausgabe wählen.** Für eine lokale Datenbank bietet sich der SQLite-Export an. Für eine eigene Anwendung Backend und optional ein Frontend auswählen. [Farben und Schriftarten](docs/FRONTEND_ASSETS.md) lassen sich vor der Generierung festlegen.
6. **Export testen.** Den erzeugten Quellcode in einem eigenen Ordner bauen und mit bekannten Beispieldaten vergleichen. Die [Vereinsdemo](docs/Vereinsdemo.md) enthält konkrete Abfragen und Sollwerte.

### Ein Ergebnis zum Nachprüfen

Der [Beispieltest](frontend/tests/club.test.ts) erzeugt eine Excel-Datei mit zwei Mitgliedern und drei Zahlungen. Die [native Prüfung](src-tauri/src/ops/backups.rs) verarbeitet die Daten mit SQLite und stellt eine Projektkopie wieder her. Der [API-Test](scripts/verify_club.py) kontrolliert Abfragen, Änderungen und den Neustart der generierten FastAPI-Anwendung.

| Mitglied | Zahlungen in Cent | Summe |
| --- | ---: | ---: |
| Müller | 4.200 + 375 | 45,75 € |
| O’Neil | 2.500 | 25,00 € |
| **Gesamt** | **3 Zahlungen** | **70,75 €** |

[Demo aus dem Repository erzeugen](docs/INSTALLATION.md#vereinsdemo-erzeugen) · [API starten und prüfen](docs/Vereinsdemo.md)

## Was ist im Repository enthalten?

| Bereich | Was du hier findest |
| --- | --- |
| [Visuelle Designer](frontend/features/) | Tabellen, Beziehungen, Abfragen, Formulare und Berichte |
| [Access-Migration](frontend/features/access-migration/) | Importhilfen für MDB und ACCDB. Bei bestehenden Anwendungen Datentypen, Beziehungen und Abfragen mit dem Original vergleichen. Die Grenzen der Übernahme sind [oben beschrieben](#bestehende-access-datenbank-importieren). |
| [Projekte](src-tauri/src/projects/) und [Datenzugriff](src-tauri/src/db/) | Lokale Projektdateien, SQLite und Treibercode für PostgreSQL, MySQL und SQL Server |
| [Quellcode-Generatoren](frontend/utils/generators/) | Unter anderem React, Angular, Vue, Blazor, Python/FastAPI, Node.js, PHP und .NET. Die Vorlagen haben unterschiedliche Reifegrade. |
| [Tests und Build](.github/workflows/desktop.yml) | Windows-Prüfungen für Studio und ein separater Linux-Prüfschritt für die erzeugte Python-Demo |

## Architektur

![DB Studio mit React-Oberfläche, Rust-Kern und eigenständigem Code-Export](docs/Architektur.svg)

[Diagramm in Draw.io bearbeiten](docs/Architektur.drawio) · [Technische Projektinformationen auf Deutsch](docs/PROJECT.de.md) · [English project notes](docs/PROJECT.en.md)

Die Desktop-App besteht aus der Oberfläche in [`frontend/`](frontend/) und dem nativen Kern in [`src-tauri/`](src-tauri/). Die Oberfläche ruft Rust-Funktionen über Tauri auf. Eine generierte API ist ein eigenes Projekt mit eigenen Paketen und einem eigenen Startbefehl.

## Enterprise-Roadmap

Die folgenden Punkte sind **Vorschläge für die weitere Entwicklung**. Die Zeiträume geben eine mögliche Reihenfolge an. Es gibt keine zugesagten Liefertermine oder Enterprise-Freigaben.

| Zeithorizont | Vorhaben | Woran sich Fortschritt messen lässt |
| --- | --- | --- |
| Nächste Wochen | Reproduzierbare Builds und dokumentierte Access-Migration | Beispielprojekte auf einem frischen Windows-System bauen und bekannte Abweichungen beim Import veröffentlichen |
| Nächste Monate | Rollen, Zugriffsrechte und Änderungsprotokolle für generierte APIs erproben | Mit getrennten Testkonten nachweisen, welche Daten jede Rolle lesen und ändern darf |
| Danach | Zusammenarbeit im Team, Versionskonflikte und Wiederherstellung untersuchen | Gleichzeitige Änderungen und die Wiederherstellung eines definierten Datenstands in Tests abbilden |
| Langfristig, über mehrere Jahre | Plattformübergreifende Qualitätssicherung und Betrieb größerer Installationen ausbauen | Eigene Build- und Testläufe je Plattform, dokumentierte Einschränkungen und nachvollziehbare Lasttests |

## Mitwirken und Lizenz

Für einen Fehlerbericht helfen Betriebssystem, Studio-Version, gewählter Generator, Schritte zum Reproduzieren und das erwartete Ergebnis. Bitte nur anonymisierte Beispieldaten verwenden.

Copyright 2026 Edin Zubovic · [Apache License 2.0](LICENSE.txt) · [Urheberhinweis](NOTICE.txt) · [Drittanbieter](THIRD-PARTY-NOTICES.txt) · [Hinweise zu generierten Anwendungen](docs/PROJECT.de.md#2-generierte-anwendungen)
