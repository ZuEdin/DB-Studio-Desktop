import { eventBus } from './eventBus';
import { usePluginStore } from '../stores/usePluginStore';
import { useProjectStore } from '../stores/useProjectStore';
import { useUIStore } from '../stores/useUIStore';
import { DbStudioPlugin, PluginRibbonButton } from '../types/plugins';
import { ViewType } from '../types/index';

let activeUnsubscribers: Array<() => void> = [];
let runtimeInitialized = false;

function buildPluginContext(eventName?: string, payload?: unknown) {
  const project = useProjectStore.getState();
  const ui = useUIStore.getState();

  return {
    project,
    ui,
    event: eventName,
    payload,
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
      const target = typeof view === 'string' ? ({ type: view } as ViewType) : view;
      useUIStore.getState().setCurrentView(target);
    },
  };
}

export function executePluginScript(
  script: string,
  pluginName: string,
  eventName?: string,
  payload?: unknown
): void {
  if (!script || !script.trim()) return;
  try {
    const ctx = buildPluginContext(eventName, payload);
    const fn = new Function('ctx', script);
    fn(ctx);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Plugin:${pluginName}] Script error:`, err);
    useUIStore
      .getState()
      .addToast(`Plugin „${pluginName}“ Fehler: ${message}`, 'error');
  }
}

export function executePluginButton(
  plugin: DbStudioPlugin,
  button: PluginRibbonButton
): void {
  const ui = useUIStore.getState();
  switch (button.actionType) {
    case 'toast': {
      ui.addToast(button.actionPayload || `${plugin.name}: ${button.label}`, 'info');
      break;
    }
    case 'open_url': {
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
    case 'script':
    default: {
      executePluginScript(button.actionPayload, plugin.name, 'RIBBON_CLICK', {
        pluginId: plugin.id,
        buttonId: button.id,
      });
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
      const unsub = eventBus.subscribe(hook.event, (payload) => {
        executePluginScript(hook.script, plugin.name, hook.event, payload);
      });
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
  const unsubStore = usePluginStore.subscribe(() => {
    syncPluginHooks();
  });
  return () => {
    unsubStore();
    activeUnsubscribers.forEach((u) => u());
    activeUnsubscribers = [];
    runtimeInitialized = false;
  };
}
