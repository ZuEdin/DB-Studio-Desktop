import { beforeEach, expect, it, vi } from 'vitest';
import { invokeIpc } from '../services/tauriIpc';
import { message } from '@tauri-apps/plugin-dialog';
import { sqliteSyncProjectTables, sqliteGlobalSearch } from '../services/nativeDbService';
import { createLocalBackup, listLocalBackups, restoreLocalBackup } from '../services/localOpsService';

vi.mock('../services/tauriIpc', () => ({ invokeIpc: vi.fn(), isTauriRuntime: () => true }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ message: vi.fn() }));
const invoke = vi.mocked(invokeIpc);
beforeEach(() => vi.resetAllMocks());

it.each(['Yes', 'No', 'Cancel'] as const)('handles legacy SQLite choice %s', async choice => {
  invoke.mockRejectedValueOnce('LEGACY_SQLITE:Firma.sqlite').mockResolvedValueOnce('new.sqlite');
  vi.mocked(message).mockResolvedValueOnce(choice);
  const result = await sqliteSyncProjectTables('A', 'Firma', []);
  expect(invoke).toHaveBeenNthCalledWith(1, 'sqlite_sync_project_tables', {
    projectId: 'A', projectName: 'Firma', tables: [], copyLegacy: null,
  });
  if (choice === 'Cancel') {
    expect(result).toBeNull();
    expect(invoke).toHaveBeenCalledTimes(1);
  } else {
    expect(result).toBe('new.sqlite');
    expect(invoke).toHaveBeenLastCalledWith('sqlite_sync_project_tables', {
      projectId: 'A', projectName: 'Firma', tables: [], copyLegacy: choice === 'Yes',
    });
  }
});

it('scopes searches and backup operations by ID', async () => {
  await sqliteGlobalSearch('A', 'query');
  await createLocalBackup('A', '{}');
  await listLocalBackups('A');
  await restoreLocalBackup('A', { fileName: 'old.dbsp', filePath: '', modifiedMs: 0, sizeKb: 1, legacy: true });
  expect(invoke).toHaveBeenCalledTimes(4);
  for (const [, args] of invoke.mock.calls) expect(args).toMatchObject({ projectId: 'A' });
  expect(invoke).toHaveBeenLastCalledWith('restore_local_backup', {
    projectId: 'A', fileName: 'old.dbsp', legacy: true, backupDir: null,
  });
});
