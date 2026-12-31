import { describe, expect, it } from 'vitest';
import {
  extractActionQuerySpecs,
  generateDotNetActionQueryFiles,
  generateLaravelActionQueryFiles,
  generateNodeActionQueryFiles,
  generatePythonActionQueryFiles,
} from '../utils/generators/makeTableBackend/actionQueriesBackendGenerator';
import { DbType, type BackendConfig, type Query, type Table } from '../types/index';

const sampleTables: Table[] = [
  {
    id: 't_orders',
    name: 'orders',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
      { id: 'f_status', name: 'status', type: 'VARCHAR' },
      { id: 'f_amount', name: 'amount', type: 'DECIMAL' },
    ],
  },
  {
    id: 't_archive',
    name: 'orders_archive',
    fields: [
      { id: 'a_id', name: 'id', type: 'INTEGER', isPrimaryKey: true },
      { id: 'a_status', name: 'status', type: 'VARCHAR' },
    ],
  },
];

const sampleQueries: Query[] = [
  {
    id: 'q_del_cancelled',
    type: 'DELETE',
    name: 'DeleteCancelled',
    targetTableId: 't_orders',
    criteria: [{ id: 'c1', fieldId: 'f_status', operator: '=', value: 'cancelled' }],
    allowAllRows: false,
  },
  {
    id: 'q_upd_status',
    type: 'UPDATE',
    name: 'MarkArchived',
    targetTableId: 't_orders',
    updateMap: { f_status: 'archived' },
    criteria: [{ id: 'c2', fieldId: 'f_amount', operator: '>=', value: '100' }],
    allowAllRows: false,
  },
  {
    id: 'q_ins_archive',
    type: 'INSERT',
    name: 'CopyToArchive',
    sourceTableId: 't_orders',
    targetTableId: 't_archive',
    fieldMapping: { a_id: 'f_id', a_status: 'f_status' },
    criteria: [{ id: 'c3', fieldId: 'f_status', operator: '=', value: 'done' }],
  },
  {
    id: 'q_upd_join_unsupported',
    type: 'UPDATE',
    name: 'UnsupportedJoinUpdate',
    targetTableId: 't_orders',
    updateMap: { f_status: 'synced' },
    criteria: [{ id: 'c4', fieldId: 'f_status', operator: '=', value: 'open' }],
    joinSource: { sourceTableId: 't_archive', targetFieldId: 'f_id', sourceFieldId: 'a_id' },
  },
];

const baseConfig: BackendConfig = {
  projectName: 'ActionTestApp',
  port: 5000,
  frontendFramework: 'react',
  language: 'dotnet',
  dbType: DbType.SQLite,
  dbConnection: '',
  useSwagger: false,
};

describe('Action Queries Backend Generator – Real Transactional SQL & Backup (Audit B2)', () => {
  it('compiles structured specs and marks unsupported joinSource honestly as supported=false', () => {
    const specs = extractActionQuerySpecs(sampleTables, sampleQueries);
    expect(specs).toHaveLength(4);

    const del = specs.find((s) => s.id === 'q_del_cancelled')!;
    expect(del.supported).toBe(true);
    expect(del.criteria).toEqual([{ column: 'status', operator: '=', value: 'cancelled' }]);

    const upd = specs.find((s) => s.id === 'q_upd_status')!;
    expect(upd.supported).toBe(true);
    expect(upd.assignments).toEqual([{ column: 'status', value: 'archived' }]);
    expect(upd.criteria).toEqual([{ column: 'amount', operator: '>=', value: 100 }]);

    const ins = specs.find((s) => s.id === 'q_ins_archive')!;
    expect(ins.supported).toBe(true);
    expect(ins.insertColumns).toEqual([
      { targetColumn: 'id', sourceColumn: 'id' },
      { targetColumn: 'status', sourceColumn: 'status' },
    ]);

    const unsupported = specs.find((s) => s.id === 'q_upd_join_unsupported')!;
    expect(unsupported.supported).toBe(false);
    expect(unsupported.unsupportedReason).toMatch(/joinSource/i);
  });

  it('generates real SQL execution, row backup, transactions, and HTTP 501 fallback across all 4 stacks', () => {
    const py = generatePythonActionQueryFiles('backend', sampleTables, sampleQueries).files[0].content;
    const node = generateNodeActionQueryFiles('backend', sampleTables, sampleQueries).files[0].content;
    const php = generateLaravelActionQueryFiles('backend', sampleTables, sampleQueries).files[0].content;
    const cs = generateDotNetActionQueryFiles('backend', 'App', sampleTables, sampleQueries, baseConfig)[0].content;

    for (const code of [py, node, php, cs]) {
      expect(code).not.toContain('"affectedRows": 0');
      expect(code).not.toContain('affectedRows: 0');
      expect(code).not.toContain("'affectedRows' => 0");
      expect(code).not.toContain('dryRunOk = true, affectedRows = 0');
      expect(code).toContain('SELECT COUNT(*)');
      expect(code).toContain('CREATE TABLE');
      expect(code).toContain('AS SELECT * FROM');
      expect(code).toContain('DELETE FROM');
      expect(code).toContain('UPDATE');
      expect(code).toContain('INSERT INTO');
      expect(code).toContain('501');
      expect(code).toContain('not_implemented');
    }

    expect(py).toContain('await db.commit()');
    expect(py).toContain('await db.rollback()');
    expect(node).toContain('sequelize.transaction');
    expect(php).toContain('DB::transaction');
    expect(cs).toContain('BeginTransactionAsync');
    expect(cs).toContain('CommitAsync');
    expect(cs).toContain('RollbackAsync');
  });
});
