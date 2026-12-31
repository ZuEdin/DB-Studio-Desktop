import { eventBus } from './eventBus';
import { evaluateSafeScript } from '../utils/safeExpressionParser';
import { invokeIpc, isTauriRuntime } from './tauriIpc';
import { usePluginStore } from '../stores/usePluginStore';
import { useProjectStore } from '../stores/useProjectStore';
import { useUIStore } from '../stores/useUIStore';
import {
  DbStudioPlugin,
  PluginPermissions,
  PluginRibbonButton,
} from '../types/plugins';
import { ViewType } from '../types/index';

export const DEFAULT_PLUGIN_PERMISSIONS: PluginPermissions = {
  allowProjectRead: true,
  allowProjectWrite: false,
  allowUiNavigation: true,
  allowNetwork: false,
  allowCliExecution: false,
};

export interface PluginManifestVerification {
  valid: boolean;
  digest: string;
  sha256?: string;
  signatureMatch: boolean | null;
  ed25519Verified?: boolean | null;
  warnings: string[];
}

export function getEffectivePermissions(plugin?: DbStudioPlugin): PluginPermissions {
  return {
    ...DEFAULT_PLUGIN_PERMISSIONS,
    ...(plugin?.permissions || {}),
  };
}

export async function verifyPluginManifest(
  plugin: DbStudioPlugin
): Promise<PluginManifestVerification> {
  if (isTauriRuntime()) {
    return invokeIpc<PluginManifestVerification>('verify_plugin_manifest', {
      plugin,
    });
  }
  const warnings: string[] = [];
  if (!plugin.id || !plugin.name) {
    warnings.push('Plugin-Manifest enthält keine gültige ID oder keinen Namen.');
  }
  const perms = getEffectivePermissions(plugin);
  if (perms.allowCliExecution) {
    warnings.push('Dieses Plugin fordert CLI-/Prozess-Ausführung an.');
  }
  return {
    valid: Boolean(plugin.id && plugin.name),
    digest: `web:${plugin.id}:${plugin.version}`,
    sha256: `web:${plugin.id}:${plugin.version}`,
    signatureMatch: null,
    ed25519Verified: null,
    warnings,
  };
}

let activeUnsubscribers: Array<() => void> = [];
let runtimeInitialized = false;
let lastSyncedSnapshot = new Map<string, string>();

async function syncPluginsDiffToAppData(plugins: DbStudioPlugin[]): Promise<void> {
  if (!isTauriRuntime()) return;
  const nextMap = new Map<string, string>();
  for (const plugin of plugins) {
    const serialized = JSON.stringify(plugin);
    nextMap.set(plugin.id, serialized);
    if (lastSyncedSnapshot.get(plugin.id) !== serialized) {
      try {
        await invokeIpc<string>('save_installed_plugin', { plugin });
      } catch (err) {
        console.warn(`[PluginAppData] Konnte Plugin ${plugin.id} nicht speichern:`, err);
      }
    }
  }
  for (const oldId of lastSyncedSnapshot.keys()) {
    if (!nextMap.has(oldId)) {
      try {
        await invokeIpc<void>('delete_installed_plugin', { pluginId: oldId });
      } catch (err) {
        console.warn(`[PluginAppData] Konnte Plugin ${oldId} nicht löschen:`, err);
      }
    }
  }
  lastSyncedSnapshot = nextMap;
}

async function hydratePluginsFromAppData(): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const diskPlugins = await invokeIpc<DbStudioPlugin[]>('list_installed_plugins');
    const store = usePluginStore.getState();
    const storeById = new Map(store.plugins.map((p) => [p.id, p]));
    const diskIds = new Set<string>();

    if (Array.isArray(diskPlugins)) {
      for (const dp of diskPlugins) {
        if (!dp || !dp.id || !dp.name) continue;
        diskIds.add(dp.id);
        if (!storeById.has(dp.id)) {
          store.installPlugin(dp);
        }
      }
    }

    const currentPlugins = usePluginStore.getState().plugins;
    for (const p of currentPlugins) {
      lastSyncedSnapshot.set(p.id, JSON.stringify(p));
      if (!diskIds.has(p.id)) {
        await invokeIpc<string>('save_installed_plugin', { plugin: p });
      }
    }
  } catch (err) {
    console.warn('[PluginAppData] Laden aus %APPDATA% fehlgeschlagen:', err);
  }
}

