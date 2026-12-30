# Testing Guide (Leitfaden für Tester & QA)

[English](TESTING_GUIDE.en.md) · **Deutsch**

Stand: DB Studio Pro 2.6.0 (Public Beta)

Dieses Dokument richtet sich an **QA-Tester, externe Prüfer und Entwickler**, die automatisierte oder manuelle Tests in DB Studio Pro ausführen.

---

## ⚠️ WICHTIG vor dem Testen: Clean Code (`snake_case`) ist standardmäßig aktiv!

In DB Studio Pro ist **Clean Code** standardmäßig **eingeschaltet** (`Datei → Optionen → Clean Code`).

### Was bedeutet das für Tests?
Wenn ein Test oder ein Benutzer eine Tabelle oder Spalte mit Großbuchstaben, Umlauten, Leerzeichen oder reservierten SQL-Schlüsselwörtern anlegt, normalisiert DB Studio den **technischen Bezeichner (`name`)** automatisch:

| Eingabe im Dialog / Test | Gespeicherter technischer Name (`name`) | Anzeigename (`caption`) |
| --- | --- | --- |
| `Bauprojekte` | `bauprojekte` | `Bauprojekte` |
| `Members` | `members` | `Members` |
| `KundenÜbersicht` | `kunden_uebersicht` | `KundenÜbersicht` |
| `Straße & Hausnr.` | `strasse_hausnr` | `Straße & Hausnr.` |
| `123Kunden` | `tbl_123_kunden` | `123Kunden` |
| `Select` (Spalte) | `col_select` | `Select` |
| `Order` (Tabelle) | `tbl_order` | `Order` |

### Warum Tests sonst fehlschlagen können
- **Sidebar / Datenmodell / Export / SQL:** Prüft ein Test z. B. hart auf `expect(sidebar).toContainText('Bauprojekte')` oder `expect(table.name).toBe('Members')`, schlägt der Test fehl, weil der technische Name `bauprojekte` bzw. `members` lautet!
- **QBE-Grid / UI-Beschriftungen:** In lesbaren UI-Ansichten wird teilweise die `caption` (`Bauprojekte`) angezeigt, während die Datenbank- und Code-Schicht immer den normalisierten Namen (`bauprojekte`) nutzt.

### Wie man richtig damit umgeht
1. **Empfohlen (Standard):** Tests direkt gegen den Clean-Code-Namen schreiben (z. B. `bauprojekte` / `members` oder case-insensitiv `/bauprojekte/i`).
2. **Wenn ein Test bewusst unnormalisierte Legacy-Namen prüfen soll:**
   - **Im UI:** *Datei → Optionen → Clean Code* → Schalter **Clean Code** deaktivieren.
   - **In Unit-/E2E-Tests:** Vor dem Anlegen im Store `useConfigStore.getState().setCleanCodeEnabled(false)` (bzw. `localStorage`) setzen und nach dem Test wieder aktivieren.

---

## 1. Automatisierte Test-Suiten (Befehlsübersicht)

| Suite | Befehl | Was wird geprüft? |
| --- | --- | --- |
| **TypeScript Lint** | `npm run lint` | Typprüfung (`tsc --noEmit`) für das gesamte Frontend |
| **Frontend Unit & Integration (Vitest)** | `npm --prefix frontend test -- --run` | 40+ Testdateien (Clean Code, SQL-Typen, Aktionsabfragen, Excel Multi-Sheet, 18 Sprachen, Generator-Parität, Security-Hardening) |
| **Rust Core Unit Tests** | `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` | 53+ Tests (Atomares Speichern, Backups, SQLite, SQL-Safety-Guards, Access-Edge-Cases, `.dbsp` v2.0, Schema-Evolution, Inkrementeller Writer, Quality Gate, KI-Kontext) |
| **Playwright E2E (Browser)** | `npm run test:e2e` | End-to-End-UI-Abläufe (Smoke, Optionen, Ribbon, Aktionsabfragen, Rollen, Sprachen) |
| **Cross-Stack Contract Parity** | `npm --prefix frontend test -- --run tests/generatorContractParity.test.ts` | Fachliche Parität über `.NET 10`, `Laravel 12`, `Python/FastAPI` & `Node/Express` |
| **Live-HTTP Contract Runner** | `node scripts/run-contract-tests.mjs --parent kunden --child bestellungen --base-url http://127.0.0.1:5050` | Live-Prüfung einer laufenden generierten REST-API |
| **Clean Code 2.0 Quality Gate** | `dbstudio-cli quality-check <proj.dbsp> --stack dotnet-react` | 15-Punkte-Qualitätsbericht für generierten Code |

---

## 2. Häufige Stolpersteine & Voraussetzungen

1. **Playwright Chromium fehlt:** Vor dem ersten E2E-Lauf einmalig `npx playwright install chromium` ausführen.
2. **Übersprungene Tests (`skipped` / `ignored`):**
   - `e2e/access.spec.ts` und `e2e/club.spec.ts` sowie einzelne Rust-Tests (`access_fixture_roundtrip`, `club_excel_sqlite_restore`) sind absichtlich übersprungen, wenn keine Access-OLEDB-Fixtures (`ACCESS_FIXTURES`) bzw. kein Vereinsdemo-Export (`CLUB_EXPORT`) gesetzt sind.
3. **i18n-Konsistenztest (`tests/i18nConsistency.test.ts`):**
   - Prüft alle 18 Sprachen sowie barrierefreie `title`/`aria-label`-Attribute an allen Icon-Buttons. Fest kodierte deutsche Texte in `title="..."` führen bewusst zu einem Testfehler — immer `t('...')` verwenden!
4. **Offline-Test (Flugmodus):**
   - Für Release-Abnahmen wird das installierte `.msi` bei deaktiviertem Netzwerk gestartet; `sql-wasm.wasm` muss lokal aus dem Bundle geladen werden (0 externe CDN-Anfragen).

Siehe auch:
- [docs/Praxistest-Leitfaden.md](Praxistest-Leitfaden.md) (3 betreute externe Praxistests)
- [docs/Contract-Test-Standard.md](Contract-Test-Standard.md) (REST-Vertragsstandard `C1–C7`)
- [docs/Access-Pruefung.md](Access-Pruefung.md) (Access-Migrations-Abnahme)
