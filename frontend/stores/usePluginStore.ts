import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DbStudioPlugin,
  PluginEventHook,
  PluginRibbonButton,
} from '../types/plugins';

export const PLUGIN_CATALOG: Omit<DbStudioPlugin, 'installedAt'>[] = [
  {
    id: 'audit-trail-guard',
    name: 'Audit-Log & Änderungs-Wächter',
    version: '1.0.0',
    author: 'DB Studio Add-Ins',
    description:
      'Greift beim Speichern von Formulardatensätzen ein, protokolliert Änderungen und zeigt Status-Hinweise.',
    enabled: true,
    source: 'catalog',
    buttons: [
      {
        id: 'audit-summary-btn',
        label: 'Audit-Status',
        icon: 'ShieldCheck',
        targetTab: 'plugins',
        groupName: 'Audit & Schutz',
        order: 10,
        size: 'large',
        actionType: 'script',
        actionPayload: `const tables = ctx.project.tables || [];
const totalRows = tables.reduce((sum, t) => sum + (t.rows?.length || 0), 0);
ctx.showMessage(
  'Audit-Status',
  \`Projekt "\${ctx.project.projectName || 'Unbenannt'}" überwacht \${tables.length} Tabellen mit insgesamt \${totalRows} Datensätzen.\`,
  'info'
);`,
        tooltip: 'Zeigt eine Übersicht der überwachten Tabellen und Datensätze',
      },
    ],
    hooks: [
      {
        id: 'audit-before-save',
        event: 'FORM_BEFORE_SAVE',
        enabled: true,
        description: 'Prüft und protokolliert Datensätze vor dem Speichern',
        script: `console.info('[Plugin:Audit] FORM_BEFORE_SAVE', ctx.payload);`,
      },
      {
        id: 'audit-after-save',
        event: 'FORM_AFTER_SAVE',
        enabled: true,
        description: 'Bestätigt erfolgreiche Formular-Speicherung per Toast',
        script: `ctx.toast('Audit-Log: Datensatzänderung wurde erfasst.', 'info');`,
      },
    ],
  },
  {
    id: 'schema-stats-inspector',
    name: 'Schema- & Datenbank-Inspektor',
    version: '1.1.0',
    author: 'DB Studio Add-Ins',
    description:
      'Analysiert Tabellen, Felder, Beziehungen, Abfragen und Berichte per Klick direkt aus dem Menüband.',
    enabled: true,
    source: 'catalog',
    buttons: [
      {
        id: 'schema-inspect-btn',
        label: 'Schema-Check',
        icon: 'Activity',
        targetTab: 'home',
        groupName: 'Add-In Analyse',
        order: 20,
        size: 'large',
        actionType: 'script',
        actionPayload: `const p = ctx.project;
const summary = [
  \`Tabellen: \${(p.tables || []).length}\`,
  \`Abfragen: \${(p.queries || []).length}\`,
  \`Formulare: \${(p.forms || []).length}\`,
  \`Berichte: \${(p.reports || []).length}\`,
  \`Beziehungen: \${(p.relationships || []).length}\`,
].join(' | ');
ctx.showMessage('Schema- & Datenbank-Inspektor', summary, 'success');`,
        tooltip: 'Zeigt die aktuelle Objekt-Statistik des Projekts',
      },
    ],
    hooks: [],
  },
  {
    id: 'print-watermark-hook',
    name: 'Druck- & Berichts-Monitor',
    version: '1.0.0',
    author: 'DB Studio Add-Ins',
    description:
      'Reagiert auf PRINT_REPORT und FORM_PRINT Ereignisse und bietet einen Schnellzugriff im Add-Ins-Tab.',
    enabled: true,
    source: 'catalog',
    buttons: [
      {
        id: 'print-monitor-btn',
        label: 'Druck-Info',
        icon: 'Printer',
        targetTab: 'plugins',
        groupName: 'Druck & Berichte',
        order: 30,
        size: 'small',
        actionType: 'toast',
        actionPayload: 'Druck-Monitor ist aktiv und überwacht Berichts- & Formulardrucke.',
        tooltip: 'Status des Druck-Monitors anzeigen',
      },
    ],
    hooks: [
      {
        id: 'hook-print-report',
        event: 'PRINT_REPORT',
        enabled: true,
        description: 'Benachrichtigt beim Start eines Berichtsdrucks',
        script: `ctx.toast('Plugin Druck-Monitor: Bericht wird vorbereitet...', 'info');`,
      },
      {
        id: 'hook-print-form',
        event: 'FORM_PRINT',
        enabled: true,
        description: 'Benachrichtigt beim Start eines Formulardrucks',
        script: `ctx.toast('Plugin Druck-Monitor: Formular-Ausdruck gestartet.', 'info');`,
      },
    ],
  },
];

