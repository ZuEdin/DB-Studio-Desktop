
import { Project } from '../types/index';
import { getApiUrl, useConfigStore } from '../stores/useConfigStore';
import { invokeIpc, isTauriRuntime } from './tauriIpc';
import { removeBackupsForProject } from '../features/queries/utils/tableBackups';

const DB_NAME = 'DBStudioProDB';
const STORE_METADATA = 'projects_meta';
const STORE_PAYLOAD = 'projects_data';
const STORE_LEGACY = 'projects';
const DB_VERSION = 3;

// Tracks the last persisted lastModified timestamp per project ID for optimistic locking (T22).
const knownProjectLastModified = new Map<string, number>();

export const rememberProjectVersion = (projectId: string, lastModified?: number) => {
  if (projectId && typeof lastModified === 'number' && Number.isFinite(lastModified)) {
    knownProjectLastModified.set(projectId, lastModified);
  }
};

export const resetKnownProjectVersion = (projectId?: string) => {
  if (projectId) knownProjectLastModified.delete(projectId);
  else knownProjectLastModified.clear();
};

// Helper to get remote URL (routed to server.ts /api/*)
const getRemoteUrl = (path: string) => {
    const normalized = path.startsWith('/api') ? path : `/api${path.startsWith('/') ? path : `/${path}`}`;
    return getApiUrl(normalized);
};

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      reject('IndexedDB error: ' + (event.target as any).error);
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onupgradeneeded = async (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = (event.target as IDBOpenDBRequest).transaction!;

      // 1. Create new stores if they don't exist
      if (!db.objectStoreNames.contains(STORE_METADATA)) {
        db.createObjectStore(STORE_METADATA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PAYLOAD)) {
        db.createObjectStore(STORE_PAYLOAD, { keyPath: 'projectId' });
      }

      // 2. Migration Logic
      if (db.objectStoreNames.contains(STORE_LEGACY)) {
        const legacyStore = transaction.objectStore(STORE_LEGACY);
        const metaStore = transaction.objectStore(STORE_METADATA);
        const dataStore = transaction.objectStore(STORE_PAYLOAD);

        const getAllReq = legacyStore.getAll();
        getAllReq.onsuccess = () => {
            const oldProjects = getAllReq.result as Project[];
            for (const p of oldProjects) {
                // Save meta
                metaStore.put({
                    id: p.id,
                    name: p.name,
                    lastModified: p.lastModified,
                    dbType: p.data?.backendConfig?.dbType,
                    language: p.data?.backendConfig?.language
                });
                // Save data
                dataStore.put({
                    projectId: p.id,
                    data: p.data
                });
            }
            // Optional: delete legacy store after migration
            // db.deleteObjectStore(STORE_LEGACY); 
        };
      }
    };
  });
};

export const saveProjectToStorage = async (project: Project): Promise<void> => {
  if (project.isMetadataOnly || !Array.isArray(project.data?.tables)) {
    throw new Error('Unvollständige Projektdaten. Speichern abgebrochen.');
  }
  const { storage } = useConfigStore.getState().config;
  
  if (storage === 'server') {
    const response = await fetch(getRemoteUrl('/projects'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project)
    });
    if (!response.ok) throw new Error(`Server konnte Projekt nicht speichern (HTTP ${response.status})`);
    return;
  }

  if (isTauriRuntime()) {
    const expected = knownProjectLastModified.get(project.id);
    const payload = expected !== undefined
      ? { ...project, _expectedLastModified: expected }
      : project;
    await invokeIpc<void>('save_local_project', { project: payload });
    if (typeof project.lastModified === 'number') {
      knownProjectLastModified.set(project.id, project.lastModified);
    }
    return;
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_METADATA, STORE_PAYLOAD], 'readwrite');
    const metaStore = transaction.objectStore(STORE_METADATA);
    const dataStore = transaction.objectStore(STORE_PAYLOAD);
    
    // Save metadata with preview info
    const metadata = {
        id: project.id,
        name: project.name,
        lastModified: project.lastModified,
        isCloud: project.isCloud,
        owner: project.owner,
        dbType: project.data?.backendConfig?.dbType,
        language: project.data?.backendConfig?.language
    };
    metaStore.put(metadata);

    // Save payload separately
    const payload = {
        projectId: project.id,
        data: project.data
    };
    dataStore.put(payload);

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as any).error);
  });
};

