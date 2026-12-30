# Contributing to DB Studio Pro

**English** · [Deutsch](CONTRIBUTING.de.md)

Thank you for your interest in **DB Studio Pro Desktop**! Contributions in the form of bug reports, tests, documentation improvements, translations, and pull requests are very welcome.

---

## 1. Local Development Prerequisites

- **Node.js 22+** (CI uses Node 24) and `npm`
- **Rust (stable)** via `rustup` including `cargo`
- **Windows:** WebView2 Runtime, Visual Studio C++ Build Tools (for `src-tauri`)
- **Linux / macOS:** see [docs/INSTALLATION.en.md](docs/INSTALLATION.en.md)

## 2. Repository Setup

```bash
git clone https://github.com/ZuEdin/DB-Studio-Desktop.git
cd DB-Studio-Desktop
npm ci
npm --prefix frontend ci
```

Start the browser dev server or the full desktop app:

```bash
# React UI only (Vite)
npm run dev

# Full Tauri desktop app (Frontend + Rust backend)
npm run tauri -- dev
```

## 3. Required Checks Before Opening a Pull Request

Please make sure the following commands pass locally without errors:

```bash
# 1. TypeScript type checking
npm run lint

# 2. Frontend unit tests (Vitest)
npm test

# 3. Rust unit tests (src-tauri)
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib

# 4. Production frontend build
npm run build
```

Optional Playwright E2E tests:

```bash
npm run test:e2e
```

> **Bug-fix rule:** Whenever possible, start by writing a minimal test that reproduces the bug, then fix it and keep the test permanently in the suite. See [docs/TESTING_GUIDE.en.md](docs/TESTING_GUIDE.en.md) for Clean Code naming details.

## 4. Pull Request Guidelines

- **Small, focused changes:** Avoid mixing large refactorings with new features.
- **No sensitive data:** Never commit real customer databases, passwords, local `.env` files, or personal file paths. Use synthetic data only for tests.
- **Data integrity first:** Changes to import pipelines (Access, Excel, SQL), project persistence (`save_local_project`, `backups.rs`), or code generators must include verifiable tests.
- **Keep i18n consistent:** Maintain new UI strings in `frontend/locales/` (at least `en` and `de`). `frontend/tests/i18nConsistency.test.ts` checks static `t(...)` keys automatically.

## 5. Bug Reports & Feature Requests

When reporting a bug, please include:
1. Operating system & DB Studio version
2. Selected workflow / generator (e.g., Access import, Python/FastAPI, Laravel 12, .NET 10)
3. Steps to reproduce (using anonymized/synthetic sample data)
4. Expected vs. actual behavior (including error messages or audit reports)

## 6. License

By submitting a pull request, you agree that your contribution will be licensed under the **Apache License 2.0** ([LICENSE.txt](LICENSE.txt)). See also [NOTICE.txt](NOTICE.txt) and [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
