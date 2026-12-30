import type { Form, Query, Relationship, Report, SelectQuery, Table } from '../types/index';

export function transliterateGerman(input: string): string {
  return String(input || '')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

export const RESERVED_IDENTIFIERS = new Set<string>([
  // SQL reserved keywords
  'select', 'from', 'where', 'order', 'group', 'having', 'limit', 'offset', 'join', 'inner', 'left', 'right',
  'outer', 'on', 'as', 'and', 'or', 'not', 'in', 'is', 'null', 'true', 'false', 'table', 'column', 'index',
  'view', 'trigger', 'create', 'alter', 'drop', 'insert', 'into', 'values', 'update', 'set', 'delete',
  'primary', 'foreign', 'key', 'references', 'constraint', 'check', 'default', 'unique', 'distinct', 'union',
  'case', 'when', 'then', 'else', 'end', 'user', 'role', 'grant', 'revoke', 'begin', 'commit', 'rollback',
  // Programming language keywords (C#, TypeScript, Python, PHP)
  'class', 'interface', 'struct', 'enum', 'namespace', 'function', 'def', 'return', 'import', 'export',
  'public', 'private', 'protected', 'static', 'void', 'const', 'let', 'var', 'new', 'this', 'super',
  'switch', 'break', 'continue', 'for', 'while', 'do', 'try', 'catch', 'finally', 'throw', 'async', 'await',
  'yield', 'lambda', 'pass', 'with', 'global', 'nonlocal', 'typeof', 'instanceof', 'package',
]);

export function isReservedIdentifier(name: string): boolean {
  return RESERVED_IDENTIFIERS.has(String(name || '').trim().toLowerCase());
}

/**
 * Converts arbitrary user input (camelCase, PascalCase, spaces, German umlauts, symbols)
 * into clean, SQL-safe snake_case (e.g. "userId" -> "user_id", "Betrag (€)" -> "betrag").
 * Automatically prefixes leading digits and reserved SQL/programming keywords.
 */
export function toCleanSnakeCase(raw: string, fallbackPrefix = 'col'): string {
  const transliterated = transliterateGerman(raw).trim();
  if (!transliterated) return fallbackPrefix;

  const withWordBoundaries = transliterated
    // Split acronym followed by normal word: HTTPResponse -> HTTP_Response
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    // Split lower/digit followed by upper: userId -> user_Id, address2Line -> address2_Line
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2');

  let cleaned = withWordBoundaries
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!cleaned) return fallbackPrefix;
  if (/^[0-9]/.test(cleaned) || isReservedIdentifier(cleaned)) {
    cleaned = `${fallbackPrefix}_${cleaned}`;
  }
  return cleaned;
}

