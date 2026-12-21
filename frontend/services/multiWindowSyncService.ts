import { emit, listen } from '@tauri-apps/api/event';
import { invokeIpc, isTauriRuntime } from './tauriIpc';
import { useProjectStore } from '../stores/useProjectStore';
import { useUIStore } from '../stores/useUIStore';
import { Project, ViewType } from '../types/index';

export const DETACHABLE_VIEW_TYPES = new Set<ViewType['type']>([
  'report_designer',
  'report_view',
  'form_designer',
  'form_view',
  'query_designer',
  'query_results',
  'table_create',
  'table_edit',
  'table_data',
  'relationships',
  // Mittlere Priorität
  'page_designer',
  'page_view',
  'workflow_designer',
  'logic_designer',
  'live_sync',
  'chart_view',
  // Niedrige Priorität
  'backend_generator',
  'dbstudio_backend',
  'api_routing_designer',
  'version_control',
  'audit_trail',
  'tickets_board',
]);

export function isDetachableView(view: ViewType | null | undefined): boolean {
  if (!view) return false;
  return DETACHABLE_VIEW_TYPES.has(view.type);
}

const CHANNEL_NAME = 'db_studio_pro_project_sync';
const TAURI_SYNC_EVENT = 'db_studio_project_data_sync';
const BOOTSTRAP_PREFIX = 'db_studio_detached_bootstrap_';
const WINDOW_INSTANCE_ID =
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `win_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

interface SyncPayload {
  senderId: string;
  projectId: string;
  projectName: string;
  timestamp: number;
  data: {
    tables: Project['data']['tables'];
    queries: Project['data']['queries'];
    reports: Project['data']['reports'];
    forms: Project['data']['forms'];
    charts: Project['data']['charts'];
    workflows: Project['data']['workflows'];
    pages: Project['data']['pages'];
    relationships: Project['data']['relationships'];
    layout: Project['data']['layout'];
    backendConfig: Project['data']['backendConfig'];
  };
}

export interface DetachedBootstrap {
  project: Project;
  view: ViewType;
  activeObject?: any;
  modalType?: 'access_mdb_import' | 'schema_diff';
  title: string;
  createdAt: number;
}

function buildCurrentProjectSnapshot(): Project {
  const s = useProjectStore.getState();
  return {
    id: s.projectId || 'temp_project',
    name: s.projectName || 'DB Studio Projekt',
    lastModified: Date.now(),
    data: {
      tables: s.tables,
      tableGroups: (s as any).tableGroups || [],
      queries: s.queries,
      reports: s.reports,
      forms: s.forms,
      charts: s.charts,
      workflows: s.workflows,
      pages: s.pages,
      relationships: s.relationships,
      layout: s.layout,
      backendConfig: s.backendConfig,
    },
  };
}

function buildWindowLabel(view: ViewType): string {
  const v = view as any;
  const targetId =
    v.reportId || v.formId || v.queryId || v.tableId || v.pageId || v.chartId || v.workflowId || 'main';
  return `detached_${view.type}_${String(targetId).slice(0, 24)}`;
}

export async function openViewInDetachedWindow(view: ViewType, title: string): Promise<void> {
  if (!isDetachableView(view)) return;

  const token = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let currentActiveObject = useUIStore.getState().activeObject;
  if (!currentActiveObject && view.type === 'table_create') {
    currentActiveObject = {
      id: 'new_table_' + Date.now(),
      name: 'NeueTabelle',
      fields: [
        {
          id: crypto.randomUUID(),
          name: 'Id',
          type: 'INTEGER',
          isPrimaryKey: true,
          isAutoIncrement: true,
        },
      ],
      data: [],
    };
  } else if (!currentActiveObject && view.type === 'query_designer' && !(view as any).queryId) {
    currentActiveObject = {
      id: 'new_query_' + Date.now(),
      type: 'SELECT',
      name: 'NeueAbfrage',
      nodes: [],
      columns: [],
    };
  }

  const bootstrap: DetachedBootstrap = {
    project: buildCurrentProjectSnapshot(),
    view,
    activeObject: currentActiveObject || undefined,
    title,
    createdAt: Date.now(),
  };

  const jsonStr = JSON.stringify(bootstrap);
  try {
    localStorage.setItem(`${BOOTSTRAP_PREFIX}${token}`, jsonStr);
  } catch (err) {
    console.warn('Bootstrap-Snapshot konnte nicht in localStorage gespeichert werden:', err);
  }

  const urlHash = `#/detached?token=${encodeURIComponent(token)}`;
  const windowLabel = buildWindowLabel(view);
  const fullTitle = `${title} — ${bootstrap.project.name} (DB Studio Pro)`;

  if (isTauriRuntime()) {
    await invokeIpc<void>('open_detached_window', {
      windowLabel,
      title: fullTitle,
      urlHash,
      bootstrapToken: token,
      bootstrapJson: jsonStr,
    });
  } else {
    const base = window.location.href.split('#')[0];
    window.open(`${base}${urlHash}`, windowLabel, 'width=1240,height=820');
  }
}

