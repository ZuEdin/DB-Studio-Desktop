import type { Table } from '../../../types';

// Each operation uses its own transaction. A quota error must roll back pruning too.
export type BackupKey = [project: string, query: string, time: number, id: string, table: string, rows: number];
const storeName = 'targets';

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

type Snapshot = Pick<Table, 'id' | 'name' | 'createdByQueryId' | 'data'> & {
  fields: Pick<Table['fields'][number], 'name' | 'type' | 'isPrimaryKey'>[];
};
export const readBackup = (key: BackupKey) =>
  transaction<Snapshot | undefined>('readonly', store => store.get(key));
export const removeBackup = (key: BackupKey) =>
  transaction('readwrite', store => store.delete(key));