export function toCleanPascalCase(raw: string): string {
  const snake = toCleanSnakeCase(raw, 'Item');
  return snake
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function toCleanCamelCase(raw: string): string {
  const pascal = toCleanPascalCase(raw);
  if (!pascal) return 'item';
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function normalizeIdentifierForCleanCode(
  raw: string,
  enabled: boolean,
  fallbackPrefix: 'tbl' | 'col' = 'col'
): { name: string; caption?: string; changed: boolean } {
  const trimmed = String(raw || '').trim();
  if (!enabled || !trimmed) {
    return { name: trimmed, changed: false };
  }
  const clean = toCleanSnakeCase(trimmed, fallbackPrefix);
  const changed = clean !== trimmed;
  return {
    name: clean,
    caption: changed ? trimmed : undefined,
    changed,
  };
}

export interface CleanCodeMigrationResult {
  tables: Table[];
  relationships: Relationship[];
  queries: Query[];
  forms: Form[];
  reports: Report[];
  renamedTables: number;
  renamedFields: number;
}

/**
 * Normalizes an entire project's table and field names to clean snake_case while preserving
 * the original human-readable names in `caption` and updating references in relationships,
 * queries, forms, and reports.
 */
export function normalizeProjectToCleanCode(
  tables: Table[],
  relationships: Relationship[],
  queries: Query[],
  forms: Form[],
  reports: Report[]
): CleanCodeMigrationResult {
  let renamedTables = 0;
  let renamedFields = 0;

  const tableNameMap = new Map<string, string>(); // oldLower -> newName
  const fieldNameMapByTableId = new Map<string, Map<string, string>>(); // tableId -> (oldLower -> newName)
  const usedTableNames = new Set<string>();

  const nextTables: Table[] = tables.map((table) => {
    let nextTableName = toCleanSnakeCase(table.name, 'tbl');
    let tSuffix = 2;
    while (usedTableNames.has(nextTableName)) {
      nextTableName = `${toCleanSnakeCase(table.name, 'tbl')}_${tSuffix++}`;
    }
    usedTableNames.add(nextTableName);

    if (nextTableName !== table.name) {
      renamedTables += 1;
    }
    tableNameMap.set(table.name.toLowerCase(), nextTableName);

    const fieldMap = new Map<string, string>();
    const usedFieldNames = new Set<string>();

    const nextFields = (table.fields || []).map((field) => {
      let nextFieldName = toCleanSnakeCase(field.name, 'col');
      let fSuffix = 2;
      while (usedFieldNames.has(nextFieldName)) {
        nextFieldName = `${toCleanSnakeCase(field.name, 'col')}_${fSuffix++}`;
      }
      usedFieldNames.add(nextFieldName);

      const changed = nextFieldName !== field.name;
      if (changed) renamedFields += 1;
      fieldMap.set(field.name.toLowerCase(), nextFieldName);

      return {
        ...field,
        name: nextFieldName,
        caption: field.caption || (changed ? field.name : undefined),
      };
    });

    fieldNameMapByTableId.set(table.id, fieldMap);

    // Remap row keys inside table.data so existing records stay 100% intact
    const nextData = Array.isArray(table.data)
      ? table.data.map((row) => {
          const nextRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            const mapped = fieldMap.get(k.toLowerCase());
            nextRow[mapped || k] = v;
          }
          return nextRow;
        })
      : table.data;

    return {
      ...table,
      name: nextTableName,
      fields: nextFields,
      data: nextData,
    };
  });

  const nextRelationships = relationships.map((rel) => {
    const fromFieldMap = fieldNameMapByTableId.get(rel.fromTableId);
    const toFieldMap = fieldNameMapByTableId.get(rel.toTableId);
    return {
      ...rel,
      fromTable: rel.fromTable ? tableNameMap.get(rel.fromTable.toLowerCase()) || rel.fromTable : rel.fromTable,
      toTable: rel.toTable ? tableNameMap.get(rel.toTable.toLowerCase()) || rel.toTable : rel.toTable,
      fromField: rel.fromField && fromFieldMap ? fromFieldMap.get(rel.fromField.toLowerCase()) || rel.fromField : rel.fromField,
      toField: rel.toField && toFieldMap ? toFieldMap.get(rel.toField.toLowerCase()) || rel.toField : rel.toField,
    };
  });

  const nextQueries = queries.map((q) => {
    if (q.type !== 'SELECT') return q;
    const sq = q as SelectQuery;
    const nextNodes = (sq.nodes || []).map((n) => ({
      ...n,
      tableName: n.tableName ? tableNameMap.get(n.tableName.toLowerCase()) || n.tableName : n.tableName,
    }));
    const nextCols = (sq.columns || []).map((c) => {
      const fMap = c.tableId ? fieldNameMapByTableId.get(c.tableId) : undefined;
      return {
        ...c,
        tableName: c.tableName ? tableNameMap.get(c.tableName.toLowerCase()) || c.tableName : c.tableName,
        fieldName: fMap ? fMap.get(c.fieldName.toLowerCase()) || c.fieldName : c.fieldName,
      };
    });
    return { ...sq, nodes: nextNodes, columns: nextCols };
  });

  const nextForms = forms.map((form) => {
    const fMap = form.sourceType === 'table' ? fieldNameMapByTableId.get(form.sourceId) : undefined;
    if (!fMap) return form;
    const nextFields = (form.fields || []).map((ff: any) => {
      if (!ff?.fieldName) return ff;
      const mapped = fMap.get(String(ff.fieldName).toLowerCase());
      return mapped ? { ...ff, fieldName: mapped } : ff;
    });
    return { ...form, fields: nextFields };
  });

  const nextReports = reports.map((report) => {
    const fMap = report.sourceType === 'table' ? fieldNameMapByTableId.get(report.sourceId) : undefined;
    if (!fMap) return report;
    const nextColumns = report.columns
      ? report.columns.map((col: any) => {
          if (!col?.fieldName) return col;
          const mapped = fMap.get(String(col.fieldName).toLowerCase());
          return mapped ? { ...col, fieldName: mapped } : col;
        })
      : report.columns;
    return { ...report, columns: nextColumns };
  });

  return {
    tables: nextTables,
    relationships: nextRelationships,
    queries: nextQueries,
    forms: nextForms,
    reports: nextReports,
    renamedTables,
    renamedFields,
  };
}