export async function openModalInDetachedWindow(
  modalType: 'access_mdb_import' | 'schema_diff',
  title: string
): Promise<void> {
  const token = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const bootstrap: DetachedBootstrap = {
    project: buildCurrentProjectSnapshot(),
    view: { type: 'welcome' },
    modalType,
    title,
    createdAt: Date.now(),
  };

  const jsonStr = JSON.stringify(bootstrap);
  try {
    localStorage.setItem(`${BOOTSTRAP_PREFIX}${token}`, jsonStr);
  } catch (err) {
    console.warn('Bootstrap-Snapshot konnte nicht in localStorage gespeichert werden:', err);
  }

  const urlHash = `#/detached?token=${encodeURIComponent(token)}`;
  const windowLabel = `detached_modal_${modalType}`;
  const fullTitle = `${title} — ${bootstrap.project.name} (DB Studio Pro)`;

  if (isTauriRuntime()) {
    await invokeIpc<void>('open_detached_window', {
      windowLabel,
      title: fullTitle,
      urlHash,
      bootstrapToken: token,
      bootstrapJson: jsonStr,
    });
  } else {
    const base = window.location.href.split('#')[0];
    window.open(`${base}${urlHash}`, windowLabel, 'width=1240,height=820');
  }
}

export async function loadDetachedBootstrapAsync(token: string | null): Promise<DetachedBootstrap | null> {
  if (!token) return null;
  if (isTauriRuntime()) {
    try {
      const rawRust = await invokeIpc<string | null>('get_detached_bootstrap', { token });
      if (rawRust) {
        return JSON.parse(rawRust) as DetachedBootstrap;
      }
    } catch {
      // Fallback to localStorage
    }
  }
  return readDetachedBootstrap(token);
}

export function readDetachedBootstrap(token: string | null): DetachedBootstrap | null {
  if (!token) return null;
  try {
    const raw = localStorage.getItem(`${BOOTSTRAP_PREFIX}${token}`);
    if (!raw) return null;
    return JSON.parse(raw) as DetachedBootstrap;
  } catch {
    return null;
  }
}

let isSyncInitialized = false;
let suppressBroadcast = false;

export function initProjectMultiWindowSync(): () => void {
  if (isSyncInitialized) return () => {};
  isSyncInitialized = true;

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CHANNEL_NAME);
    }
  } catch {
    bc = null;
  }

  const applyRemotePayload = (payload: SyncPayload | null | undefined) => {
    if (!payload || payload.senderId === WINDOW_INSTANCE_ID) return;
    const current = useProjectStore.getState();
    if (current.projectId && payload.projectId && current.projectId !== payload.projectId) {
      return;
    }

    suppressBroadcast = true;
    try {
      useProjectStore.setState({
        projectName: payload.projectName || current.projectName,
        tables: payload.data.tables ?? current.tables,
        queries: payload.data.queries ?? current.queries,
        reports: payload.data.reports ?? current.reports,
        forms: payload.data.forms ?? current.forms,
        charts: payload.data.charts ?? current.charts,
        workflows: payload.data.workflows ?? current.workflows,
        pages: payload.data.pages ?? current.pages,
        relationships: payload.data.relationships ?? current.relationships,
        layout: payload.data.layout ?? current.layout,
        backendConfig: payload.data.backendConfig ?? current.backendConfig,
      });
    } finally {
      setTimeout(() => {
        suppressBroadcast = false;
      }, 60);
    }
  };

  if (bc) {
    bc.onmessage = (ev) => applyRemotePayload(ev.data as SyncPayload);
  }

  let unlistenTauri: (() => void) | null = null;
  if (isTauriRuntime()) {
    listen<SyncPayload>(TAURI_SYNC_EVENT, (ev) => {
      applyRemotePayload(ev.payload);
    })
      .then((fn) => {
        unlistenTauri = fn;
      })
      .catch(() => {});
  }

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSerialized = '';

  const unsubStore = useProjectStore.subscribe((state) => {
    if (suppressBroadcast || !state.projectId) return;

    const data = {
      tables: state.tables,
      queries: state.queries,
      reports: state.reports,
      forms: state.forms,
      charts: state.charts,
      workflows: state.workflows,
      pages: state.pages,
      relationships: state.relationships,
      layout: state.layout,
      backendConfig: state.backendConfig,
    };

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        const snapshotStr = JSON.stringify({ projectName: state.projectName, data });
        if (snapshotStr === lastSerialized) return;
        lastSerialized = snapshotStr;

        const payload: SyncPayload = {
          senderId: WINDOW_INSTANCE_ID,
          projectId: state.projectId!,
          projectName: state.projectName,
          timestamp: Date.now(),
          data,
        };

        if (bc) {
          bc.postMessage(payload);
        }
        if (isTauriRuntime()) {
          emit(TAURI_SYNC_EVENT, payload).catch(() => {});
        }
      } catch {
        // Ignore serialization errors
      }
    }, 120);
  });

  return () => {
    isSyncInitialized = false;
    if (debounceTimer) clearTimeout(debounceTimer);
    unsubStore();
    if (bc) bc.close();
    if (unlistenTauri) unlistenTauri();
  };
}
