aktiviere BE HONEST Methode
DB Studio Pro soll ein Open Source Projekt werden, Peräsentation auf GitHub daher beurteile:
- @Read review.md einlesen und nachfolgendes vergleichen
- den Entwicklungsstand
- die Technik
- die möglichen Zielgruppen
- was ist noch möglich
- was ist zu viel des Guten
- erselle neue Review.md
- offene ToDos vormerken

[@GitHub]\(plugin://github\@openai-curated-remote) PRs prüfen, Issues triagieren, fehlgeschlagene Checks debuggen und Codeänderungen zur Überprüfung vorbereiten

2 Min. 9 Sek. gearbeitet

Ich prüfe zuerst, welche Repositories und offenen Vorgänge über GitHub erreichbar sind.

[@GitHub]\(plugin://github\@openai-curated-remote) kannst du meine repositorys sehen?

Ja, ich kann über GitHub auf **29 Repositories** deines Accounts **ZuEdin** zugreifen.

Darunter sind beispielsweise:

- `gemBilling`
- `angular_editor`
- `formulareditor`
- `VereinsverwaltungUebungCSharp`
- `DBStudio`
- `FluxSim-IEC`
- `MGCRM`
- `CommuniSync2026`
- `KERNO-EXPLORER`

Ich kann Quellcode lesen, Fehler analysieren, Änderungen vorbereiten und Pull Requests erstellen.

Aktuell sehe ich außerdem **einen offenen Pull Request und keine offenen Issues**.

siehst du auch DB Studio Desktop?

Ja, ich sehe sogar zwei Repositories:

- [DB-Studio-Desktop](https://github.com/ZuEdin/DB-Studio-Desktop)
- [DB-Studio-Pro---Desktop](https://github.com/ZuEdin/DB-Studio-Pro---Desktop)

Auf beide habe ich Zugriff.

das hier muss weg -> [DB-Studio-Pro---Desktop](https://github.com/ZuEdin/DB-Studio-Pro---Desktop) &#x20;

20 Sek. gearbeitet

Soll ich **`ZuEdin/DB-Studio-Pro---Desktop` endgültig löschen**, einschließlich Code und Versionshistorie?

Die Computer-Use-Sicherheitsregel verlangt dafür eine ausdrückliche Bestätigung.

`DB-Studio-Desktop` bleibt erhalten.

ja

25 Sek. gearbeitet

Bitte melde dich im geöffneten Browser bei GitHub an. Danach kann ich `DB-Studio-Pro---Desktop` löschen.

**Bisher wurde nichts gelöscht.**

mach einen check von [DB-Studio-Desktop](https://github.com/ZuEdin/DB-Studio-Desktop)  ... be honest methode über das was du von dem projekt siehst und hältst (EHRLICHSTE MEINUNG)

54 Sek. gearbeitet

# Meine ehrliche Meinung zu DB Studio Desktop

Ich habe mir dein [DB-Studio-Desktop](https://github.com/ZuEdin/DB-Studio-Desktop) direkt auf GitHub angesehen, einschließlich ausgewählter Implementierungen im Rust-Backend und React-Frontend, der Projektverwaltung, SQLite-Integration, Backup-Logik und Build-Konfiguration.

**Mein erster Eindruck: Du hast hier ein ernstzunehmendes Softwareprojekt mit echtem Produktpotenzial. Allerdings sehe ich auch die Gefahr, dass du dich mit dem Funktionsumfang übernimmst.**

Und bei einer Datenbanksoftware bin ich besonders kritisch, weil Fehler unter Umständen Jahre an Kundendaten kosten können.

## 1. Meine Gesamtbewertung

| Kategorie                           | Bewertung |
| ----------------------------------- | --------- |
| Produktidee                         | ⭐ 9/10    |
| Technologiewahl                     | ⭐ 9/10    |
| Funktionsumfang laut Dokumentation  | ⭐ 9/10    |
| Softwarearchitektur                 | ⭐ 7/10    |
| Codequalität der geprüften Bereiche | ⭐ 6,5/10  |
| Wartbarkeit                         | ⭐ 6/10    |
| Datensicherheit und Datenintegrität | ⭐ 5/10    |
| Nachgewiesene Qualitätssicherung    | ⭐ 4/10    |
| Kommerzielles Potenzial             | ⭐ 8/10    |
| Aktuell erkennbare Marktreife       | ⭐ 5/10    |

**Gesamteindruck: 7/10 – mit Potenzial für 9/10.**

Das ist meine subjektive Bewertung anhand des untersuchten Quellcodes. Ich habe die Anwendung noch nicht kompiliert oder interaktiv getestet.

---

## 2. Was mich wirklich beeindruckt

### Die Produktidee

Du versuchst im Grunde, mehrere etablierte Produktkategorien miteinander zu verbinden.

| Vergleichbares Produkt | Überschneidung mit DB Studio              |
| ---------------------- | ----------------------------------------- |
| Microsoft Access       | Tabellen, Abfragen, Formulare, Berichte   |
| DBeaver                | Datenbankverwaltung                       |
| Visual Studio          | Anwendungsentwicklung und Codegenerierung |
| Retool                 | Visuelle Anwendungsentwicklung            |
| Appsmith               | Low-Code-Anwendungen                      |
| FileMaker              | Datenbankbasierte Geschäftsanwendungen    |
| Power Apps             | Visuelle Geschäftsprozesse                |

Was ich besonders interessant finde, ist die Kombination aus visueller Entwicklung, lokaler Ausführung und exportierbarem Quellcode.

**Darin sehe ich dein größtes Alleinstellungsmerkmal.**

Ein Anwender könnte seine Verwaltungssoftware visuell entwickeln und später den generierten Quellcode einem professionellen Entwickler zur Weiterentwicklung übergeben.

Wenn das zuverlässig funktioniert, ist das ein überzeugendes Verkaufsargument.

### Deine Technologiewahl

Die Kombination gefällt mir ausgesprochen gut.

- React
- TypeScript
- Rust
- Tauri 2
- SQLite
- Zustand
- Immer
- Monaco Editor
- React Flow

Insbesondere die Entscheidung, die frühere externe Bridge durch native Rust-Module zu ersetzen, halte ich für architektonisch sinnvoll.

Die Aufteilung des Backends ist nachvollziehbar.

```
src-tauri/src/
├── db/
├── network/
├── ops/
├── projects/
├── runtimes/
├── system/
└── plugins.rs
```

Du hast bereits eine brauchbare Grundlage für eine langfristig weiterentwickelbare Desktopplattform geschaffen.

### Es steckt echte Implementierung dahinter

Ich habe beispielsweise folgende Funktionen direkt im Code gesehen.

- SQLite-Transaktionen
- Parametrisierte SQL-Inserts
- Atomisches Speichern von Projektdateien
- Undo- und Redo-Verwaltung
- Automatische Backup-Rotation
- Seitenweises Laden von Daten
- Native IPC-Kommunikation zwischen React und Rust
- Unterstützung bestehender Projektdateiformate

Das Projekt geht deutlich über einen reinen Oberflächenprototyp hinaus.

---

## 3. Jetzt kommt der unangenehme Teil

Ich habe bereits bei dieser ersten Prüfung einige konkrete Probleme gefunden, die ich vor einer kommerziellen Veröffentlichung beheben würde.

### 🔴 Kritisch – Datenverlust beim SQLite-Export

**Datei:** [sqlite.rs, Zeilen 303–317](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/src-tauri/src/db/sqlite.rs#L303-L317)

```
if path.exists() {
    let _ = fs::remove_file(&path);
}

sync_tables_to_sqlite_path(&path, tables)
```

Eine bestehende Datenbank wird vor dem erfolgreichen Abschluss des neuen Exports gelöscht.

Was passiert, wenn anschließend beispielsweise die Festplatte voll ist, ungültige Daten auftreten oder die Anwendung abstürzt?

Die bisherige Datenbank kann bereits verloren sein.

**Meine Empfehlung:** Zuerst eine temporäre Datenbank vollständig erstellen, anschließend validieren und erst danach die bisherige Datei ersetzen.

Interessanterweise hast du dieses Prinzip beim Speichern deiner Projektdateien bereits berücksichtigt. Ich würde es konsequent auf alle kritischen Schreiboperationen übertragen.

### 🔴 Kritisch – Backup-Rotation kann fremde Projektsicherungen löschen

**Datei:** [backups.rs, Zeilen 46–96](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/src-tauri/src/ops/backups.rs#L46-L96)

Du bestimmst zusammengehörige Backups anhand eines Dateinamenpräfixes.

```
let prefix = format!("{safe_name}_");
```

Anschließend prüfst du mit `starts_with`, welche Sicherungen zusammengehören.

Das kann bei folgenden Projekten problematisch werden.

```
Firma
Firma_2025
Firma_2026
```

Die Backup-Rotation von `Firma` kann dadurch auch Sicherungen von `Firma_2025` und `Firma_2026` erfassen und löschen.

Zusätzlich verwendest du Zeitstempel mit Sekundengenauigkeit. Zwei gleichnamige Sicherungen innerhalb derselben Sekunde können sich überschreiben.

**Meine Empfehlung:** Jedes Projekt bekommt ein eigenes Backup-Verzeichnis auf Basis seiner unveränderlichen Projekt-ID.

### 🔴 Hoch – Gleichnamige Projekte können dieselbe SQLite-Datei verwenden

**Datei:** [sqlite.rs, Zeilen 70–82](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/src-tauri/src/db/sqlite.rs#L70-L82)

```
let safe_name = sanitize_filename(project_name, "Datenbank");
Ok(dir.join(format!("{safe_name}.sqlite")))
```

Du identifizierst die SQLite-Datei über den Projektnamen.

Zwei unterschiedliche Projekte mit dem Namen `Vereinsverwaltung` können dadurch dieselbe SQLite-Datei verwenden.

Das ist besonders problematisch, weil deine Synchronisierung bestehende Tabellen löscht und neu erstellt.

Ich würde intern konsequent die Projekt-ID verwenden und den Namen ausschließlich als Anzeigenamen behandeln.

### 🟠 Hoch – Undo und Redo sind wahrscheinlich fehlerhaft

**Datei:** [useProjectStore.ts, Zeilen 399–442](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/frontend/stores/useProjectStore.ts#L399-L442)

Hier verwendest du Immer und `produceWithPatches`.

```
const [, redoPatches] = produceWithPatches(state, (draft: any) => {
    applyPatches(draft, inversePatches);
});
```

Nach meiner Codeanalyse verwendest du hier die vorwärtsgerichteten Patches der Rückgängig-Operation für Redo. Dafür wären die inversen Patches erforderlich.

Dadurch könnte das Wiederherstellen einer rückgängig gemachten Änderung fehlschlagen.

Das würde ich gezielt mit automatisierten Tests überprüfen.

### 🟠 Hoch – Unnötig teure Projektverwaltung

**Dateien:** [paths.rs](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/src-tauri/src/projects/paths.rs) und [commands.rs](https://github.com/ZuEdin/DB-Studio-Desktop/blob/main/src-tauri/src/projects/commands.rs)

Beim Speichern durchsuchst du das Projektverzeichnis, liest Projektdateien ein und analysierst deren JSON-Inhalt, um dieselbe Projekt-ID zu finden.

Bei wenigen kleinen Projekten ist das unproblematisch.

Bei beispielsweise 100 Projekten mit jeweils 20 MB könnten pro Speichervorgang bis zu 2 GB an Projektdateien eingelesen und verarbeitet werden.

Das ist ein theoretisches Belastungsszenario, zeigt aber ein strukturelles Skalierungsproblem.

---

## 4. Meine größte Sorge ist der Funktionsumfang

Deine Dokumentation beschreibt unter anderem:

- Datenbankdesigner
- Formular-Designer
- Berichtsgenerator
- Visuellen SQL-Designer
- Access-Integration
- Excel-Integration
- Mehrere Datenbanksysteme
- KI-Integration
- Git-Integration
- Docker-Integration
- FTP und SFTP
- SMTP
- LAN-Server
- Cloud-Synchronisation
- Plugin-System
- Codegeneratoren
- Lokale Laufzeitumgebungen
- Mehrsprachigkeit
- Branchenvorlagen

Das sind teilweise Bereiche, für die andere Unternehmen eigene Entwicklungsteams beschäftigen.

**Ich würde dir momentan dringend davon abraten, weitere große Funktionen einzubauen.**

Du hast wahrscheinlich schon genug Funktionsumfang für mehrere Produktversionen.

Dein größter Gegner könnte die technische Komplexität deines eigenen Produkts werden.

## 5. Wirkt das Projekt KI-generiert?

Ganz ehrlich: **In einigen Bereichen entsteht dieser Eindruck.**

Dafür sprechen unter anderem:

- Der außergewöhnlich breite Funktionsumfang.
- Unterschiedliche Qualitätsstandards zwischen einzelnen Implementierungen.
- Teilweise ignorierte Fehler.
- Mehrfach vorhandene Abhängigkeiten in verschiedenen `package.json`-Dateien.
- Verwendung von `any` in zentraler Anwendungslogik.
- Eine sehr ambitionierte, stellenweise werbliche Dokumentation.

Das beweist selbstverständlich keine KI-Autorenschaft.

Was mich wesentlich mehr interessiert, ist die Frage, ob alle generierten oder manuell entwickelten Bestandteile ausreichend miteinander getestet wurden.

Gerade bei größeren KI-unterstützten Projekten entsteht schnell eine Diskrepanz zwischen implementierter Funktionalität und tatsächlich überprüfter Zuverlässigkeit.

## 6. Was ich an deiner Stelle sofort machen würde

### Phase 1 – Stabilisierung

**Für die nächsten vier Wochen würde ich einen Feature-Freeze einführen.**

| Priorität | Aufgabe                                                         |
| --------- | --------------------------------------------------------------- |
| P0        | Datenverlust beim Export verhindern                             |
| P0        | Backup-System korrigieren                                       |
| P0        | Projektidentifikation vereinheitlichen                          |
| P0        | Wiederherstellung aus Backups testen                            |
| P1        | Undo/Redo korrigieren und testen                                |
| P1        | Fehlerbehandlung vereinheitlichen                               |
| P1        | Automatische Build- und Testpipeline einrichten bzw. überprüfen |
| P1        | Große Datenbestände testen                                      |
| P2        | Abhängigkeiten bereinigen                                       |
| P2        | Mehrsprachigkeit vervollständigen                               |

Vitest und Playwright sind bereits konfiguriert. Für den geprüften aktuellen Commit konnte ich allerdings keinen GitHub-Actions-Lauf feststellen. Die tatsächliche Testabdeckung konnte ich noch nicht verifizieren.

### Phase 2 – Ein vollständiger Praxistest

Ich würde mit DB Studio eine echte Vereinsverwaltung entwickeln.

- Mitgliederverwaltung
- Beitragsverwaltung
- Rechnungen
- Mahnwesen
- Benutzerverwaltung
- Berichte
- Datenimport
- Datensicherung
- Wiederherstellung
- Installation auf einem anderen Computer

Anschließend würde ich dieselbe Anwendung als eigenständigen Quellcode exportieren und außerhalb von DB Studio betreiben.

Wenn dieser gesamte Prozess zuverlässig funktioniert, hast du einen sehr überzeugenden Produktnachweis.

---

## 7. Würde ich das Produkt kaufen?

**Als Entwickler zum Experimentieren:** Ja.

**Als Trainer für Datenbank- und Softwareentwicklung:** Sehr interessant.

**Als kleines Unternehmen zur Verwaltung produktiver Kundendaten:** Beim derzeitigen Kenntnisstand noch nicht.

**Als potenzieller Geschäftspartner:** Ich würde mir unbedingt eine ausführliche Live-Demonstration ansehen wollen.

## 8. Wie ich das Produkt positionieren würde

Ich würde den Schwerpunkt auf eine moderne Access-Alternative für den deutschsprachigen Raum legen.

> **DB Studio Pro – Die visuelle Entwicklungsumgebung für individuelle Geschäftsanwendungen. Lokal. Unabhängig. Mit exportierbarem Quellcode.**

Besonders interessante Zielgruppen wären meiner Einschätzung nach:

- Kleine und mittlere Unternehmen
- Vereine
- Selbstständige
- Bildungseinrichtungen
- Access-Entwickler
- IT-Dienstleister
- Unternehmen mit älteren Access-Anwendungen

Gerade deine Kombination aus lokaler Datenhaltung, visueller Entwicklung und Quellcodeexport könnte für diese Zielgruppen attraktiv sein.

---

# Mein ungeschöntes Fazit

**Ich würde dieses Projekt definitiv weiterentwickeln.**

Die Idee ist gut, die technische Grundlage ist vielversprechend und der erkennbare Entwicklungsumfang ist beachtlich.

Aber ich würde jetzt meine gesamte Entwicklungsstrategie ändern.

Du hast bereits bewiesen, dass du viele Funktionen implementieren kannst. Der nächste entscheidende Schritt ist der Nachweis, dass diese Funktionen gemeinsam zuverlässig funktionieren.

**Das Projekt braucht momentan mehr Qualitätssicherung als Innovation.**

Wenn du die Datenintegrität, Stabilität, Bedienbarkeit und Zuverlässigkeit der Codegeneratoren in den Griff bekommst, sehe ich durchaus das Potenzial für ein kommerzielles Softwareprodukt.

Wenn du hingegen kontinuierlich weitere Funktionen hinzufügst, ohne die bestehenden systematisch abzusichern, riskierst du ein beeindruckendes, aber langfristig kaum wartbares System.

---

*Prüfgrundlage war der private Repository-Stand [e111aa4](https://github.com/ZuEdin/DB-Studio-Desktop/commit/e111aa45376bffb322c93cee3a2bdf43a10e5cb2), Version 2.5.0. Es handelt sich um ein erstes statisches Code-Review ausgewählter Bereiche. Eine vollständige Prüfung aller Module, der Benutzeroberfläche, der Sicherheit und des Laufzeitverhaltens steht noch aus. Ich habe keine Dateien verändert oder Repositories gelöscht.*


Edin, ich habe den gesamten Text deiner GitHub-Analyse zu **DB Studio Desktop** gelesen. Die Analyse ist grundsätzlich sehr positiv, enthält aber einige technisch wichtige Warnungen, die man differenziert betrachten muss.

Der zentrale Punkt ist: Dein Projekt hat offenbar nicht mehr primär ein Entwicklungsproblem, sondern eine Herausforderung hinsichtlich Qualitätssicherung, Datenintegrität und Produktreife.

Ich erkläre dir, was die einzelnen Aussagen konkret bedeuten, welche Konsequenzen sie haben und wie aufwendig die Behebung sein könnte.

# **1. Wie ist die Gesamtbewertung zu verstehen?**

Produktidee

9/10

Technologiewahl

9/10

Funktionsumfang

9/10

Kommerzielles Potenzial

8/10

Softwarearchitektur

7/10

Codequalität

6.5/10

Wartbarkeit

6/10

Datensicherheit

5/10

Marktreife

5/10

Qualitätssicherung

4/10

Aktueller Gesamteindruck

# **7/10**

Geschätztes Potenzial

# **9/10**

Diese Bewertung stammt aus dem hochgeladenen Bericht und ist eine subjektive Einschätzung anhand ausgewählter Quellcodebereiche.&#x20;

Eingefügtes Markdown.md



Was du daraus mitnehmen solltest: Die niedrigen Bewertungen betreffen überwiegend Bereiche, die verbessert werden können, ohne die gesamte Produktidee oder Technologie infrage zu stellen.

Eine schlechte Technologiewahl wäre wesentlich schwieriger zu korrigieren als ein fehlerhaftes Backup-System.

Allerdings bedeutet 5/10 bei Datensicherheit nicht, dass die Hälfte deiner Daten unsicher ist. Ebenso bedeutet 4/10 bei Qualitätssicherung nicht, dass nur 40 % der Anwendung funktionieren. Es handelt sich nicht um gemessene Testergebnisse.

# **2. Was macht DB Studio Desktop besonders?**

Laut Analyse vereinst du Funktionen mehrerer etablierter Softwareprodukte.

[What is the Relationships window? | Microsoft Support](https://images.openai.com/static-rsc-4/_QxSZUPhAxqNr-8Mri_vJwjMUK1kcD1BK_gW6D9MxAI0Nu55KDp4xnN6UJkyY3EalpKzKWFLUo0rey5FVw1K2EbaJwmGaltkNgCzBU70ryHOrqSxxVKPEUO4iE5Kzlxm69tg91tlw7e65iIMg8kytDwqgD2tmm-eA5bERMasl6w?purpose=inline)

**Microsoft Access**

Tabellen, Abfragen, Formulare, Berichte und datenbankbasierte Anwendungen.

[How to Document Your Database with a GUI Tool - DEV Community](https://images.openai.com/static-rsc-4/5XFV7N3_L0oTjp5x046p7HktS6ox-oZDvxHy5OfRBPI7AF_svLjG8u7i_67gKWgpyKbdv39KWFmbvW0e33xoMSmbzGkKmqY2WR_X12BIYKfGqh4WELPGAAaPygbD8wKZV3ESsqveltjHftD9hYJYT6k2AkDsOmp7HNYPbUWZXGg?purpose=inline)

**DBeaver**

Datenbankverwaltung, SQL und Datenbankstrukturen.

[Informationen über den Projektmappen-Explorer - Visual Studio (Windows) | Microsoft Learn](https://images.openai.com/static-rsc-4/FvgpgMSGlRVH6gWVTgDaO-4Y6H4ZlHY9Kd16gu7pJE2Op0H5VgQGEMWtlIbUEa7S3eiKdAVZyOW86exjoFdNXBLy5fktviJJq3Wm26pZang9oUE9-Y5oecsfDLgzPzLSGKVWQwnfvKpRLV2GOH1slNYbswSVTBCu9L3J2jT1VrU?purpose=inline)

**Visual Studio**

Softwareentwicklung und Arbeit mit Quellcode.

[Best Low-Code AI Platforms 2025: Compare Features & Pricing | Appsmith](https://images.openai.com/static-rsc-4/ZdEzWlaWiAtrt4ARb4g-nzlVPv22AklCXvdVlZap6qM-s0488QyTY84u1MU5VP3CQOSEKE5EYSxnlZYZew490tyb6jMMHI1_xuCYHAbIm_g_t_dpOsn-TMutz8LaLPAndHLw1GH4720fAG8Z9oDCtl8SypWBLVjBZ-bOJXMsq14?purpose=inline)

**Retool**

Visuelle Entwicklung von Geschäftsanwendungen.

[Claris | Création d'applications personnalisées, automatisation de tâches et intégration de systèmes](https://images.openai.com/static-rsc-4/DPX0EWhRgTFJq4xkGF82n-1iCKHbWxeNpDNlxOsnn9IJHlHAmRCcehnYYOC0UWCesmNAsigP-m00zV5_Xl7BrdQNcaUH3OZZYTm854AI0n9j-djY56Og2g4Yl5xN5A-hmhVf1rzdnC0uoKkGI9E6oEpccmDEDo8NGDF4JFF5QQ8?purpose=inline)

**FileMaker**

Individuelle datenbankbasierte Geschäftsanwendungen.

[Tổng quan và cách tạo ứng dụng trong Power Apps](https://images.openai.com/static-rsc-4/WHx2K68HdaagzLi9uN74JT6mKvYIu3KCvH7VfwSEjQkkdnHOqXhcG6jFUwqhczp4zxN2CuFQNhvnKQym-ywlwMDFOr8JZo4d7KTNWCzzikMAa48OWtIS3O8YEm3DbXOjgdp_RebwGeo98bQmWc2VX3duqaG96BeWtlfl5GsfuII?purpose=inline)

**Power Apps**

Low-Code-Entwicklung von Unternehmensanwendungen.

Die Analyse behauptet nicht, dass du alle diese Produkte vollständig ersetzen kannst. Sie erkennt vielmehr funktionale Überschneidungen.&#x20;

Eingefügtes Markdown.md



Das eigentliche Differenzierungsmerkmal ist die Kombination aus visueller Entwicklung, lokaler Ausführung und exportierbarem Quellcode.

Gerade für dein geplantes Open-Source-Projekt ist das ein wichtiger Ansatz. Anwender sollen nicht nur eine Anwendung erstellen, sondern diese anschließend auch besitzen und unabhängig weiterentwickeln können.

# **3. Warum die neue Architektur positiv bewertet wird**

Du hast dich laut Bericht von der früheren externen Bridge hin zu nativen Rust-Modulen bewegt.

## **Frühere Architektur**

## **Neue Desktop-Architektur**

Der Vorteil ist, dass die Benutzeroberfläche direkt über die Tauri-IPC-Schnittstelle mit dem nativen Backend kommunizieren kann.

Das ermöglicht weniger externe Prozessabhängigkeiten, eine einfachere Installation und eine klarere Trennung zwischen Benutzeroberfläche und Systemlogik. Es garantiert allerdings nicht automatisch bessere Sicherheit.

Auch die Backend-Ordnerstruktur wurde positiv bewertet:

| Modul        | Naheliegende Zuständigkeit    |
| ------------ | ----------------------------- |
| `db/`        | Datenbankoperationen          |
| `network/`   | Netzwerkkommunikation         |
| `ops/`       | Operative Funktionen, Backups |
| `projects/`  | Projektverwaltung             |
| `runtimes/`  | Laufzeitumgebungen            |
| `system/`    | Betriebssystemfunktionen      |
| `plugins.rs` | Erweiterungssystem            |

Das ist eine gute Grundlage für eine modulare Architektur.&#x20;

Eingefügtes Markdown.md



# **4. Die fünf gefundenen technischen Probleme im Detail**

Das ist der wichtigste Teil des gesamten Berichts.

## **4.1. Kritisch: Datenverlust beim SQLite-Export**

P0 – Kritisch

Der beanstandete Rust-Code:

```
if path.exists() {
    let _ = fs::remove_file(&path);
}

sync_tables_to_sqlite_path(&path, tables)
```

Das Problem ist nicht der SQLite-Export selbst, sondern die Reihenfolge der Operationen.

Aktuelles Verfahren

Bestehende Datenbank

Datenbank löschen

Neue DB erstellen

Fehler = möglicher Datenverlust

Sicheres Verfahren

Bestehende Datenbank

Temporäre DB erstellen

Validierung durchführen

Erst bei Erfolg ersetzen

Stell dir vor, ein Unternehmen verwaltet 50.000 Kundendatensätze. Beim erneuten Export wird die bisherige SQLite-Datei gelöscht. Anschließend tritt ein Fehler auf, beispielsweise weil die Festplatte voll ist.

Die ursprüngliche Exportdatei ist dann möglicherweise verloren.

Zusätzlich ignoriert `let _ =` den Rückgabewert der Löschoperation. Sollte das Löschen fehlschlagen, wird der Fehler an dieser Stelle nicht behandelt.

Die richtige Lösung wäre eine temporäre Datei, eine vollständige Transaktion, eine Integritätsprüfung und ein sicheres Ersetzen der Zieldatei unter Berücksichtigung von Dateisperren und SQLite-Journaldateien.

**Wichtig:** Der Bericht beschreibt ein Risiko für die bestehende SQLite-Zieldatei. Er beweist nicht, dass sämtliche ursprünglichen DB-Studio-Projektdaten verloren gehen.&#x20;

Eingefügtes Markdown.md



## **4.2. Kritisch: Backup-System kann falsche Backups löschen**

P0 – Kritisch

Deine Backup-Rotation arbeitet offenbar mit Dateinamenpräfixen.

```
let prefix = format!("{safe_name}_");
```

Anschließend werden Dateien mit `starts_with()` gesucht.

Das führt zu folgendem Problem:

**Backup-Verzeichnis**

Firma_20261224.dbsp

Richtiges Projekt

Firma_2025_20261224.dbsp

Fälschlicherweise ebenfalls erfasst

Firma_2026_20261224.dbsp

Fälschlicherweise ebenfalls erfasst

Suchpräfix: `Firma_`

Alle drei Dateien entsprechen dem Suchpräfix.

Wenn das System beispielsweise nur die letzten zehn Sicherungen behalten soll, könnte es Sicherungen anderer Projekte in die Rotation einbeziehen und löschen.

Hinzu kommt die Sekundengenauigkeit der Dateinamen. Zwei Sicherungen innerhalb derselben Sekunde könnten denselben Dateinamen erhalten.

### **Bessere Architektur**

&#x20;**backups/**

**550e8400...**

Firma

backup_20261224_123801.dbsp

backup_20261224_123802.dbsp

**7a2c91b4...**

Firma_2025

backup_20261224_123801.dbsp

backup_20261224_123802.dbsp

**9f3e72d1...**

Firma_2026

backup_20261224_123801.dbsp

backup_20261224_123802.dbsp

Jedes Projekt besitzt eine unveränderliche UUID und ein eigenes Backup-Verzeichnis. Zusätzlich sollten die Backup-Dateinamen eindeutig sein, auch wenn mehrere Sicherungen gleichzeitig erstellt werden.

Damit ist es unerheblich, wie der Anwender sein Projekt benennt oder umbenennt.&#x20;

Eingefügtes Markdown.md



## **4.3. Kritisch: Gleichnamige Projekte teilen sich möglicherweise eine Datenbank**

P0 – Kritisch

Der Code verwendet offenbar den Projektnamen zur Identifikation der SQLite-Datei.

```
let safe_name = sanitize_filename(project_name, "Datenbank");

Ok(dir.join(format!("{safe_name}.sqlite")))
```

Beispiel: Zwei unterschiedliche Vereine werden mit DB Studio verwaltet. Beide Projekte heißen Vereinsverwaltung.

Sofern beide Projekte dasselbe Datenbankverzeichnis verwenden, können sie auf dieselbe Datei zugreifen.

Besonders gefährlich wird das, wenn die Synchronisierung vorhandene Tabellen löscht und anschließend neu erstellt.

Die Lösung ist relativ einfach: eine konsequente Trennung zwischen Identität und Anzeigename.

```
{
  "projectId": "550e8400-e29b-41d4-a716-446655440000",
  "projectName": "Vereinsverwaltung"
}
```

Intern wird ausschließlich die `projectId` verwendet.

Das sollte für SQLite-Dateien, Backups, Projektverzeichnisse, temporäre Dateien, Caches und Wiederherstellungen gelten.

Die Migration bestehender Projekte muss dabei berücksichtigt werden, damit bisherige Datenbanken weiterhin gefunden werden.&#x20;

Eingefügtes Markdown.md



## **4.4. Undo und Redo funktionieren möglicherweise nicht korrekt**

P1 – Hoch

Hier geht es um die Verwendung von Zustand und Immer.

Immer kann bei einer Zustandsänderung zwei Arten von Patches erzeugen:

- `patches`: Was wurde verändert?
- `inversePatches`: Wie mache ich diese Änderung rückgängig?

Das kannst du hier vereinfacht ausprobieren:

Interaktive Undo-/Redo-Demonstration

Aktueller Tabellenname

# **Kunden**

Umbenennen

&#x20;Undo

&#x20;Redo

Änderungsverlauf

Kunden

Aktiv

Der Bericht beanstandet folgende Implementierung:

```
const [, redoPatches] = produceWithPatches(
    state,
    (draft: any) => {
        applyPatches(draft, inversePatches);
    }
);
```

`produceWithPatches()` liefert grundsätzlich drei Werte:

```
const [
    nextState,
    patches,
    inversePatches
] = produceWithPatches(state, recipe);
```

Die beanstandete Stelle verwendet den zweiten Rückgabewert. Dieser beschreibt jedoch die gerade ausgeführte Rückgängig-Operation.

Um diese Rückgängig-Operation wieder rückgängig zu machen, benötigt man normalerweise deren inverse Patches, also den dritten Rückgabewert.

Das ist vermutlich ein logischer Fehler und kein grundlegendes Architekturproblem. Die vollständige Store-Implementierung muss allerdings geprüft werden, bevor man die Korrektur durchführt.&#x20;

Eingefügtes Markdown.md



## **4.5. Projektverwaltung skaliert möglicherweise schlecht**

P1 – Performance

Beim Speichern eines Projektes werden laut Bericht andere Projektdateien durchsucht, eingelesen und als JSON verarbeitet, um die passende Projekt-ID zu finden.

Bei wenigen Projekten fällt das kaum auf. Bei vielen großen Projekten kann es jedoch zu unnötigen Festplattenzugriffen kommen.

**Simulation des theoretischen Leseaufwands**

Anzahl der Projekte

**100**

Durchschnittliche Projektgröße

**20 MB**

Maximaler theoretischer Leseaufwand pro Suche

# **2 000 MB**

Verzeichnissuche mit vollständigem EinlesenDirekter Zugriff über Projekt-ID – keine vollständige Verzeichnissuche

Theoretisches Worst-Case-Szenario, keine gemessenen Performancewerte.

Eine mögliche Lösung wäre eine zentrale Projektregistrierung.

```
{
  "projects": [
    {
      "id": "550e8400...",
      "name": "Vereinsverwaltung",
      "path": "projects/550e8400/project.dbsp"
    },
    {
      "id": "7a2c91b4...",
      "name": "Lagerverwaltung",
      "path": "projects/7a2c91b4/project.dbsp"
    }
  ]
}
```

Alternativ könnte eine kleine SQLite-Datenbank als Projektregister dienen.

Dann muss DB Studio nicht mehr alle Projektdateien öffnen, um ein einzelnes Projekt zu finden.

Der Bericht beschreibt hier ein theoretisches Skalierungsproblem, keinen tatsächlich gemessenen Performanceengpass.&#x20;

Eingefügtes Markdown.md



# **5. Was bedeutet die Aussage, das Projekt sei zu umfangreich?**

Das ist keine Kritik daran, dass du viele Funktionen entwickelt hast.

Die Kritik richtet sich gegen die zunehmende Anzahl an Abhängigkeiten zwischen den Funktionen.

Schematische Darstellung möglicher Modulabhängigkeiten, keine aus dem Repository ermittelte Abhängigkeitsanalyse.

Beispielsweise änderst du etwas am Datenbankdesigner. Diese Änderung könnte Auswirkungen auf den Formulardesigner, Berichtsgenerator, SQL-Designer, Codegenerator, Access-Import und die Projektserialisierung haben.

Eine Funktion isoliert zu implementieren ist wesentlich einfacher, als sicherzustellen, dass sie mit allen anderen Funktionen zuverlässig zusammenarbeitet.

Mathematisch wächst die Anzahl möglicher paarweiser Modulbeziehungen folgendermaßen:

025050075010005101520253040

Das bedeutet nicht, dass tatsächlich jedes Modul mit jedem anderen verbunden ist. Es veranschaulicht aber, weshalb eine saubere modulare Architektur so wichtig ist.

Ich würde deshalb nicht unbedingt Funktionen entfernen. Ich würde sie nach Verantwortlichkeiten und Abhängigkeiten organisieren.

# **6. Was bedeutet die Kritik an KI-generiertem Code?**

Der Bericht erkennt verschiedene typische Auffälligkeiten:

| Auffälligkeit                   | Tatsächliche Bedeutung                                       |
| ------------------------------- | ------------------------------------------------------------ |
| Unterschiedliche Codequalität   | Fehlende einheitliche Entwicklungsstandards                  |
| Verwendung von `any`            | TypeScript-Typsicherheit wird teilweise umgangen             |
| Ignorierte Fehler               | Fehler können unbemerkt bleiben                              |
| Doppelte Abhängigkeiten         | Mögliche Versionskonflikte und Wartungsaufwand               |
| Sehr umfangreiche Dokumentation | Dokumentierte Funktionen müssen praktisch verifiziert werden |

Keine dieser Auffälligkeiten beweist, dass der Code von einer KI geschrieben wurde.&#x20;

Eingefügtes Markdown.md



Ich würde die Verwendung von KI auch nicht grundsätzlich negativ bewerten. Entscheidend ist, dass du verbindliche Qualitätsstandards festlegst und diese automatisiert überprüfst.

Gerade mit Codex kannst du diese Aufgabe gut angehen.

# **7. Wie ich DB Studio Desktop jetzt weiterentwickeln würde**

Anstatt einen Agenten mit der gesamten Anwendung zu beauftragen, würde ich mehrere getrennte Aufgabenbereiche definieren.

Dabei würde ich Codex als übergeordneten Integrationsagenten einsetzen und die einzelnen Aufgaben in getrennten Git-Worktrees bearbeiten lassen. Änderungen an gemeinsam genutzten Schnittstellen müssen vorher abgestimmt werden.

## **Geschätzter Arbeitsaufwand**

Die folgenden Stunden sind meine groben Planungsschätzungen, keine aus dem Repository ermittelten Werte.

| Aufgabe                                   | Aufwand         |
| ----------------------------------------- | --------------- |
| SQLite-Export absichern                   | 3–8 Std.        |
| Backup-System korrigieren                 | 4–10 Std.       |
| Projekt-ID vereinheitlichen und Migration | 8–20 Std.       |
| Undo/Redo korrigieren                     | 3–8 Std.        |
| Projektverwaltung optimieren              | 4–12 Std.       |
| Fehlerbehandlung vereinheitlichen         | 12–30 Std.      |
| Automatisierte Regressionstests           | 20–50 Std.      |
| Build- und CI-Pipeline                    | 6–16 Std.       |
| Backup-/Restore-Belastungstests           | 8–20 Std.       |
| Vollständiger Praxistest                  | 20–50 Std.      |
| **Gesamt**                                | **88–224 Std.** |

Mit KI-Agenten könnte die aktive menschliche Arbeitszeit geringer ausfallen. Trotzdem müssen die Ergebnisse überprüft werden. Parallele Agenten ersetzen keine Qualitätssicherung.

# **8. Was ist mit Qualitätssicherung konkret gemeint?**

Ich würde für DB Studio eine mehrstufige Testarchitektur aufbauen.

| Testart          | Beispiel für DB Studio                                     |
| ---------------- | ---------------------------------------------------------- |
| Unit-Test        | SQL-Generator erzeugt korrektes SQL                        |
| Komponententest  | Formularfelder werden korrekt gespeichert                  |
| Integrationstest | React übergibt Daten korrekt an Rust                       |
| End-to-End-Test  | Anwender erstellt ein vollständiges Projekt                |
| Regressionstest  | Ein behobener Fehler tritt nicht erneut auf                |
| Migrationstest   | Alte Projekte lassen sich weiterhin öffnen                 |
| Belastungstest   | Verarbeitung großer Datenmengen                            |
| Recovery-Test    | Wiederherstellung nach einem Absturz                       |
| Sicherheitstest  | Dateizugriffe und Berechtigungen                           |
| Generator-Test   | Exportierte Anwendung lässt sich kompilieren und ausführen |

Die vorhandene Konfiguration von Vitest und Playwright ist laut Bericht bereits ein Anfang. Ob die vorhandenen Tests ausreichend sind, wurde aber nicht verifiziert.&#x20;

Eingefügtes Markdown.md



# **9. Mein Vorschlag für die nächsten Produktversionen**

Da die untersuchte Version 2.5.0 ist, würde ich folgende Roadmap vorschlagen. Die Versionsnummern sind dabei lediglich mein Vorschlag.

1. **Version 2.5.1 – Data Integrity Release**

   SQLite-Export, Projektidentifikation, Backup-System und Wiederherstellung absichern.
2. **Version 2.6.0 – Stability Release**

   Undo/Redo, Fehlerbehandlung, Performance, automatisierte Tests und CI-Pipeline.
3. **Version 2.7.0 – Production Validation**

   Reale Referenzanwendungen erstellen, Codegeneratoren überprüfen, Installationen auf unterschiedlichen Rechnern testen.
4. **Version 3.0.0 – Open Source Community Release**

   Entwicklerdokumentation, Contribution Guidelines, Plugin-Schnittstellen, Beispielprojekte, öffentliche Roadmap und Community-Aufbau.

# **10. Persönliche Einordnung des Berichts**

Ich würde den Bericht weder als vernichtende Kritik noch als Bestätigung vollständiger Marktreife verstehen.

Er zeigt vielmehr, dass du eine ambitionierte Software mit einer vielversprechenden technischen Grundlage entwickelt hast und dass nun der Übergang von der funktionsorientierten Entwicklung zur Produktentwicklung ansteht.

| Funktionsorientierte Entwicklung | Produktentwicklung                    |
| -------------------------------- | ------------------------------------- |
| Funktion implementieren          | Funktion zuverlässig betreiben        |
| Erfolgreicher Normalfall         | Auch Fehlerfälle beherrschen          |
| Code generieren                  | Generierten Code automatisch testen   |
| Backup erstellen                 | Wiederherstellung nachweisen          |
| Projekt speichern                | Datenintegrität garantieren           |
| Anwendung starten                | Installation und Updates absichern    |
| Dokumentation schreiben          | Dokumentierte Funktionen verifizieren |

**Ich würde DB Studio Desktop keinesfalls neu schreiben.** Die im Bericht genannten Probleme rechtfertigen keinen vollständigen Neubau.

Ich würde auch nicht grundsätzlich auf weitere Innovation verzichten, sondern die bestehende Funktionalität zunächst systematisch absichern.

Für dein Open-Source-Vorhaben sehe ich insbesondere folgende Produktpositionierung:

> **DB Studio Desktop – Eine freie, lokale Entwicklungsplattform für individuelle Datenbankanwendungen. Visuell entwickeln, unabhängig betreiben und den vollständigen Quellcode besitzen.**

Das wäre eine deutlich klarere Botschaft, als gleichzeitig mit Access, DBeaver, Visual Studio, Retool und Power Apps konkurrieren zu wollen.

**Die wichtigste Einschränkung:** Der ursprüngliche Bericht basiert auf einer statischen Prüfung ausgewählter Codebereiche des Commits `e111aa4`, Version 2.5.0. Die Anwendung wurde nicht kompiliert oder interaktiv getestet. Auch ich habe für diese Erklärung keine erneute Repository-Prüfung durchgeführt. Die fünf genannten Schwachstellen sind daher gezielt zu verifizierende Befunde und keine vollständige Bewertung der gesamten Anwendung.&#x20;

Eingefügtes Markdown.md


Jetzt wird für mich die eigentliche technologische Vision hinter DB Studio wesentlich deutlicher.

**DB Studio ist nicht nur eine Low-Code-Plattform oder eine Access-Alternative. Es ist auch eine Plattform zur effizienteren KI-gestützten Softwareentwicklung durch deterministische Codegenerierung.**

Du möchtest vermeiden, dass eine KI immer wieder Code generiert, dessen Struktur bereits bekannt ist.

Das ist ein fundamentaler Unterschied zur herkömmlichen KI-gestützten Softwareentwicklung.

## **1. Herkömmliche KI-Entwicklung vs. DB Studio**

**Herkömmliche KI-Entwicklung**

Anforderungen

KI analysiert

KI generiert Datenmodell

KI generiert Backend

KI generiert CRUD

KI generiert Formulare

KI korrigiert Fehler

Wiederkehrender Tokenverbrauch

**DB Studio Entwicklung**

Anforderungen

Datenmodell / JSON

**DB Studio Generator**

Backend, CRUD, SQL, Formulare

Keine KI-Tokens erforderlich

Funktionsfähige Anwendung

KI optimiert Design und individuelle Logik

Gezielter Tokenverbrauch

Die KI muss nicht zum hundertsten Mal einen CRUD-Controller, einen React-Dialog oder eine Datenbankverbindung schreiben.

Der Generator kennt diese Aufgaben bereits.

## **2. Die KI sollte nur noch das Unbekannte bearbeiten**

| Aufgabe                          | Generator | KI |
| -------------------------------- | --------- | -- |
| Datenbanktabellen erstellen      | ✓         |    |
| SQL-Skripte erzeugen             | ✓         |    |
| Fremdschlüsselbeziehungen        | ✓         |    |
| CRUD-Endpunkte                   | ✓         |    |
| TypeScript-Interfaces            | ✓         |    |
| React-Formulare                  | ✓         |    |
| Standardvalidierungen            | ✓         |    |
| Tabellenansichten                | ✓         |    |
| Suchfunktionen                   | ✓         |    |
| Standardnavigation               | ✓         |    |
| Formularfelder positionieren     | ✓         | ✓  |
| Individuelles UI-Design          |           | ✓  |
| Komplexe Geschäftslogik          |           | ✓  |
| Individuelle Kundenanforderungen |           | ✓  |
| Architekturberatung              |           | ✓  |

**Warum sollte eine KI für etwas Tokens verbrauchen, das ein klassischer Algorithmus zuverlässig und reproduzierbar erledigen kann?**

## **3. Wie groß könnte die Tokenersparnis sein?**

Hier eine interaktive Modellrechnung. Die Ausgangswerte sind hypothetisch und keine tatsächlich gemessenen DB-Studio-Verbrauchswerte.

### **DB Studio – Token-Ersparnis-Rechner**

Herkömmlicher KI-Tokenverbrauch pro Projekt

**500 000**

Durch Generator ersetzbarer Tokenaufwand

**85%**

Anzahl der Projekte

**10**

Herkömmliche KI-Entwicklung

## **5 000 000 Tokens**

Entwicklung mit DB Studio

## **750 000 Tokens**

Eingesparte Tokens

# **4 250 000**

Tokenreduktion

# **85%**

Hinzu kommt, dass ein Generator nicht bei jeder Ausführung den gesamten Projektkontext erneut analysieren muss.

Das spart potenziell nicht nur Tokens, sondern auch Entwicklungszeit, Rechenleistung und Korrekturschleifen.

## **4. Die nächste Evolutionsstufe: KI bearbeitet JSON statt React-Code**

Hier sehe ich besonders großes Potenzial für DB Studio.

Angenommen, du hast ein Kundenformular mit 20 Feldern. Das Formular, die Datenbindung, die Validierung und die CRUD-Logik sind bereits vorhanden.

Warum sollte die KI das gesamte React-Formular neu schreiben, wenn lediglich die Positionierung verändert werden soll?

Die KI könnte stattdessen eine kompakte Layoutdefinition bearbeiten.

```
{
  "form": "Kunden",
  "columns": 2,
  "fields": [
    { "field": "Vorname", "row": 1, "col": 1 },
    { "field": "Nachname", "row": 1, "col": 2 },
    { "field": "Email", "row": 2, "span": 2 },
    { "field": "PLZ", "row": 3, "col": 1 },
    { "field": "Ort", "row": 3, "col": 2 }
  ]
}
```

DB Studio übernimmt anschließend das Rendering oder die Codegenerierung.

### **Interaktives Beispiel**

Hier wird dasselbe Formular ausschließlich durch die Layoutkonfiguration verändert. Die Formularfelder und ihre Funktionalität bleiben bestehen.

DB Studio – Schema Driven UI

1 Spalte2 Spalten3 Spalten

KompaktStandard

## **Kundenstammdaten**

Vorname

Max

Nachname

Mustermann

Kundennummer

K-1001

E-Mail

max\@example.com

Telefon

+43 ...

Straße

Musterstraße 1

PLZ

4600

Ort

Wels

Land

Österreich

Vereinfachte Layout-Demonstration, keine Anbindung an DB Studio.

Geänderte Konfiguration

&#x20;Kopieren

{\
&#x20; "columns": 2,\
&#x20; "density": "normal"\
}

Anstatt hunderte Zeilen React-Code neu zu generieren, muss die KI möglicherweise nur wenige Zeilen JSON verändern.

Das entspricht auch deinem Ansatz der schemaorientierten Benutzeroberflächen.

## **5. DB Studio als Compiler für Geschäftsanwendungen**

Ich würde die Architektur langfristig ähnlich einem Compiler betrachten.

Die KI schreibt nicht mehr primär die Anwendung. Sie beschreibt die Anwendung. DB Studio übersetzt diese Beschreibung in Quellcode.

Das würde auch bedeuten, dass ein wesentlich kleineres KI-Modell für viele Entwicklungsaufgaben ausreichen könnte. Selbst lokale Modelle könnten strukturierte Anforderungen verarbeiten, ohne große Mengen an React- oder C#-Code erzeugen zu müssen.

## **6. Was ich zusätzlich implementieren würde**

| Erweiterung                     | Nutzen                                                |
| ------------------------------- | ----------------------------------------------------- |
| DB Studio CLI                   | Generator direkt durch KI-Agenten steuerbar           |
| MCP-Server                      | Integration mit kompatiblen KI-Entwicklungswerkzeugen |
| JSON-Schema-Validierung         | Fehlerhafte KI-Ausgaben frühzeitig erkennen           |
| Inkrementelle Generierung       | Nur geänderte Module neu generieren                   |
| Layout-Patches                  | Nur Positionen und Eigenschaften ändern               |
| Token-Benchmark                 | Tatsächliche Einsparungen nachweisen                  |
| Geschützte Custom-Code-Bereiche | Individuellen Code bei Neugenerierung erhalten        |
| Headless Generator              | Anwendungen ohne grafische Oberfläche generieren      |
| Kompakte DSL                    | Noch weniger Kontext und Tokenverbrauch               |

Besonders wichtig wäre die Trennung zwischen generiertem und individuell entwickeltem Code. Sonst besteht die Gefahr, dass der Generator bei einer erneuten Ausführung die Anpassungen eines Entwicklers oder KI-Agenten überschreibt.

## **7. Eine vollkommen neue Produktpositionierung**

Ich würde DB Studio nicht ausschließlich als Access-Alternative bewerben. Das würde einen wesentlichen Teil deiner Idee unterschlagen.

DB Studio könnte an der Schnittstelle zwischen klassischer Softwareentwicklung, Low-Code, Model-Driven Development und KI-gestützter Entwicklung positioniert werden.

# **DB STUDIO**

Open Source · AI-Efficient · Model-Driven

# **Generate the predictable. AI for the exceptional.**

Less Tokens. Less Repetition. More Software.

Free forever. For everyone.

Dein Ansatz ist damit nicht gegen KI gerichtet, sondern auf einen effizienteren Einsatz von KI ausgerichtet.

Die tatsächliche Tokenersparnis würde ich unbedingt anhand mehrerer identischer Referenzanwendungen messen – einmal vollständig mit KI entwickelt und einmal mit DB Studio plus KI. Wenn sich dabei eine erhebliche Einsparung nachweisen lässt, wäre das ein starkes, objektives Argument für die internationale Verbreitung.

**KI sollte ihre Intelligenz für Probleme einsetzen, die Intelligenz benötigen. Für alles Wiederholbare gibt es Generatoren.**