import { Table, Query, SelectQuery, Relationship, DbType } from '../../../../types/index';
import { toCamelCase, toPascalCase } from '../../common';
import { generateSqlSelect } from '../../../sqlHelper';
import { executeSelectQuery } from '../../../../features/queries/utils/queryExecution';

const mapPermissionObjectId = (row: any, tables: Table[], queries: Query[], isSql: boolean): any => {
    if (!row || typeof row !== 'object') return row;
    const newRow = { ...row };
    const key = Object.keys(newRow).find(k => k.toLowerCase() === 'objectid');
    if (!key) return row;

    const objectId = newRow[key];
    const objectTypeKey = Object.keys(newRow).find(k => k.toLowerCase() === 'objecttype');
    const objectType = objectTypeKey ? String(newRow[objectTypeKey]).toLowerCase() : '';

    if (objectType === 'table') {
        const matchedTable = tables.find(t => t.id === objectId);
        if (matchedTable) {
            newRow[key] = isSql ? toPascalCase(matchedTable.name) : matchedTable.name;
        }
    } else if (objectType === 'query') {
        const matchedQuery = queries.find(q => q.id === objectId);
        if (matchedQuery) {
            newRow[key] = isSql ? toPascalCase(matchedQuery.name) : matchedQuery.name;
        }
    } else if (objectType === 'field') {
        let matchedFieldName = '';
        for (const t of tables) {
            const f = t.fields.find(field => field.id === objectId);
            if (f) {
                matchedFieldName = f.name;
                break;
            }
        }
        if (matchedFieldName) {
            newRow[key] = matchedFieldName;
        }
    }
    return newRow;
};

export function buildReactSeedContext(tables: Table[], queries: Query[], relationships: Relationship[]) {
  const getSeededData = (table: Table) => {
    const initialRows = table.data || [];
    const pkField = table.fields.find(f => f.isPrimaryKey)?.name || 'id';
    const camelPk = toCamelCase(pkField);
    const isPermissionsTable = table.name.toLowerCase() === 'sys_permissions';
    return initialRows.map((row, idx) => {
      const mappedRow = isPermissionsTable ? mapPermissionObjectId(row, tables, queries || [], false) : row;
      const newRow: any = { ...mappedRow };
      table.fields.forEach(f => {
        const camelKey = toCamelCase(f.name);
        const pascalKey = toPascalCase(f.name);
        const rowKeys = Object.keys(mappedRow);
        const matchedKey = rowKeys.find(k => k.toLowerCase() === f.name.toLowerCase());
        if (matchedKey !== undefined) {
          newRow[camelKey] = mappedRow[matchedKey];
          newRow[pascalKey] = mappedRow[matchedKey];
          newRow[f.name] = mappedRow[matchedKey];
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