export const getAllProjects = async (): Promise<Project[]> => {
  const { storage } = useConfigStore.getState().config;
  
  if (storage === 'server') {
     try {
       const response = await fetch(getRemoteUrl('/projects'));
       if (response.ok) return await response.json();
     } catch(e) {
       console.warn('Remote fetch failed', e);
     }
  }

  if (isTauriRuntime()) {
    return await invokeIpc<Project[]>('list_local_projects');
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_METADATA], 'readonly');
    const store = transaction.objectStore(STORE_METADATA);
    const request = store.getAll();

    request.onsuccess = () => {
        // Return meta-projects with enough info for the list view
        const metaList = request.result.map((m: any) => ({
            id: m.id,
            name: m.name,
            lastModified: m.lastModified,
            isCloud: m.isCloud,
            owner: m.owner,
            isMetadataOnly: true,
            data: {
                backendConfig: {
                    dbType: m.dbType,
                    language: m.language
                }
            } as any
        }));
        metaList.sort((a, b) => b.lastModified - a.lastModified);
        resolve(metaList);
    };
    request.onerror = (e) => reject((e.target as any).error);
  });
};

export async function requireFullProject(id: string): Promise<Project> {
  const project = await getProjectById(id);
  if (!project || project.id !== id || project.isMetadataOnly || !Array.isArray(project.data?.tables)) {
    throw new Error('Projekt fehlt oder ist unvollständig.');
  }
  return project;
}

export const getProjectById = async (id: string): Promise<Project | undefined> => {
  const { storage } = useConfigStore.getState().config;
  
  if (storage === 'server') {
     try {
       const response = await fetch(getRemoteUrl(`/projects/${id}`));
       if (response.ok) return await response.json();
     } catch(e) {
       console.warn('Remote fetch failed', e);
     }
  }

  if (isTauriRuntime()) {
    const project = await invokeIpc<Project | null>('get_local_project', { id });
    if (project && typeof project.lastModified === 'number') {
      knownProjectLastModified.set(project.id, project.lastModified);
    }
    return project ?? undefined;
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_METADATA, STORE_PAYLOAD], 'readonly');
    const metaStore = transaction.objectStore(STORE_METADATA);
    const dataStore = transaction.objectStore(STORE_PAYLOAD);
    
    const metaReq = metaStore.get(id);
    const dataReq = dataStore.get(id);

    transaction.oncomplete = () => {
        if (!metaReq.result) {
            resolve(undefined);
            return;
        }
        const project: Project = {
            id: metaReq.result.id,
            name: metaReq.result.name,
            lastModified: metaReq.result.lastModified,
            isCloud: metaReq.result.isCloud,
            owner: metaReq.result.owner,
            data: dataReq.result?.data || {}
        };
        resolve(project);
    };
    transaction.onerror = (e) => reject((e.target as any).error);
  });
};

export const updateProjectScope = async (id: string, isCloud: boolean): Promise<void> => {
  if (isTauriRuntime()) {
    await invokeIpc<void>('update_local_project_scope', { id, isCloud });
    return;
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_METADATA, STORE_PAYLOAD], 'readwrite');
    const metaStore = transaction.objectStore(STORE_METADATA);
    const getReq = metaStore.get(id);

    getReq.onsuccess = () => {
      if (getReq.result) {
        const updatedMeta = { ...getReq.result, isCloud, lastModified: Date.now() };
        metaStore.put(updatedMeta);
      }
    };

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as any).error);
  });
};

export const deleteProjectFromStorage = async (id: string): Promise<void> => {
  const { storage } = useConfigStore.getState().config;
  
  if (storage === 'server') {
     try {
       const res = await fetch(getRemoteUrl(`/projects/${id}`), { method: 'DELETE' });
       if (!res.ok) {
         console.warn(`Remote server delete failed with status ${res.status}`);
       }
     } catch(e) {
       console.warn('Remote server delete failed', e);
     }
  }

  // Also try deleting via team projects API in case it is a team cloud project
  try {
     await (window as any).cloudService?.deleteProject(id);
  } catch (e) {
     console.warn('Cloud team delete failed', e);
  }

  // Best-effort cleanup of local Make-Table IndexedDB backups belonging to this project
  try {
    await removeBackupsForProject(id);
  } catch (e) {
    console.warn('Make-Table backup cleanup failed', e);
  }

  if (isTauriRuntime()) {
    await invokeIpc<void>('delete_local_project', { id });
    return;
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_METADATA, STORE_PAYLOAD], 'readwrite');
    transaction.objectStore(STORE_METADATA).delete(id);
    transaction.objectStore(STORE_PAYLOAD).delete(id);

    transaction.oncomplete = () => resolve();
    transaction.onerror = (e) => reject((e.target as any).error);
  });
};