function buildPluginContext(
  plugin: DbStudioPlugin | undefined,
  eventName?: string,
  payload?: unknown,
  onCancel?: (reason?: string) => void
) {
  const perms = getEffectivePermissions(plugin);
  const projectState = useProjectStore.getState();
  const uiState = useUIStore.getState();

  const guardedProject = perms.allowProjectRead
    ? perms.allowProjectWrite
      ? projectState
      : {
          projectId: projectState.projectId,
          projectName: projectState.projectName,
          tables: projectState.tables,
          queries: projectState.queries,
          forms: projectState.forms,
          reports: projectState.reports,
          relationships: projectState.relationships,
        }
    : {};

  return {
    project: guardedProject,
    ui: uiState,
    permissions: perms,
    event: eventName,
    payload,
    cancel: (reason?: string) => {
      onCancel?.(reason);
    },
    toast: (
      message: string,
      type: 'success' | 'error' | 'warning' | 'info' = 'info'
    ) => {
      useUIStore.getState().addToast(message, type);
    },
    showMessage: (
      title: string,
      message: string,
      type: 'info' | 'warning' | 'error' | 'success' = 'info'
    ) => {
      useUIStore.getState().showMessage(title, message, type);
    },
    openView: (view: ViewType | ViewType['type']) => {
      if (!perms.allowUiNavigation) {
        useUIStore
          .getState()
          .addToast('Plugin hat keine Berechtigung für UI-Navigation.', 'warning');
        return;
      }
      const target = typeof view === 'string' ? ({ type: view } as ViewType) : view;
      useUIStore.getState().setCurrentView(target);
    },
    openPluginView: (opts: { title?: string; html?: string; url?: string }) => {
      if (!perms.allowUiNavigation) {
        useUIStore
          .getState()
          .addToast('Plugin hat keine Berechtigung für UI-Navigation.', 'warning');
        return;
      }
      useUIStore.getState().setCurrentView({
        type: 'plugin_view',
        pluginId: plugin?.id || 'custom',
        title: opts.title || plugin?.name || 'Add-In Ansicht',
        html: opts.html,
        url: opts.url,
      });
    },
    runCli: async (command: string, args: string[] = []): Promise<string> => {
      if (!perms.allowCliExecution) {
        throw new Error("Berechtigung 'allowCliExecution' nicht erteilt.");
      }
      if (!isTauriRuntime() || !plugin) {
        throw new Error('CLI-Ausführung ist nur in der Desktop-App verfügbar.');
      }
      return invokeIpc<string>('execute_plugin_cli_command', {
        pluginId: plugin.id,
        command,
        args,
      });
    },
  };
}

