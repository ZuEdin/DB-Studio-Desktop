import { describe, expect, it } from 'vitest';
import { DbType, type SelectQuery, type Table } from '../types/index';
import { generateSqlSelect } from '../utils/sqlHelper';
import { executeSelectQuery } from '../features/queries/utils/queryExecution';
import { hasQueryCycle } from '../features/queries/utils/querySources';

const ordersTable: Table = {
  id: 't_orders',
  name: 'Auftraege',
  fields: [
    { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { id: 'f_ort', name: 'ort', type: 'VARCHAR' },
    { id: 'f_status', name: 'status', type: 'VARCHAR' },
    { id: 'f_betrag', name: 'betrag', type: 'DECIMAL' },
  ],
  data: [
    { id: 1, ort: 'Wien', status: 'offen', betrag: 100 },
    { id: 2, ort: 'Wien', status: 'bezahlt', betrag: 200 },
    { id: 3, ort: 'Graz', status: 'offen', betrag: 600 },
    { id: 4, ort: 'Graz', status: 'bezahlt', betrag: 50 },
    { id: 5, ort: 'Linz', status: 'offen', betrag: 900 },
  ],
};

describe('Phase A1 – Abfrage als Datenquelle & Zykluserkennung', () => {
  const qBase: SelectQuery = {
    id: 'q_open',
    type: 'SELECT',
    name: 'OffeneAuftraege',
    nodes: [{ id: 'n1', tableId: 't_orders' }],
    columns: [
      { id: 'c1', tableId: 't_orders', fieldId: 'f_id', tableName: 'Auftraege', fieldName: 'id', show: true, criteria: [] },
      { id: 'c2', tableId: 't_orders', fieldId: 'f_ort', tableName: 'Auftraege', fieldName: 'ort', show: true, criteria: [] },
      { id: 'c3', tableId: 't_orders', fieldId: 'f_betrag', tableName: 'Auftraege', fieldName: 'betrag', show: true, criteria: [] },
      { id: 'c4', tableId: 't_orders', fieldId: 'f_status', tableName: 'Auftraege', fieldName: 'status', show: false, criteria: ["= 'offen'"] },
    ],
  };

  const qDerived: SelectQuery = {
    id: 'q_high',
    type: 'SELECT',
    name: 'HoheOffene',
    nodes: [{ id: 'n_q', tableId: 'q_open' }],
    columns: [
      { id: 'd1', tableId: 'q_open', fieldId: 'q_open::ort', tableName: 'OffeneAuftraege', fieldName: 'ort', show: true, criteria: [] },
      { id: 'd2', tableId: 'q_open', fieldId: 'q_open::betrag', tableName: 'OffeneAuftraege', fieldName: 'betrag', show: true, criteria: ['>= 500'] },
    ],
  };

  it('erkennt direkte und indirekte Zyklen zuverlässig', () => {
    const qLoopA: SelectQuery = { id: 'qa', type: 'SELECT', name: 'A', nodes: [{ id: '1', tableId: 'qb' }], columns: [] };
    const qLoopB: SelectQuery = { id: 'qb', type: 'SELECT', name: 'B', nodes: [{ id: '2', tableId: 'qc' }], columns: [] };
    const qLoopC: SelectQuery = { id: 'qc', type: 'SELECT', name: 'C', nodes: [], columns: [] };
    expect(hasQueryCycle('qa', 'qa', [qLoopA])).toBe(true);
    expect(hasQueryCycle('qc', 'qa', [qLoopA, qLoopB, qLoopC])).toBe(true);
    expect(hasQueryCycle('q_high', 'q_open', [qBase, qDerived])).toBe(false);
  });

  it('führt eine Abfrage auf Basis einer gespeicherten Abfrage aus und generiert eine CTE', () => {
    const rows = executeSelectQuery(qDerived, [ordersTable], [], undefined, [qBase, qDerived]);
    expect(rows).toEqual([
      { ort: 'Graz', betrag: 600 },
      { ort: 'Linz', betrag: 900 },
    ]);

    const sql = generateSqlSelect(
      qDerived.nodes,
      qDerived.columns,
      [ordersTable],
      [],
      DbType.SQLite,
      false,
      undefined,
      false,
      false,
      false,
      { queries: [qBase, qDerived] }
    );
    expect(sql).toContain('WITH "OffeneAuftraege" AS (');
    expect(sql).toContain('FROM "OffeneAuftraege"');
  });
});

describe('Phase A2 – TOP N / LIMIT & OFFSET', () => {
  const qTop: SelectQuery = {
    id: 'q_top',
    type: 'SELECT',
    name: 'TopAuftraege',
    nodes: [{ id: 'n1', tableId: 't_orders' }],
    limit: 2,
    offset: 1,
    columns: [
      { id: 'c1', tableId: 't_orders', fieldId: 'f_id', tableName: 'Auftraege', fieldName: 'id', show: true, criteria: [] },
      { id: 'c2', tableId: 't_orders', fieldId: 'f_betrag', tableName: 'Auftraege', fieldName: 'betrag', sort: 'DESC', show: true, criteria: [] },
    ],
  };

  it('begrenzt Ergebnisse mit LIMIT und OFFSET nach Sortierung', () => {
    const rows = executeSelectQuery(qTop, [ordersTable], []);
    expect(rows).toEqual([
      { id: 3, betrag: 600 },
      { id: 2, betrag: 200 },
    ]);
  });

  it('generiert dialektspezifisches LIMIT / TOP / FETCH NEXT', () => {
    const sqliteSql = generateSqlSelect(qTop.nodes, qTop.columns, [ordersTable], [], DbType.SQLite, false, undefined, false, false, false, { limit: 2, offset: 1 });
    expect(sqliteSql).toContain('LIMIT 2');
    expect(sqliteSql).toContain('OFFSET 1');

    const mssqlTopSql = generateSqlSelect(qTop.nodes, qTop.columns, [ordersTable], [], DbType.SQL, false, undefined, false, false, false, { limit: 5 });
    expect(mssqlTopSql).toContain('SELECT TOP 5');

    const mssqlOffsetSql = generateSqlSelect(qTop.nodes, qTop.columns, [ordersTable], [], DbType.SQL, false, undefined, false, false, false, { limit: 2, offset: 1 });
    expect(mssqlOffsetSql).toContain('OFFSET 1 ROWS FETCH NEXT 2 ROWS ONLY');
  });
});

describe('Phase A3 – Zeilenübergreifende ODER-Matrix & WHERE vs. HAVING', () => {
  it('verknüpft Kriterien zeilenweise mit UND und zwischen Zeilen mit ODER', () => {
    const qOrMatrix: SelectQuery = {
      id: 'q_matrix',
      type: 'SELECT',
      name: 'MatrixTest',
      nodes: [{ id: 'n1', tableId: 't_orders' }],
      columns: [
        { id: 'c1', tableId: 't_orders', fieldId: 'f_id', tableName: 'Auftraege', fieldName: 'id', show: true, criteria: [] },
        { id: 'c2', tableId: 't_orders', fieldId: 'f_ort', tableName: 'Auftraege', fieldName: 'ort', show: true, criteria: ["= 'Wien'", ''] },
        { id: 'c3', tableId: 't_orders', fieldId: 'f_status', tableName: 'Auftraege', fieldName: 'status', show: true, criteria: ["= 'offen'", ''] },
        { id: 'c4', tableId: 't_orders', fieldId: 'f_betrag', tableName: 'Auftraege', fieldName: 'betrag', show: true, criteria: ['', '> 500'] },
      ],
    };

    const rows = executeSelectQuery(qOrMatrix, [ordersTable], []);
    expect(rows.map((r) => r.id)).toEqual([1, 3, 5]);

    const sql = generateSqlSelect(qOrMatrix.nodes, qOrMatrix.columns, [ordersTable], [], DbType.SQLite);
    expect(sql).toContain('WHERE ("Auftraege"."ort" = \'Wien\' AND "Auftraege"."status" = \'offen\') OR ("Auftraege"."betrag" > 500)');
  });

  it('trennt WHERE-Vorfilter sauber von HAVING-Aggregatfiltern bei Gruppierungen', () => {
    const qGrouped: SelectQuery = {
      id: 'q_group',
      type: 'SELECT',
      name: 'Gruppiert',
      nodes: [{ id: 'n1', tableId: 't_orders' }],
      columns: [
        { id: 'c1', tableId: 't_orders', fieldId: 'f_ort', tableName: 'Auftraege', fieldName: 'ort', aggregate: 'GROUP_BY', show: true, criteria: [] },
        { id: 'c2', tableId: 't_orders', fieldId: 'f_betrag', tableName: 'Auftraege', fieldName: 'betrag', alias: 'summe', aggregate: 'SUM', show: true, criteria: ['>= 500'] },
        { id: 'c3', tableId: 't_orders', fieldId: 'f_status', tableName: 'Auftraege', fieldName: 'status', aggregate: 'WHERE', show: false, criteria: ["= 'offen'"] },
      ],
    };

    // Nur offene Aufträge vor Gruppierung: Wien=100, Graz=600, Linz=900 -> HAVING >= 500 -> Graz & Linz
    const rows = executeSelectQuery(qGrouped, [ordersTable], []);
    expect(rows).toEqual([
      { ort: 'Graz', summe: 600 },
      { ort: 'Linz', summe: 900 },
    ]);

    const sql = generateSqlSelect(qGrouped.nodes, qGrouped.columns, [ordersTable], [], DbType.SQLite);
    expect(sql).toContain('WHERE ("Auftraege"."status" = \'offen\')');
    expect(sql).toContain('GROUP BY "Auftraege"."ort"');
    expect(sql).toContain('HAVING (SUM("Auftraege"."betrag") >= 500)');
    expect(sql).not.toContain('WHERE("Auftraege"');
  });
});
