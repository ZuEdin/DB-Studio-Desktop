import { describe, expect, it } from 'vitest';
import {
  mapDbTypeToSqlDialect,
  planSchemaMigrationFallback,
} from '../services/nativeCodegenService';

describe('Schema Evolution UI Helpers (U3)', () => {
  it('maps DbType strings to SqlDialectTarget', () => {
    expect(mapDbTypeToSqlDialect('SQLite')).toBe('sqlite');
    expect(mapDbTypeToSqlDialect('PostgreSQL')).toBe('postgres');
    expect(mapDbTypeToSqlDialect('MySQL')).toBe('mysql');
    expect(mapDbTypeToSqlDialect('SQL Server')).toBe('mssql');
  });

  it('detects ID-stable table & column renames and guards destructive drops by default', () => {
    const oldTables = [
      {
        id: 't_customers',
        name: 'Kunden',
        fields: [
          { id: 'f_id', name: 'id', type: 'INTEGER' },
          { id: 'f_name', name: 'name', type: 'VARCHAR' },
          { id: 'f_legacy', name: 'legacy_code', type: 'VARCHAR' },
        ],
      },
    ];
    const newTables = [
      {
        id: 't_customers',
        name: 'Klienten',
        fields: [
          { id: 'f_id', name: 'id', type: 'INTEGER' },
          { id: 'f_name', name: 'full_name', type: 'VARCHAR' },
        ],
      },
    ];

    const blocked = planSchemaMigrationFallback(oldTables, newTables, 'postgres', false);
    expect(blocked.diff.changes.some((c) => c.kind === 'rename_table')).toBe(true);
    expect(blocked.diff.changes.some((c) => c.kind === 'rename_column')).toBe(true);
    expect(blocked.diff.destructiveCount).toBe(1);
    expect(blocked.plan.blockedDestructive).toBe(true);
    expect(blocked.plan.upSql).toContain('BLOCKED (Destructive)');

    const allowed = planSchemaMigrationFallback(oldTables, newTables, 'postgres', true);
    expect(allowed.plan.blockedDestructive).toBe(false);
    expect(allowed.plan.upSql).toContain('DROP COLUMN "legacy_code"');
    expect(allowed.plan.downSql).toContain('RENAME TO "Kunden"');
  });
});