export function executePluginScript(
  script: string,
  pluginName: string,
  eventName?: string,
  payload?: unknown,
  plugin?: DbStudioPlugin
): boolean {
  if (!script || !script.trim()) return true;
  let cancelRequested = false;
  let cancelReason: string | undefined;

  try {
    const ctx = buildPluginContext(plugin, eventName, payload, (reason) => {
      cancelRequested = true;
      cancelReason = reason;
    });
    const result = evaluateSafeScript(script, { ctx });

    if (result === false || cancelRequested) {
      if (payload && typeof payload === 'object') {
        (payload as Record<string, unknown>).cancel = true;
        if (cancelReason) {
          (payload as Record<string, unknown>).cancelReason = cancelReason;
        } else if (!(payload as Record<string, unknown>).cancelReason) {
          (payload as Record<string, unknown>).cancelReason = `Abgebrochen durch Plugin „${pluginName}“.`;
        }
      }
      useUIStore
        .getState()
        .addToast(
          cancelReason || `Aktion durch Plugin „${pluginName}“ abgebrochen.`,
          'warning'
        );
      return false;
    }
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Plugin:${pluginName}] Script error:`, err);
    useUIStore
      .getState()
      .addToast(`Plugin „${pluginName}“ Fehler: ${message}`, 'error');
    return true;
  }
}

export function executePluginButton(
  plugin: DbStudioPlugin,
  button: PluginRibbonButton
): void {
  const ui = useUIStore.getState();
  const perms = getEffectivePermissions(plugin);

  switch (button.actionType) {
    case 'toast': {
      ui.addToast(button.actionPayload || `${plugin.name}: ${button.label}`, 'info');
      break;
    }
    case 'open_url': {
      if (!perms.allowNetwork) {
        ui.addToast(
          `Plugin „${plugin.name}“: Netzwerk-/URL-Berechtigung nicht erteilt.`,
          'warning'
        );
        return;
      }
      const url = (button.actionPayload || '').trim();
      if (/^https?:\/\//i.test(url)) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        ui.addToast(
          `Plugin „${plugin.name}“: Ungültige URL (nur http/https erlaubt).`,
          'warning'
        );
      }
      break;
    }
    case 'open_view': {
      if (!perms.allowUiNavigation) {
        ui.addToast(
          `Plugin „${plugin.name}“: Berechtigung für UI-Navigation nicht erteilt.`,
          'warning'
        );
        return;
      }
      const raw = (button.actionPayload || '').trim();
      if (raw) {
        if (raw.startsWith('{')) {
          try {
            ui.setCurrentView(JSON.parse(raw) as ViewType);
            break;
          } catch {
            // fallback to view type string
          }
        }
        ui.setCurrentView({ type: raw } as ViewType);
      }
      break;
    }
    case 'open_plugin_view': {
      if (!perms.allowUiNavigation) {
        ui.addToast(
          `Plugin „${plugin.name}“: Berechtigung für UI-Navigation nicht erteilt.`,
          'warning'
        );
        return;
      }
      const raw = (button.actionPayload || '').trim();
      let title = button.label || plugin.name;
      let html: string | undefined;
      let url: string | undefined;
      if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as {
            title?: string;
            html?: string;
            url?: string;
          };
          title = parsed.title || title;
          html = parsed.html;
          url = parsed.url;
        } catch {
          html = raw;
        }
      } else if (/^https?:\/\//i.test(raw)) {
        url = raw;
      } else if (raw) {
        html = raw;
      }
      ui.setCurrentView({
        type: 'plugin_view',
        pluginId: plugin.id,
        title,
        html,
        url,
      });
      break;
    }
    case 'script':
    default: {
      executePluginScript(
        button.actionPayload,
        plugin.name,
        'RIBBON_CLICK',
        {
          pluginId: plugin.id,
          buttonId: button.id,
        },
        plugin
      );
      break;
    }
  }
}

export function syncPluginHooks(): void {
  activeUnsubscribers.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // ignore cleanup errors
    }
  });
  activeUnsubscribers = [];

  const { plugins } = usePluginStore.getState();
  for (const plugin of plugins) {
    if (!plugin.enabled) continue;
    for (const hook of plugin.hooks) {
      if (!hook.enabled || !hook.script.trim()) continue;
      const unsub = eventBus.subscribe(hook.event, (payload) =>
        executePluginScript(hook.script, plugin.name, hook.event, payload, plugin)
      );
      activeUnsubscribers.push(unsub);
    }
  }
}

export function initPluginRuntime(): () => void {
  syncPluginHooks();
  if (runtimeInitialized) {
    return () => {};
  }
  runtimeInitialized = true;
  void hydratePluginsFromAppData();
  const unsubStore = usePluginStore.subscribe((state) => {
    syncPluginHooks();
    void syncPluginsDiffToAppData(state.plugins);
  });
  return () => {
    unsubStore();
    activeUnsubscribers.forEach((u) => u());
    activeUnsubscribers = [];
    runtimeInitialized = false;
  };
}
