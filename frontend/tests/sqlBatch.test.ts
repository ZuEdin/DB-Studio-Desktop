import { expect, it, vi } from 'vitest';
import type { Table } from '../types';
import { initSqlEngine, syncTablesToSql } from '../services/sqlEngine';

it('sends 10,000 rows to native SQLite in bounded batches without changing their order', async () => {
  const execute = vi.fn(async (_sql: string, _values?: unknown[]) => {});
  vi.stubGlobal('window', { __TAURI__: { sql: { load: async () => ({ execute }) } } });
  try {
    await initSqlEngine();
    const fields = ['id', 'member', 'amount', 'note'].map(name => ({ name, type: 'INTEGER' }));
    const data = Array.from({ length: 10000 }, (_, id) => ({ id, member: id + 1, amount: 0 }));
    await syncTablesToSql([{ name: 'Members', fields, data } as Table]);
    const inserts = execute.mock.calls.filter(([sql]) => sql.startsWith('INSERT'));
    expect(inserts).toHaveLength(41);
    for (const [sql, params] of inserts) {
      expect(params!.length).toBeLessThanOrEqual(999);
      expect(sql.match(/\?/g)).toHaveLength(params!.length);
    }
    expect(inserts.flatMap(([, params]) => params)).toEqual(data.flatMap(r => [r.id, r.member, 0, null]));
  } finally {
    vi.unstubAllGlobals();
  }
});
