import { describe, expect, it } from 'vitest';
import { generateOfflineSyncFiles } from '../utils/generators/offlineSyncGenerator';
import { BackendConfig, DbType, Table } from '../types/index';

describe('offlineSyncGenerator SQL injection hardening (S1)', () => {
  it('generates per-table column allowlists and rejects unknown client JSON keys', () => {
    const tables: Table[] = [
      {
        id: 't_customers',
        name: 'customers',
        fields: [
          { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, allowNull: false },
          { id: 'f_name', name: 'name', type: 'VARCHAR', length: 120, allowNull: false },
        ],
        data: [],
      },
    ];
    const config: BackendConfig = {
      projectName: 'SyncDemo',
      language: 'nodejs',
      dbType: DbType.MySQL,
      dbConnection: '',
      useSwagger: false,
      port: 3001,
      frontendFramework: 'react',
    };

    const files = generateOfflineSyncFiles(tables, config);
    const controller = files.find(f => f.path.endsWith('syncApiRoutes.ts'));
    expect(controller).toBeDefined();

    const code = controller!.content;
    expect(code).toContain('const SYNC_TABLE_COLUMNS: Record<string, ReadonlySet<string>>');
    expect(code).toContain('"customers": new Set([');
    expect(code).toContain('"_client_id"');
    expect(code).toContain('const invalidKey = incomingKeys.find(k => !allowedColumns.has(k));');
    expect(code).toContain('return res.status(400).json({');
    expect(code).not.toContain('`${keys.join(');
  });
});
