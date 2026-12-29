import type { Table } from '../../../types';

// Each operation uses its own transaction. A quota error must roll back pruning too.
export type BackupKey = [project: string, query: string, time: number, id: string, table: string, rows: number];
const storeName = 'targets';

export function formatTimestampSuffix(date: Date | number = new Date()): string {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function formatBackupLabel(tableName: string, timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyymmdd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const hhmmss = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  if (tableName.endsWith(`_${yyyymmdd}_${hhmmss}`)) return tableName;
  if (new RegExp(`_${yyyymmdd}_\\d{6}$`).test(tableName)) return `${tableName.slice(0, -6)}${hhmmss}`;
  if (tableName.endsWith(`_${yyyymmdd}`)) return `${tableName}_${hhmmss}`;
  return `${tableName}_${yyyymmdd}_${hhmmss}`;
}

async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('db-studio-make-table-backups', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      tx.onabort = () => reject(tx.error);
      const request = work(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
    });
  } finally {
    db.close();
  }
}

const range = (project: string, query: string) =>
  IDBKeyRange.bound([project, query, 0], [project, query, Number.MAX_SAFE_INTEGER]);

export async function listBackups(project: string, query: string) {
  const keys = await transaction('readonly', store => store.getAllKeys(range(project, query)));
  return (keys as BackupKey[]).reverse();
}

export async function saveBackup(project: string, query: string, table: Table, limit: number) {
  if (!project || !query || !table.data || ![1, 5, 10].includes(limit)) throw new Error('backup');
  const key: BackupKey = [project, query, Date.now(), crypto.randomUUID(), table.name, table.data.length];
  await transaction('readwrite', store => {
    const { id, name, data, createdByQueryId } = table;
    const fields = table.fields.map(({ name, type, isPrimaryKey }) => ({ name, type, isPrimaryKey }));
    const insert = store.add({ id, name, data, createdByQueryId, fields }, key);
    const keys = store.getAllKeys(range(project, query));
    keys.onsuccess = () => {
      const older = keys.result.filter(candidate => indexedDB.cmp(candidate, key) !== 0);
      for (const old of older.slice(0, Math.max(0, older.length - limit + 1))) store.delete(old);
    };
    return insert;
  });
}

export type BackupSnapshot = Pick<Table, 'id' | 'name' | 'createdByQueryId' | 'data'> & {
  fields: Pick<Table['fields'][number], 'name' | 'type' | 'isPrimaryKey'>[];
};
export const readBackup = (key: BackupKey) =>
  transaction<BackupSnapshot | undefined>('readonly', store => store.get(key));
export const removeBackup = (key: BackupKey) =>
  transaction('readwrite', store => store.delete(key));

export async function listAllBackups(): Promise<BackupKey[]> {
  if (typeof indexedDB === 'undefined') return [];
  const keys = await transaction('readonly', store => store.getAllKeys());
  return (keys as BackupKey[]).sort((a, b) => b[2] - a[2]);
}

export async function removeBackupsForProject(project: string): Promise<number> {
  if (!project || typeof indexedDB === 'undefined') return 0;
  const all = await listAllBackups();
  const matching = all.filter(key => key[0] === project);
  if (!matching.length) return 0;
  await transaction('readwrite', store => {
    let lastReq!: IDBRequest<undefined>;
    for (const key of matching) lastReq = store.delete(key);
    return lastReq;
  });
  return matching.length;
}

export async function removeBackupsForQuery(project: string, query: string): Promise<number> {
  if (!project || !query || typeof indexedDB === 'undefined') return 0;
  const matching = await listBackups(project, query);
  if (!matching.length) return 0;
  await transaction('readwrite', store => {
    let lastReq!: IDBRequest<undefined>;
    for (const key of matching) lastReq = store.delete(key);
    return lastReq;
  });
  return matching.length;
}

export type OrphanedBackupEntry = {
  key: BackupKey;
  reason: 'deleted_project' | 'deleted_query';
};

export function classifyOrphanedBackupKeys(
  keys: readonly BackupKey[],
  activeProjectIds: ReadonlySet<string>,
  activeQueriesByProject?: ReadonlyMap<string, ReadonlySet<string>>
): OrphanedBackupEntry[] {
  const result: OrphanedBackupEntry[] = [];
  for (const key of keys) {
    const [projectId, queryId] = key;
    if (!activeProjectIds.has(projectId)) {
      result.push({ key, reason: 'deleted_project' });
      continue;
    }
    const knownQueries = activeQueriesByProject?.get(projectId);
    if (knownQueries && !knownQueries.has(queryId)) {
      result.push({ key, reason: 'deleted_query' });
    }
  }
  return result;
}

export async function findOrphanedBackups(
  activeProjectIds: Iterable<string>,
  activeQueriesByProject?: ReadonlyMap<string, ReadonlySet<string>>
): Promise<OrphanedBackupEntry[]> {
  const all = await listAllBackups();
  return classifyOrphanedBackupKeys(all, new Set(activeProjectIds), activeQueriesByProject);
}

export async function purgeBackupKeys(keys: readonly BackupKey[]): Promise<number> {
  if (!keys.length || typeof indexedDB === 'undefined') return 0;
  await transaction('readwrite', store => {
    let lastReq!: IDBRequest<undefined>;
    for (const key of keys) lastReq = store.delete(key);
    return lastReq;
  });
  return keys.length;
}
