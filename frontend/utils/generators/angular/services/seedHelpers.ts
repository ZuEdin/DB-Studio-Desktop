import { Table, Query, SelectQuery, Relationship, DbType } from '../../../../types/index';
import { toCamelCase, toPascalCase } from '../../common';
import { generateSqlSelect } from '../../../sqlHelper';
import { executeSelectQuery } from '../../../../features/queries/utils/queryExecution';

export function buildAngularSeedContext(tables: Table[], queries: Query[], relationships: Relationship[]) {
  const getSeededData = (table: Table) => {
    const initialRows = table.data || [];
    const pkField = table.fields.find(f => f.isPrimaryKey)?.name || 'id';
    const camelPk = toCamelCase(pkField);
    return initialRows.map((row, idx) => {
      const newRow: any = { ...row };
      table.fields.forEach(f => {
        const camelKey = toCamelCase(f.name);
        const pascalKey = toPascalCase(f.name);
        const rowKeys = Object.keys(row);
        const matchedKey = rowKeys.find(k => k.toLowerCase() === f.name.toLowerCase());
        if (matchedKey !== undefined) {
          newRow[camelKey] = row[matchedKey];
          newRow[pascalKey] = row[matchedKey];
          newRow[f.name] = row[matchedKey];
        }
      });
      const currentPk = newRow[camelPk] ?? newRow[pkField] ?? newRow['id'] ?? newRow['ID'] ?? newRow['Id'];
      const finalPk = (currentPk !== undefined && currentPk !== null && currentPk !== '') ? currentPk : (idx + 1);
      newRow[camelPk] = finalPk;
      newRow[pkField] = finalPk;
      newRow['id'] = finalPk;
      return newRow;
    });
  };

  const querySqlEntries: Record<string, string> = {};
  const queryFallbackEntries: Record<string, any[]> = {};
  (queries || []).filter(q => q.type === 'SELECT').forEach(q => {
    const selectQ = q as SelectQuery;
    const keyCamel = toCamelCase(q.name);
    const keyLower = q.name.toLowerCase();
    const sql = generateSqlSelect(selectQ.nodes, selectQ.columns, tables, relationships, DbType.SQLite, true, undefined, Boolean(selectQ.distinct), true);
    let evaluated: any[] = [];
    try {
      evaluated = executeSelectQuery(selectQ, tables, relationships) || [];
    } catch {
      evaluated = [];
    }
    querySqlEntries[keyCamel] = sql;
    querySqlEntries[keyLower] = sql;
    querySqlEntries[q.id] = sql;
    queryFallbackEntries[keyCamel] = evaluated;
    queryFallbackEntries[keyLower] = evaluated;
    queryFallbackEntries[q.id] = evaluated;
  });

  const STORES_DATA = tables.map(t => {
    const pkField = t.fields.find(f => f.isPrimaryKey)?.name || 'id';
    return {
      name: toCamelCase(t.name),
      tableName: t.name,
      keyPath: toCamelCase(pkField),
      pkFieldName: pkField,
      data: getSeededData(t),
      fields: t.fields.map(f => f.name)
    };
  });
  return { STORES_DATA, querySqlEntries, queryFallbackEntries };
}
