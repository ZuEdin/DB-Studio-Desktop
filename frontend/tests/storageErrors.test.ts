import { beforeEach, expect, it, vi } from 'vitest';
import initSqlJs from 'sql.js';
import { backupBeforeChange } from '../services/backupBeforeChange';
import { SqliteWasmEngine } from '../services/sqliteWasmEngine';
import { invokeIpc } from '../services/tauriIpc';
import { requireFullProject, saveProjectToStorage } from '../services/storageService';
import type { Project, Table } from '../types';

const mocks = vi.hoisted(() => ({ toast: vi.fn(), state: { projectId: 'A' } }));
vi.mock('../services/tauriIpc', () => ({ invokeIpc: vi.fn(), isTauriRuntime: () => true }));
vi.mock('../stores/useProjectStore', () => ({ useProjectStore: { getState: () => mocks.state } }));
vi.mock('../stores/useUIStore', () => ({ useUIStore: { getState: () => ({ addToast: mocks.toast }) } }));
vi.mock('../stores/useConfigStore', () => ({
  useConfigStore: { getState: () => ({ config: { storage: 'local' } }) },
}));

beforeEach(() => vi.clearAllMocks());

it('propagates save failures and blocks imports when a snapshot fails', async () => {
  vi.mocked(invokeIpc).mockRejectedValue(new Error('disk full'));
  await expect(saveProjectToStorage({ id: 'A', data: { tables: [] } } as unknown as Project)).rejects.toThrow('disk full');
  expect(await backupBeforeChange('import')).toBe(false);
  expect(mocks.toast).toHaveBeenCalledWith(expect.stringContaining('disk full'), 'error');
});

it('does not apply a pending import to another project', async () => {
  vi.mocked(invokeIpc).mockImplementationOnce(async () => {
    mocks.state = { projectId: 'B' };
    return { success: true };
  });
  expect(await backupBeforeChange('import')).toBe(false);
  expect(mocks.toast).toHaveBeenCalledWith(expect.any(String), 'warning');
});

it('exports real SQLite rows and rejects duplicate keys without returning a partial file', async () => {
  const SQL = await initSqlJs();
  vi.spyOn(SqliteWasmEngine, 'getSqlJs').mockResolvedValue(SQL);
  const table = {
    id: 'members', name: 'Members', fields: [
      { id: 'a', name: 'id', type: 'INT', isPrimaryKey: true },
      { id: 'b', name: 'surname', type: 'TEXT' },
    ], data: [{ id: 1, surname: "O'Brien" }],
  } as Table;
  const db = new SQL.Database(await SqliteWasmEngine.buildProjectExport([table]));
  expect(db.exec('SELECT * FROM Members')[0].values).toEqual([[1, "O'Brien"]]);
  db.close();
  await expect(SqliteWasmEngine.buildProjectExport([{ ...table, data: [{ id: 1 }, { id: 1 }] }])).rejects.toThrow(/UNIQUE/);
});

it('refuses to write or export a project list entry as a full project', async () => {
  const summary = { id: 'A', isMetadataOnly: true } as Project;
  await expect(saveProjectToStorage(summary)).rejects.toThrow('Unvollständige');
  expect(invokeIpc).not.toHaveBeenCalled();
  vi.mocked(invokeIpc).mockResolvedValueOnce(summary);
  await expect(requireFullProject('A')).rejects.toThrow('unvollständig');
});
