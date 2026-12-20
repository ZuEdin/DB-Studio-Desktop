import { Relationship, Table } from '../../../types/index';

export const parseCsvRowsForTable = (text: string, table: Table, rawData: Record<string, any>[]): Record<string, any>[] => {
  const lines = text.split('\n');
  if (lines.length === 0) return [];
  const csvHeaders = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  const autoIncFields = table.fields.filter((f) => f.isAutoIncrement && f.type === 'INTEGER');
  const nextAutoIncValues: Record<string, number> = {};

  autoIncFields.forEach((f) => {
    const maxVal = rawData.reduce((max, row) => {
      const val = parseInt(row[f.name], 10);
      return !isNaN(val) && val > max ? val : max;
    }, 0);
    nextAutoIncValues[f.name] = maxVal + 1;
  });

  const newRows: Record<string, any>[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const values = lines[i].split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    if (values.length === csvHeaders.length) {
      const row: Record<string, any> = {};
      table.fields.forEach((field) => {
        const index = csvHeaders.findIndex((h) => h.toLowerCase() === field.name.toLowerCase());
        row[field.name] = index !== -1 ? values[index] : '';
      });
      autoIncFields.forEach((f) => {
        if (!row[f.name]) {
          row[f.name] = nextAutoIncValues[f.name];
          nextAutoIncValues[f.name]++;
        }
      });
      newRows.push(row);
    }
  }
  return newRows;
};

export const executeCascadeDeleteOnTables = (
  table: Table,
  allTables: Table[],
  relationships: Relationship[],
  rawData: Record<string, any>[],
  recordForDelete: Record<string, any>,
  mode: 'cascade' | 'set_null' | 'restrict',
  updateTable: (table: Table) => void,
  onTableChange: (table: Table) => void
): { blocked: boolean; childRowsAffected: number; childTablesUpdated: number } => {
  const rels = relationships.filter((r) => r.fromTableId === table.id);

  if (mode === 'restrict') {
    const hasDeps = rels.some((rel) => {
      const parentField = table.fields.find((f) => f.id === rel.fromFieldId);
      const childTable = allTables.find((t) => t.id === rel.toTableId);
      const childField = childTable?.fields.find((f) => f.id === rel.toFieldId);
      const parentVal = parentField ? recordForDelete[parentField.name] : null;
      if (!childTable || !childField || parentVal === undefined || parentVal === null) return false;
      return (childTable.data || []).some((cRow) => String(cRow[childField.name]) === String(parentVal));
    });

    if (hasDeps) {
      return { blocked: true, childRowsAffected: 0, childTablesUpdated: 0 };
    }
  }

  let childTablesUpdated = 0;
  let childRowsAffected = 0;

  rels.forEach((rel) => {
    const parentField = table.fields.find((f) => f.id === rel.fromFieldId);
    const childTable = allTables.find((t) => t.id === rel.toTableId);
    const childField = childTable?.fields.find((f) => f.id === rel.toFieldId);
    const parentVal = parentField ? recordForDelete[parentField.name] : null;

    if (childTable && childField && parentVal !== undefined && parentVal !== null) {
      if (mode === 'cascade') {
        const oldLen = childTable.data?.length || 0;
        const newChildData = (childTable.data || []).filter(
          (cRow) => String(cRow[childField.name]) !== String(parentVal)
        );
        const removed = oldLen - newChildData.length;
        if (removed > 0) {
          childTablesUpdated++;
          childRowsAffected += removed;
          updateTable({ ...childTable, data: newChildData });
        }
      } else if (mode === 'set_null') {
        let updatedCount = 0;
        const newChildData = (childTable.data || []).map((cRow) => {
          if (String(cRow[childField.name]) === String(parentVal)) {
            updatedCount++;
            return { ...cRow, [childField.name]: '' };
          }
          return cRow;
        });
        if (updatedCount > 0) {
          childTablesUpdated++;
          childRowsAffected += updatedCount;
          updateTable({ ...childTable, data: newChildData });
        }
      }
    }
  });

  onTableChange({ ...table, data: rawData.filter((r) => r !== recordForDelete) });
  return { blocked: false, childRowsAffected, childTablesUpdated };
};
