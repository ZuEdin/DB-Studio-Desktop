# Testing Guide (QA & Testers)

**English** · [Deutsch](TESTING_GUIDE.md)

Status: DB Studio Pro 2.6.0 (Public Beta)

This guide is intended for **QA testers, external reviewers, and developers** running automated or manual tests against DB Studio Pro.

---

## ⚠️ IMPORTANT Before Testing: Clean Code (`snake_case`) Is Enabled by Default!

In DB Studio Pro, **Clean Code** is **enabled by default** (`File → Options → Clean Code`).

### What Does This Mean for Tests?
Whenever a test or user creates a table or column with uppercase letters, umlauts, spaces, or reserved SQL keywords, DB Studio automatically normalizes the **technical identifier (`name`)** while preserving the human-readable `caption`:

| Dialog / Test Input | Stored Technical Name (`name`) | Display Label (`caption`) |
| --- | --- | --- |
| `Bauprojekte` | `bauprojekte` | `Bauprojekte` |
| `Members` | `members` | `Members` |
| `KundenÜbersicht` | `kunden_uebersicht` | `KundenÜbersicht` |
| `Straße & Hausnr.` | `strasse_hausnr` | `Straße & Hausnr.` |
| `123Kunden` | `tbl_123_kunden` | `123Kunden` |
| `Select` (column) | `col_select` | `Select` |
| `Order` (table) | `tbl_order` | `Order` |

### Why Tests May Otherwise Fail
- **Sidebar / Data Model / Export / SQL:** A test asserting strictly `expect(sidebar).toContainText('Bauprojekte')` or `expect(table.name).toBe('Members')` will fail because the normalized technical identifier is `bauprojekte` or `members`.
- **QBE Grid / UI Labels:** Human-readable UI labels may display `caption` (`Bauprojekte`), whereas the database and generated code layers always use the normalized technical name (`bauprojekte`).

### How to Handle It Properly
1. **Recommended (default):** Write assertions against the normalized Clean Code identifier (e.g. `bauprojekte` / `members`, or case-insensitive `/bauprojekte/i`).
2. **If a test intentionally verifies legacy unnormalized names:**
   - **In the UI:** *File → Options → Clean Code* → disable the **Clean Code** toggle.
   - **In unit/E2E tests:** Call `useConfigStore.getState().setCleanCodeEnabled(false)` (or set `localStorage`) before creating objects and re-enable it afterward.

---

## 1. Automated Test Suites (Command Reference)

| Suite | Command | What It Verifies |
| --- | --- | --- |
| **TypeScript Lint** | `npm run lint` | Full frontend type checking (`tsc --noEmit`) |
| **Frontend Unit & Integration (Vitest)** | `npm --prefix frontend test -- --run` | 40+ test files (Clean Code, SQL types, action queries, Excel multi-sheet, 18 languages, generator parity, security hardening) |
| **Rust Core Unit Tests** | `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` | 53+ tests (atomic save, backups, SQLite, SQL safety guards, Access edge cases, `.dbsp` v2.0, schema evolution, incremental writer, Quality Gate, AI context) |
| **Playwright E2E (Browser)** | `npm run test:e2e` | End-to-end UI flows (smoke, options, ribbon, action queries, roles, languages) |
| **Cross-Stack Contract Parity** | `npm --prefix frontend test -- --run tests/generatorContractParity.test.ts` | Behavioral parity across `.NET 10`, `Laravel 12`, `Python/FastAPI` & `Node/Express` |
| **Live-HTTP Contract Runner** | `node scripts/run-contract-tests.mjs --parent kunden --child bestellungen --base-url http://127.0.0.1:5050` | Live verification against a running generated REST API |
| **Clean Code 2.0 Quality Gate** | `dbstudio-cli quality-check <proj.dbsp> --stack dotnet-react` | 15-point quality report for generated code |

---

## 2. Common Pitfalls & Prerequisites

1. **Missing Playwright Chromium:** Run `npx playwright install chromium` once before your first E2E run.
2. **Intentionally skipped / ignored tests:**
   - `e2e/access.spec.ts`, `e2e/club.spec.ts`, and three Rust fixture tests (`access_fixture_roundtrip`, `access_fixture_restore`, `club_excel_sqlite_restore`) are skipped unless `ACCESS_FIXTURES` or `CLUB_EXPORT` environment variables are provided.
3. **i18n consistency test (`tests/i18nConsistency.test.ts`):**
   - Verifies all 18 locales plus accessible `title`/`aria-label` attributes on icon buttons. Hardcoded text inside `title="..."` fails the test by design — always use `t('...')`.
4. **Offline test (airplane mode):**
   - For release sign-off, launch the installed `.msi` with network disabled; `sql-wasm.wasm` must load from the local bundle with 0 external CDN requests.

See also:
- [docs/Praxistest-Leitfaden.md](Praxistest-Leitfaden.md) *(DE)* – 3 supervised external field tests
- [docs/Contract-Test-Standard.md](Contract-Test-Standard.md) *(DE)* – REST contract standard (`C1–C7`)
- [docs/Access-Pruefung.md](Access-Pruefung.md) *(DE)* – Access migration verification log
