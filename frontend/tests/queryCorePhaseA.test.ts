import { describe, expect, it } from 'vitest';
import { DbType, type InsertQuery, type SelectQuery, type Table, type UpdateQuery } from '../types/index';
import { generateSqlSelect } from '../utils/sqlHelper';
import { executeActionQuery, executeSelectQuery, prepareSafeRawSql } from '../features/queries/utils/queryExecution';
import { hasQueryCycle } from '../features/queries/utils/querySources';
import { buildFindDuplicatesQuery, buildFindUnmatchedQuery, findQueryUsages } from '../features/queries/utils/queryAssistants';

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

describe('Phase A4 – Gespeicherte Freitext-SQL (Pass-Through / RAW_SQL)', () => {
  it('erlaubt SELECT/WITH mit Parameter-Ersetzung und blockiert schreibende Befehle', () => {
    const safe = prepareSafeRawSql('SELECT * FROM "Auftraege" WHERE ort = [Stadt] AND betrag >= [MinBetrag];', {
      parameters: { '[Stadt]': "O'Neil", '[MinBetrag]': '250' },
    });
    expect(safe).toBe(`SELECT * FROM "Auftraege" WHERE ort = 'O''Neil' AND betrag >= 250`);

    expect(() => prepareSafeRawSql('DELETE FROM "Auftraege"')).toThrow();
    expect(() => prepareSafeRawSql('SELECT 1; DROP TABLE "Auftraege"')).toThrow();
    expect(() => prepareSafeRawSql('WITH x AS (SELECT 1) UPDATE "Auftraege" SET betrag = 0')).toThrow();
  });
});

