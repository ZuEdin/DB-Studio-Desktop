# Plugin-Schnittstelle & Entwickler-Beispiele (Plugin API)

Stand: DB Studio Pro 2.5.0 · Quellen: `frontend/types/plugins.ts`, `frontend/services/pluginRuntimeService.ts`, `src-tauri/src/plugins.rs`

DB Studio Pro unterstützt lokale Erweiterungen im Format **`.dbplugin.json`**. Plugins können eigene Ribbon-Buttons, Event-Hooks und dedizierte Berechtigungen deklarieren und optional per **Ed25519** kryptografisch signiert werden.

---

## 1. Speicherort & Lebenszyklus

- **Desktop-App (Tauri):** Installierte Plugins werden atomar im AppData-Unterordner `plugins/` als `<safe-id>.dbplugin.json` gespeichert (`list_installed_plugins`, `save_installed_plugin`, `delete_installed_plugin`, `get_plugins_dir` in `src-tauri/src/plugins.rs`).
- **Sicherheit:** Plugin-IDs werden über `sanitize_plugin_id` gegen Path-Traversal (`../`) abgesichert (`plugins::tests::sanitize_plugin_id_removes_traversal`).

---

## 2. Manifest-Format (`DbStudioPlugin`)

```json
{
  "id": "acme-hello-audit",
  "name": "Hello Audit Helper",
  "version": "1.0.0",
  "author": "Community Example",
  "description": "Zeigt beim Speichern eines Formulars eine Hinweis-Meldung und fügt einen Ribbon-Button hinzu.",
  "enabled": true,
  "installedAt": "2026-12-27T12:00:00.000Z",
  "source": "file",
  "permissions": {
    "allowProjectRead": true,
    "allowProjectWrite": false,
    "allowUiNavigation": true,
    "allowNetwork": false,
    "allowCliExecution": false
  },
  "buttons": [
    {
      "id": "btn-audit-summary",
      "label": "Audit-Info",
      "icon": "ShieldCheck",
      "targetTab": "plugins",
      "groupName": "Audit",
      "order": 1,
      "size": "large",
      "actionType": "toast",
      "actionPayload": "Audit-Plugin ist aktiv.",
      "tooltip": "Zeigt den aktuellen Plugin-Status an"
    }
  ],
  "hooks": [
    {
      "id": "hook-after-save",
      "event": "FORM_AFTER_SAVE",
      "enabled": true,
      "description": "Protokolliert Formularspeicherungen im UI-Toast",
      "script": "ctx.toast('Datensatz gespeichert (' + (ctx.payload?.tableName || 'Tabelle') + ')', 'info');"
    }
  ]
}
```

Eine fertige, direkt ladbare Beispieldatei liegt unter [docs/examples/hello-audit.dbplugin.json](examples/hello-audit.dbplugin.json).

---

## 3. Verfügbare Erweiterungspunkte

### A) Berechtigungen (`PluginPermissions`)
Standardwerte (`DEFAULT_PLUGIN_PERMISSIONS` in `pluginRuntimeService.ts`):

| Flag | Standard | Bedeutung |
| --- | :---: | --- |
| `allowProjectRead` | `true` | Lesezugriff auf aktuelles Projektschema / Tabellen |
| `allowProjectWrite` | `false` | Schreibende Änderungen am Projekt |
| `allowUiNavigation` | `true` | Öffnen von Views / Tabs |
| `allowNetwork` | `false` | Netzwerkzugriffe aus Plugin-Aktionen |
| `allowCliExecution` | `false` | Ausführen lokaler CLI-Befehle (erzeugt Sicherheitswarnung bei Verifikation) |

### B) Ribbon-Buttons (`PluginRibbonButton`)
- **`targetTab`:** `'plugins' | 'home' | 'create' | 'external' | 'pages' | 'projekte' | 'security' | 'deploy' | 'table_design' | 'query_design' | 'form_design' | 'report_design' | 'workflow_design' | 'er_diagram' | 'page_design'`
- **`actionType`:** `'script' | 'toast' | 'open_url' | 'open_view' | 'open_plugin_view'`
- **`size`:** `'large' | 'small'`

### C) Event-Hooks (`PluginEventHook`)
Unterstützte Ereignisse (`PluginEventType`):
- `FORM_BEFORE_SAVE`
- `FORM_AFTER_SAVE`
- `FORM_FIELD_CHANGE`
- `PRINT_REPORT`
- `FORM_PRINT`

---

## 4. Manifest-Verifikation & Ed25519-Signatur

In der Desktop-App prüft der Tauri-Command `verify_plugin_manifest(plugin)` (`src-tauri/src/plugins.rs`):
- **SHA-256 & FNV1a-128 Digest** über die kanonische Manifest-Struktur.
- **Optionale Ed25519-Signatur** im Feld `signature` (geprüft über `sign_and_verify_plugin_manifest_roundtrip`).
- **Sicherheitswarnungen** (z. B. wenn `allowCliExecution: true` angefordert wird oder die Signatur fehlt/nicht passt).

```ts
import { verifyPluginManifest } from '../services/pluginRuntimeService';

const check = await verifyPluginManifest(plugin);
if (!check.valid) {
  console.error(check.warnings);
}
```
