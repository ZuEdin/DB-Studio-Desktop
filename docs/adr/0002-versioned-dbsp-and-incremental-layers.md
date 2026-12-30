# ADR 0002 – Versioniertes `.dbsp`-Format & Verlustfreie Schichtentrennung

**Status:** Angenommen · **Datum:** 2026-12-30

## Kontext
Wenn Entwickler eine generierte Anwendung über Monate anpassen und später neue Tabellen/Felder in DB Studio hinzufügen, darf eine erneute Generierung keinen individuellen Code zerstören. Ebenso müssen ältere `.dbsp`-Dateien langfristig lesbar bleiben.

## Entscheidung
1. `.dbsp` erhält eine explizite `formatVersion` (`2.0`, abwärtskompatibel zu `1.0`), eine SHA-256-Datenprüfsumme (`checksumSha256`) und eine `migrationHistory` mit Pflicht-Backup vor Format-Upgrades.
2. Alle Tabellen, Felder und Beziehungen tragen stabile interne IDs, damit `schema_evolution.rs` Umbenennungen (`ALTER TABLE RENAME`) zuverlässig von destruktiven Drops unterscheiden kann.
3. Generierte Projekte trennen strikt `Generated/` (`FileOwnership::Generated`) von `Custom/` (`FileOwnership::CustomScaffold`). `CustomScaffold`-Dateien werden niemals überschrieben; manuell editierte `Generated/`-Dateien werden im `--incremental`-Modus geschützt.

## Konsequenzen
- DB Studio wird vom einmaligen Projektgenerator zum dauerhaften Begleiter über den gesamten Lebenszyklus einer Anwendung.