describe('Phase A5 – INSERT-Filter & UPDATE-Formeln / JOIN-Updates', () => {
  it('filtert Quellzeilen bei INSERT anhand von criteria', () => {
    const archive: Table = {
      id: 't_archive',
      name: 'Archiv',
      fields: [
        { id: 'a_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
        { id: 'a_ort', name: 'ort', type: 'VARCHAR' },
        { id: 'a_betrag', name: 'betrag', type: 'DECIMAL' },
      ],
      data: [],
    };
    const insertQ: InsertQuery = {
      id: 'q_ins',
      type: 'INSERT',
      name: 'OffeneArchivieren',
      sourceTableId: 't_orders',
      targetTableId: 't_archive',
      fieldMapping: { a_ort: 'f_ort', a_betrag: 'f_betrag' },
      criteria: [{ id: 'cr1', fieldId: 'f_status', operator: '=', value: 'offen' }],
    };
    const res = executeActionQuery(insertQ, [ordersTable, archive], []);
    expect(res.error).toBeUndefined();
    expect(res.affectedRows).toBe(3);
    expect(res.updatedTables[1].data).toEqual([
      { id: 1, ort: 'Wien', betrag: 100 },
      { id: 2, ort: 'Graz', betrag: 600 },
      { id: 3, ort: 'Linz', betrag: 900 },
    ]);
  });

  it('berechnet UPDATE-Formeln (=ROUND([betrag] * 1.1, 2)) und übernimmt Werte per JOIN-Quelle', () => {
    const priceUpdates: Table = {
      id: 't_prices',
      name: 'Preisanpassung',
      fields: [
        { id: 'p_ort', name: 'ort', type: 'VARCHAR' },
        { id: 'p_faktor', name: 'faktor', type: 'DECIMAL' },
      ],
      data: [
        { ort: 'Wien', faktor: 1.5 },
        { ort: 'Graz', faktor: 2.0 },
      ],
    };

    const updFormula: UpdateQuery = {
      id: 'q_upd_f',
      type: 'UPDATE',
      name: 'Zuschlag',
      targetTableId: 't_orders',
      criteria: [{ id: 'c1', fieldId: 'f_ort', operator: '=', value: 'Wien' }],
      updateMap: { f_betrag: '=ROUND([betrag] * 1.1, 2)' },
    };
    const resF = executeActionQuery(updFormula, [ordersTable], []);
    expect(resF.error).toBeUndefined();
    expect(resF.affectedRows).toBe(2);
    expect(resF.updatedTables[0].data?.filter(r => r.ort === 'Wien').map(r => r.betrag)).toEqual([110, 220]);

    const updJoin: UpdateQuery = {
      id: 'q_upd_j',
      type: 'UPDATE',
      name: 'FaktorJoin',
      targetTableId: 't_orders',
      criteria: [],
      allowAllRows: true,
      joinSource: { sourceTableId: 't_prices', targetFieldId: 'f_ort', sourceFieldId: 'p_ort' },
      updateMap: { f_betrag: '=ROUND([betrag] * [Preisanpassung.faktor], 2)' },
    };
    const resJ = executeActionQuery(updJoin, [ordersTable, priceUpdates], []);
    expect(resJ.error).toBeUndefined();
    expect(resJ.affectedRows).toBe(4); // Wien (2) + Graz (2), Linz hat keinen Match
    expect(resJ.updatedTables[0].data?.map(r => r.betrag)).toEqual([150, 300, 1200, 100, 900]);
  });
});

describe('Phase A6 & A7 – Persistente CTE/SetOps/Window, Duplikatsuche, Inkonsistenzsuche & Verwendungsnachweis', () => {
  it('speichert CTE-, Set-Operation- und Window-Function-Metadaten verlustfrei im SelectQuery-Objekt', () => {
    const q: SelectQuery = {
      id: 'q_adv',
      type: 'SELECT',
      name: 'Erweitert',
      nodes: [{ id: 'n1', tableId: 't_orders' }],
      columns: [],
      useRawSql: true,
      rawSql: 'SELECT id FROM "Auftraege" UNION SELECT id FROM "Auftraege"',
      cteBlocks: [{ id: 'c1', name: 'Basis', isRecursive: false, anchorSql: 'SELECT * FROM "Auftraege"', recursiveSql: '' }],
      cteMainSql: 'SELECT * FROM "Basis"',
      setOperation: { operator: 'UNION', leftSql: 'SELECT id FROM "Auftraege"', rightSql: 'SELECT id FROM "Auftraege"' },
      windowFunctions: [{ id: 'w1', alias: 'rang', sql: 'ROW_NUMBER() OVER (ORDER BY "betrag" DESC)' }],
    };
    const roundtripped = JSON.parse(JSON.stringify(q)) as SelectQuery;
    expect(roundtripped.cteBlocks).toHaveLength(1);
    expect(roundtripped.setOperation?.operator).toBe('UNION');
    expect(roundtripped.windowFunctions?.[0].alias).toBe('rang');
  });

  it('findet Duplikate (HAVING COUNT > 1) und erstellt eine saubere Inkonsistenzsuche (LEFT JOIN ... IS NULL)', () => {
    const dupQuery = buildFindDuplicatesQuery(ordersTable, ['f_ort']);
    const dupRows = executeSelectQuery(dupQuery, [ordersTable], []);
    // Wien (2) und Graz (2) sind doppelt, Linz (1) nicht
    expect(dupRows).toEqual([
      { ort: 'Wien', duplikate_anzahl: 2 },
      { ort: 'Graz', duplikate_anzahl: 2 },
    ]);
    const dupSql = generateSqlSelect(dupQuery.nodes, dupQuery.columns, [ordersTable], [], DbType.SQLite);
    expect(dupSql).toContain('GROUP BY "Auftraege"."ort"');
    expect(dupSql).toContain('HAVING (COUNT("Auftraege"."ort") > 1)');

    const payments: Table = {
      id: 't_pay',
      name: 'Zahlungen',
      fields: [{ id: 'p_order_id', name: 'auftrag_id', type: 'INTEGER' }],
      data: [{ auftrag_id: 1 }],
    };
    const { query: unmQuery, suggestedRelationship } = buildFindUnmatchedQuery(ordersTable, payments, 'f_id', 'p_order_id');
    const unmSql = generateSqlSelect(
      unmQuery.nodes,
      unmQuery.columns,
      [ordersTable, payments],
      [{ id: 'r_unm', ...suggestedRelationship, type: '1:n' }],
      DbType.SQLite
    );
    expect(unmSql).toContain('LEFT JOIN "Zahlungen"');
    expect(unmSql).toContain('WHERE ("Zahlungen"."auftrag_id" IS NULL)');
  });

  it('findet alle Projektobjekte, die eine Abfrage verwenden', () => {
    const usages = findQueryUsages('q_base', {
      queries: [
        { id: 'q_base', type: 'SELECT', name: 'Basis', nodes: [], columns: [] },
        { id: 'q_child', type: 'SELECT', name: 'KindAbfrage', nodes: [{ id: 'n1', tableId: 'q_base' }], columns: [] },
        { id: 'q_mt', type: 'MAKE_TABLE', name: 'Archiv', sourceType: 'query', sourceId: 'q_base', targetId: 't_x', targetName: 'X', mode: 'recreate', projection: [] },
      ],
      forms: [{ id: 'f1', name: 'Form1', sourceId: 'q_base' } as any],
      reports: [{ id: 'r1', name: 'Bericht1', sourceId: 'q_base' } as any],
      charts: [{ id: 'ch1', name: 'Chart1', sourceId: 'q_base' } as any],
      workflows: [{ id: 'wf1', name: 'Flow1', nodes: [{ id: 'wn1', data: { queryId: 'q_base' } }] } as any],
    });
    expect(usages.map((u) => `${u.kind}:${u.name}`)).toEqual([
      'query:KindAbfrage',
      'make_table:Archiv',
      'form:Form1',
      'report:Bericht1',
      'chart:Chart1',
      'workflow:Flow1',
    ]);
  });

  it('wertet berechnete Felder mit "tabelle"."spalte"-Arithmetik und Funktionen (z. B. bezahlt_eur - soll_eur) korrekt aus', () => {
    const beitraege: Table = {
      id: 't_b',
      name: 'mitgliedsbeitraege',
      fields: [
        { id: 'fb_id', name: 'id', type: 'INTEGER', isPrimaryKey: true },
        { id: 'fb_soll', name: 'soll_eur', type: 'CURRENCY' },
        { id: 'fb_bez', name: 'bezahlt_eur', type: 'CURRENCY' },
      ],
      data: [
        { id: 1, soll_eur: 75, bezahlt_eur: 75 },
        { id: 2, soll_eur: 60, bezahlt_eur: 20 },
      ],
    };
    const q: SelectQuery = {
      id: 'q_calc',
      type: 'SELECT',
      name: 'Saldo',
      nodes: [{ id: 'n_b', tableId: 't_b' }],
      columns: [
        { id: 'c1', tableId: 't_b', tableName: 'mitgliedsbeitraege', fieldId: 'fb_id', fieldName: 'id', show: true, criteria: [] },
        {
          id: 'c2',
          tableId: '',
          tableName: '',
          fieldId: '',
          fieldName: 'CalculatedField',
          alias: 'Schulden',
          isCalculated: true,
          expression: '"mitgliedsbeitraege"."bezahlt_eur" - "mitgliedsbeitraege"."soll_eur"',
          show: true,
          criteria: [],
        },
      ],
    };
    const rows = executeSelectQuery(q, [beitraege], []);
    expect(rows).toEqual([
      { id: 1, Schulden: 0 },
      { id: 2, Schulden: -40 },
    ]);
  });
});
