# DB Studio Pro – Entwicklungs-TODO

> **Status:** Alle bisherigen Aufgaben (Module 1–10, Mehrsprachigkeit, Multi-Window, Add-In/Plugin-System, Rust-Performance-Engines, Access-Formular-HTML-Übernahme, LAN HTTP/HTTPS & Unit-Tests) wurden vollständig umgesetzt und bereinigt.

---

## 📋 Offene Aufgaben

### 🚀 Lokaler Runner & Shared Runtimes (`src-tauri/src/runtimes/`)
- [x] **PHP-, Laravel- & Python-Starter im `process_launcher.rs` ergänzen:** Lokales Starten für PHP (`php -S 127.0.0.1:<port>` bei `index.php`/`public/index.php`), Laravel (`php artisan serve` + optional `composer install`/`.env`) und Python (`uvicorn`/`python` + `.venv`-Prüfung) implementieren.
- [x] **`vue-vite`-Pool in `Shared_Runtimes` (`stacks.rs` & `deployer/fs_helpers.rs`):** Eigenen zentralen Pool für Vue 3 (`vue`, `vue-router`, `pinia`, `lucide-vue-next`, `@vitejs/plugin-vue`, `vue-tsc`, `vite`, `tailwindcss`) anlegen und bei Vue-Projekten statt `react-vite` verknüpfen.
- [x] **Dynamisches Nachinstallieren von Extra-Paketen (`deployer/fs_helpers.rs`):** Wenn eine Projekt-`package.json` benutzerdefinierte oder zusätzliche Pakete (`customNpmPackages`) enthält, die noch nicht im `Shared_Runtimes`-Pool liegen, diese gezielt per `npm install --no-save` im Pool nachinstallieren statt nur die statische `stack_package_json` auszuführen.
- [x] **Automatische Port-Freigabe vor Neustart (`deployer/process_launcher.rs`):** Vor dem Starten von Backend/Frontend prüfen, ob der Zielport noch durch einen alten Runner-Prozess blockiert ist (`EADDRINUSE` vermeiden).
- [x] **Backstage `build_local_tauri_app` (`packaging.rs`):** Automatisch `Backend\*\src-tauri` erkennen und `npm run tauri:build` (inkl. `copy-dist.js`) unterstützen, damit auch der Root-Exportordner direkt gebaut werden kann.

### 🎨 Generierte Frontends & Tauri-Parität (`frontend/utils/generators/`)
- [x] **Angular- & Vue-Parität für Tauri-Offline-Modus & Exports:**
  - `save_export_file`-Anbindung (XLSX/PDF direkt in `Downloads` statt blockiertem WebView2-Blob-Download) auch in den Angular- und Vue-Generatoren ergänzen.
  - `execute_local_query` (Tauri SQLite) und IndexedDB-Offline-Fallback für Abfragen auch in `vueGenerator.ts` (und `angular/services.ts`) ergänzen.

---

## 🗓️ Nächste Woche – Mehrsprachigkeit & i18n-Konsistenz (DE / EN / ...)

> **Hintergrund:** Bei umgestellter App-Sprache (z. B. Englisch) erscheinen noch einzelne fest einprogrammierte deutsche Texte in Ribbons, Vorlagen und Untermenüs.

- [ ] **Create → Table → „Vorlagen“ (`CreateTab.tsx` / `tableTemplateService.ts` / `IndustryTemplatesModal.tsx`):**
  - Alle Tabellen-Vorlagen und deren Kategorien/Beschreibungen über `i18next` (`t(...)`) mehrsprachig machen (aktuell sind alle Vorlagen auf Deutsch hinterlegt).
- [ ] **DACH Vorlagen Hub (`DachTemplateHubModal.tsx` & `Ribbon`):**
  - Titel, Kategorien, Beschreibungen und Template-Karten im DACH Vorlagen Hub an die gewählte App-Sprache anpassen (`t(...)`-Keys in `frontend/locales/` ergänzen).
- [ ] **External Data (`ExternalDataTab.tsx`):**
  - Gruppenbezeichnungen und Buttons überprüfen und über `t(...)` lokalisieren:
    - *Baustelle Offline-Sync*
    - *Baubranche & Schnittstellen* (`GAEB / DATANORM / ZUGFeRD`)
    - *Multi-DB Sync & Replikation*
    - *Lokaler Import & Export* / *Cloud & APIs* / *No-Code & Webhooks* / *Speichern & Sichern*
- [ ] **Deploy & Generator → „Run Locally“ (`CloudBridgeGroups.tsx` / `EcosystemRibbonGroups.tsx` / `CoreOpsGroups.tsx`):**
  - Alle Untermenüs (`RibbonDropdownButton`-Items: Titel, Beschreibungen, Badges & `menuHeader`) von festem Deutsch auf `t(...)`-Übersetzungen umstellen, damit bei *Run Locally* / *Bereitstellung* auch die Submenüs zur gewählten Sprache passen.
