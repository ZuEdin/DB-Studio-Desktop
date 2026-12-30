# Mitwirken an DB Studio Pro (Contributing Guide)

[English](CONTRIBUTING.md) · **Deutsch**

Vielen Dank für dein Interesse an **DB Studio Pro Desktop**! Beiträge in Form von Fehlerberichten, Tests, Dokumentationsverbesserungen, Übersetzungen und Pull Requests sind herzlich willkommen.

---

## 1. Voraussetzungen für die lokale Entwicklung

- **Node.js 22+** (CI nutzt Node 24) und `npm`
- **Rust (stable)** über `rustup` inkl. `cargo`
- **Windows:** WebView2 Runtime, Visual Studio C++ Build Tools (für `src-tauri`)
- **Linux / macOS:** siehe [docs/INSTALLATION.md](docs/INSTALLATION.md)

## 2. Repository einrichten

```bash
git clone https://github.com/ZuEdin/DB-Studio-Desktop.git
cd DB-Studio-Desktop
npm ci
npm --prefix frontend ci
```

Entwicklungsserver (Browser-UI) oder Desktop-App starten:

```bash
# Nur React-Oberfläche (Vite)
npm run dev

# Vollständige Tauri-Desktop-App (Frontend + Rust-Backend)
npm run tauri -- dev
```

## 3. Pflichtprüfungen vor jedem Pull Request

Bitte stelle sicher, dass folgende Befehle lokal ohne Fehler durchlaufen:

```bash
# 1. TypeScript-Typprüfung
npm run lint

# 2. Frontend-Unit-Tests (Vitest)
npm test

# 3. Rust-Unit-Tests (src-tauri)
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib

# 4. Produktions-Build des Frontends
npm run build
```

Optional für E2E-Tests mit Playwright:

```bash
npm run test:e2e
```

> **Test-Regel bei Fehlern:** Schreibe bei einem Bug nach Möglichkeit zuerst einen minimalen Test, der den Fehler reproduziert, behebe ihn dann und behalte den Test dauerhaft in der Suite. Details zu Clean-Code-Namen siehe [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md).

## 4. Richtlinien für Pull Requests

- **Kleine, fokussierte Änderungen:** Bitte mische keine großen Refactorings mit neuen Funktionen.
- **Keine sensiblen Daten:** Committe niemals echte Kundendatenbanken, Passwörter, lokale `.env`-Dateien oder persönliche Dateipfade. Verwende für Tests ausschließlich synthetische Daten.
- **Datenintegrität hat Vorrang:** Änderungen an Import-Pfaden (Access, Excel, SQL), Projektspeicherung (`save_local_project`, `backups.rs`) oder Code-Generatoren müssen nachweisbare Tests enthalten.
- **i18n beachten:** Neue UI-Texte in `frontend/locales/` pflegen (mindestens `de` und `en`). Der Test `frontend/tests/i18nConsistency.test.ts` prüft statische `t(...)`-Schlüssel automatisch.

## 5. Fehlerberichte & Feature-Vorschläge

Bitte gib bei Fehlerberichten nach Möglichkeit an:
1. Betriebssystem & DB-Studio-Version
2. Gewählter Workflow / Generator (z. B. Access-Import, Python/FastAPI, Laravel 12, .NET 10)
3. Schritte zum Reproduzieren (mit anonymisierten/synthetischen Beispieldaten)
4. Erwartetes vs. tatsächliches Verhalten (inkl. Fehlermeldung oder Prüfbericht)

## 6. Lizenz

Mit dem Einreichen eines Pull Requests erklärst du dich einverstanden, dass dein Beitrag unter der **Apache License 2.0** ([LICENSE.txt](LICENSE.txt)) veröffentlicht wird. Siehe auch [NOTICE.txt](NOTICE.txt) und [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