interface PluginStoreState {
  plugins: DbStudioPlugin[];
  installPlugin: (plugin: Omit<DbStudioPlugin, 'installedAt'> & { installedAt?: string }) => void;
  uninstallPlugin: (pluginId: string) => void;
  togglePlugin: (pluginId: string) => void;
  updatePluginMeta: (
    pluginId: string,
    patch: Partial<
      Pick<
        DbStudioPlugin,
        'name' | 'version' | 'author' | 'description' | 'enabled' | 'permissions' | 'signature'
      >
    >
  ) => void;
  addButtonToPlugin: (pluginId: string, button: PluginRibbonButton) => void;
  updateButtonInPlugin: (
    pluginId: string,
    buttonId: string,
    patch: Partial<PluginRibbonButton>
  ) => void;
  removeButtonFromPlugin: (pluginId: string, buttonId: string) => void;
  addHookToPlugin: (pluginId: string, hook: PluginEventHook) => void;
  updateHookInPlugin: (
    pluginId: string,
    hookId: string,
    patch: Partial<PluginEventHook>
  ) => void;
  removeHookFromPlugin: (pluginId: string, hookId: string) => void;
}

export const usePluginStore = create<PluginStoreState>()(
  persist(
    (set) => ({
      plugins: [],

      installPlugin: (plugin) =>
        set((state) => {
          const entry: DbStudioPlugin = {
            ...plugin,
            installedAt: plugin.installedAt || new Date().toISOString(),
            buttons: Array.isArray(plugin.buttons) ? plugin.buttons : [],
            hooks: Array.isArray(plugin.hooks) ? plugin.hooks : [],
          };
          const exists = state.plugins.some((p) => p.id === entry.id);
          return {
            plugins: exists
              ? state.plugins.map((p) => (p.id === entry.id ? entry : p))
              : [...state.plugins, entry],
          };
        }),

      uninstallPlugin: (pluginId) =>
        set((state) => ({
          plugins: state.plugins.filter((p) => p.id !== pluginId),
        })),

      togglePlugin: (pluginId) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId ? { ...p, enabled: !p.enabled } : p
          ),
        })),

      updatePluginMeta: (pluginId, patch) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId ? { ...p, ...patch } : p
          ),
        })),

      addButtonToPlugin: (pluginId, button) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId ? { ...p, buttons: [...p.buttons, button] } : p
          ),
        })),

      updateButtonInPlugin: (pluginId, buttonId, patch) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId
              ? {
                  ...p,
                  buttons: p.buttons.map((b) =>
                    b.id === buttonId ? { ...b, ...patch } : b
                  ),
                }
              : p
          ),
        })),

      removeButtonFromPlugin: (pluginId, buttonId) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId
              ? { ...p, buttons: p.buttons.filter((b) => b.id !== buttonId) }
              : p
          ),
        })),

      addHookToPlugin: (pluginId, hook) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId ? { ...p, hooks: [...p.hooks, hook] } : p
          ),
        })),

      updateHookInPlugin: (pluginId, hookId, patch) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId
              ? {
                  ...p,
                  hooks: p.hooks.map((h) =>
                    h.id === hookId ? { ...h, ...patch } : h
                  ),
                }
              : p
          ),
        })),

      removeHookFromPlugin: (pluginId, hookId) =>
        set((state) => ({
          plugins: state.plugins.map((p) =>
            p.id === pluginId
              ? { ...p, hooks: p.hooks.filter((h) => h.id !== hookId) }
              : p
          ),
        })),
    }),
    {
      name: 'db-studio-plugins',
    }
  )
);
