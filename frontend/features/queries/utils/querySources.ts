import type { Field, FieldType, Query, Relationship, SelectQuery, Table } from '../../../types/index';

export function isSelectableSourceQuery(q: Query): q is SelectQuery {
  return q.type === 'SELECT' || q.type === 'CROSSTAB';
}

/**
 * Checks whether adding `candidateQueryId` as a source inside `currentQueryId`
 * would introduce a direct or transitive cycle (e.g. Q1 -> Q2 -> Q1).
 */
export function hasQueryCycle(
  currentQueryId: string,
  candidateQueryId: string,
  allQueries: readonly Query[]
): boolean {
  if (!currentQueryId || !candidateQueryId) return false;
  if (currentQueryId === candidateQueryId) return true;

  const byId = new Map<string, SelectQuery>();
  for (const q of allQueries) {
    if (isSelectableSourceQuery(q)) byId.set(q.id, q);
  }

  const visited = new Set<string>();
  const stack: string[] = [candidateQueryId];

  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === currentQueryId) return true;
    if (visited.has(id)) continue;
    visited.add(id);

    const q = byId.get(id);
    if (!q || !Array.isArray(q.nodes)) continue;
    for (const node of q.nodes) {
      const refId = node.tableId || node.data?.tableId || node.id;
      if (refId && byId.has(refId)) {
        stack.push(refId);
      }
    }
  }

  return false;
}

/**
 * Derives a virtual Table schema from a saved SELECT / CROSSTAB query so it can
 * appear on the Query Designer canvas and be joined like a regular table.
 */
export function buildVirtualTableSchemaFromQuery(
  sourceQuery: SelectQuery,
  tables: readonly Table[],
  allQueries: readonly Query[] = [],
  visited: Set<string> = new Set()
): Table {
  const nextVisited = new Set(visited);
  nextVisited.add(sourceQuery.id);

  const visibleCols = (sourceQuery.columns || []).filter(
    (c) => c.show !== false && c.aggregate !== 'WHERE'
  );
  const colsToUse = visibleCols.length > 0 ? visibleCols : (sourceQuery.columns || []);

  const usedNames = new Set<string>();
  const fields: Field[] = colsToUse.map((col, idx) => {
    let fieldName = (col.alias && col.alias.trim()) ? col.alias.trim() : (col.fieldName || `col_${idx + 1}`);
    if (usedNames.has(fieldName.toLowerCase())) {
      const base = fieldName;
      let suffix = 2;
      while (usedNames.has(`${base}_${suffix}`.toLowerCase())) suffix++;
      fieldName = `${base}_${suffix}`;
    }
    usedNames.add(fieldName.toLowerCase());

    let fieldType: FieldType = 'VARCHAR';
    if (col.aggregate === 'COUNT') {
      fieldType = 'INTEGER';
    } else if (col.aggregate === 'SUM' || col.aggregate === 'AVG') {
      fieldType = 'DECIMAL';
    } else if (!col.isCalculated) {
      const srcTable = tables.find(
        (t) => t.id === col.tableId || (col.tableName && t.name.toLowerCase() === col.tableName.toLowerCase())
      );
      const srcField = srcTable?.fields.find(
        (f) => f.id === col.fieldId || f.name.toLowerCase() === col.fieldName.toLowerCase()
      );
      if (srcField) {
        fieldType = srcField.type;
      } else {
        const refQuery = allQueries.find(
          (q): q is SelectQuery => isSelectableSourceQuery(q) && q.id === col.tableId && !nextVisited.has(q.id)
        );
        if (refQuery) {
          const refVirtual = buildVirtualTableSchemaFromQuery(refQuery, tables, allQueries, nextVisited);
          const refField = refVirtual.fields.find((f) => f.name.toLowerCase() === col.fieldName.toLowerCase());
          if (refField) fieldType = refField.type;
        }
      }
    }

    return {
      id: `${sourceQuery.id}::${fieldName}`,
      name: fieldName,
      type: fieldType,
    };
  });

  return {
    id: sourceQuery.id,
    name: sourceQuery.name,
    description: 'QUERY_SOURCE',
    fields,
    data: [],
  };
}

/**
 * Returns all real tables plus virtual tables for every saved SELECT/CROSSTAB query
 * referenced by `nodes` (or all non-cyclic queries when `includeAllCandidates` is true).
 */
export function resolveTablesWithQuerySources(
  currentQueryId: string,
  tables: readonly Table[],
  allQueries: readonly Query[],
  referencedIds?: ReadonlySet<string>,
  executor?: (q: SelectQuery, visited: Set<string>) => Record<string, any>[],
  visited: Set<string> = new Set()
): Table[] {
  const realIds = new Set(tables.map((t) => t.id));
  const virtualTables: Table[] = [];

  for (const q of allQueries) {
    if (!isSelectableSourceQuery(q)) continue;
    if (q.id === currentQueryId || realIds.has(q.id) || visited.has(q.id)) continue;
    if (referencedIds && !referencedIds.has(q.id)) continue;
    if (hasQueryCycle(currentQueryId, q.id, allQueries)) continue;

    const schema = buildVirtualTableSchemaFromQuery(q, tables, allQueries, visited);
    if (executor) {
      const nextVisited = new Set(visited);
      nextVisited.add(currentQueryId);
      const rows = executor(q, nextVisited);
      schema.data = rows;
    }
    virtualTables.push(schema);
  }

  return [...tables, ...virtualTables];
}
