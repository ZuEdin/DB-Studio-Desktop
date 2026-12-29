import type { ProjectData, QueryColumn, SelectQuery, Table } from '../../../types/index';

export interface QueryUsageReference {
  kind: 'query' | 'make_table' | 'form' | 'report' | 'chart' | 'workflow';
  id: string;
  name: string;
}

function containsId(value: unknown, targetId: string): boolean {
  if (value === targetId) return true;
  if (!value || typeof value !== 'object') return false;
  return Object.values(value).some((v) => containsId(v, targetId));
}

/**
 * A7: Verwendungsnachweis („Wo wird diese Abfrage genutzt?“)
 * Finds every project object (queries, make-table queries, forms, reports, charts, workflows)
 * that references `queryId`.
 */
export function findQueryUsages(queryId: string, project: Partial<ProjectData>): QueryUsageReference[] {
  if (!queryId) return [];
  const usages: QueryUsageReference[] = [];

  for (const q of project.queries ?? []) {
    if (q.id === queryId) continue;
    if (q.type === 'MAKE_TABLE') {
      if (q.sourceType === 'query' && q.sourceId === queryId) {
        usages.push({ kind: 'make_table', id: q.id, name: q.name });
      }
    } else if (q.type === 'SELECT' || q.type === 'CROSSTAB') {
      const refsNode = (q.nodes ?? []).some((n: any) => (n.tableId || n.data?.tableId || n.id) === queryId);
      if (refsNode) {
        usages.push({ kind: 'query', id: q.id, name: q.name });
      }
    }
  }

  for (const form of project.forms ?? []) {
    if (form.sourceId === queryId) {
      usages.push({ kind: 'form', id: form.id, name: form.name });
    }
  }

  for (const report of project.reports ?? []) {
    if (report.sourceId === queryId) {
      usages.push({ kind: 'report', id: report.id, name: report.name });
    }
  }

  for (const chart of project.charts ?? []) {
    if ((chart as any).sourceId === queryId || (chart as any).queryId === queryId) {
      usages.push({ kind: 'chart', id: chart.id, name: chart.name });
    }
  }

  for (const wf of project.workflows ?? []) {
    if (containsId(wf.nodes, queryId)) {
      usages.push({ kind: 'workflow', id: wf.id, name: wf.name });
    }
  }

  return usages;
}

/**
 * A7: Duplikatsuche-Assistent (Find Duplicates)
 * Generates a ready-to-run SELECT query using GROUP BY on the chosen fields and HAVING COUNT(*) > 1.
 */
export function buildFindDuplicatesQuery(
  table: Table,
  groupFieldIds: readonly string[],
  name?: string
): SelectQuery {
  const fields = groupFieldIds
    .map((id) => table.fields.find((f) => f.id === id || f.name === id))
    .filter((f): f is Table['fields'][number] => Boolean(f));

  if (!fields.length) {
    throw new Error('Mindestens ein Feld für die Duplikatsuche auswählen.');
  }

  const nodeId = `node_dup_${table.id}`;
  const columns: QueryColumn[] = fields.map((f, idx) => ({
    id: `col_dup_${idx}`,
    tableId: table.id,
    nodeId,
    fieldId: f.id,
    tableName: table.name,
    fieldName: f.name,
    aggregate: 'GROUP_BY',
    show: true,
    criteria: [],
  }));

  columns.push({
    id: 'col_dup_count',
    tableId: table.id,
    nodeId,
    fieldId: fields[0].id,
    tableName: table.name,
    fieldName: fields[0].name,
    alias: 'duplikate_anzahl',
    aggregate: 'COUNT',
    sort: 'DESC',
    show: true,
    criteria: ['> 1'],
  });

  return {
    id: crypto.randomUUID(),
    type: 'SELECT',
    name: name?.trim() || `${table.name}_Duplikate`,
    nodes: [{ id: nodeId, tableId: table.id, x: 60, y: 60 }],
    columns,
  };
}

/**
 * A7: Inkonsistenzsuche-Assistent (Find Unmatched)
 * Generates a ready-to-run SELECT query finding rows in `leftTable` with no matching row in `rightTable`
 * (LEFT JOIN ... WHERE right.joinField IS NULL).
 */
export function buildFindUnmatchedQuery(
  leftTable: Table,
  rightTable: Table,
  leftFieldId: string,
  rightFieldId: string,
  name?: string
): { query: SelectQuery; suggestedRelationship: { fromTableId: string; fromFieldId: string; toTableId: string; toFieldId: string } } {
  const leftField = leftTable.fields.find((f) => f.id === leftFieldId || f.name === leftFieldId);
  const rightField = rightTable.fields.find((f) => f.id === rightFieldId || f.name === rightFieldId);
  if (!leftField || !rightField) {
    throw new Error('Gültige Verknüpfungsfelder für beide Tabellen auswählen.');
  }

  const leftNodeId = `node_unmatched_l_${leftTable.id}`;
  const rightNodeId = `node_unmatched_r_${rightTable.id}`;

  const columns: QueryColumn[] = leftTable.fields.map((f, idx) => ({
    id: `col_unm_l_${idx}`,
    tableId: leftTable.id,
    nodeId: leftNodeId,
    fieldId: f.id,
    tableName: leftTable.name,
    fieldName: f.name,
    show: true,
    criteria: [],
  }));

  columns.push({
    id: 'col_unm_r_null',
    tableId: rightTable.id,
    nodeId: rightNodeId,
    fieldId: rightField.id,
    tableName: rightTable.name,
    fieldName: rightField.name,
    show: false,
    criteria: ['IS NULL'],
  });

  return {
    query: {
      id: crypto.randomUUID(),
      type: 'SELECT',
      name: name?.trim() || `${leftTable.name}_ohne_${rightTable.name}`,
      nodes: [
        { id: leftNodeId, tableId: leftTable.id, x: 40, y: 60 },
        { id: rightNodeId, tableId: rightTable.id, x: 320, y: 60 },
      ],
      columns,
    },
    suggestedRelationship: {
      fromTableId: leftTable.id,
      fromFieldId: leftField.id,
      toTableId: rightTable.id,
      toFieldId: rightField.id,
    },
  };
}
