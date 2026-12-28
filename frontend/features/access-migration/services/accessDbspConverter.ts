import { checkSelection } from './accessValidation';
import initSqlJs from 'sql.js';
import { Table, Field, Relationship } from '../../../types';
import { Query } from '../../../types/query';
import { Form, FormElement, LookupConfig, Subform } from '../../../types/form';
import { Report } from '../../../types/report';
import { AccessDatabaseMetadata, AccessFormControl, AccessFormMetadata, AccessQueryMetadata } from './accessMetadataTypes';

function stripAccessBrackets(raw: string): string {
  return raw.trim().replace(/^\[|\]$/g, '').replace(/^`|`$/g, '').replace(/^"|"$/g, '').trim();
}

export function extractTableNameFromSql(sql?: string): string | null {
  if (!sql) return null;
  const trimmed = sql.trim();
  if (!trimmed) return null;
  if (!/\bSELECT\b/i.test(trimmed)) {
    return stripAccessBrackets(trimmed);
  }
  const fromMatch = trimmed.match(
    /\bFROM\s+(?:\(\s*)*(?:\[([^\]]+)\]|`([^`]+)`|"([^"]+)"|([A-Za-z0-9_äöüÄÖÜß]+))/i
  );
  if (!fromMatch) return null;
  return (fromMatch[1] || fromMatch[2] || fromMatch[3] || fromMatch[4] || '').trim() || null;
}

function extractSelectColumnsFromSql(sql?: string): string[] {
  if (!sql || !/\bSELECT\b/i.test(sql)) return [];
  const m = sql.match(/\bSELECT\s+(?:DISTINCT\s+)?(?:TOP\s+\d+\s+)?([\s\S]+?)\s+\bFROM\b/i);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((part) => {
      const noAlias = part.trim().split(/\s+AS\s+/i)[0].trim();
      const dotIdx = noAlias.lastIndexOf('.');
      const colPart = dotIdx >= 0 ? noAlias.slice(dotIdx + 1) : noAlias;
      return stripAccessBrackets(colPart);
    })
    .filter((c) => c && c !== '*');
}

function resolveLookupConfig(ctrl: AccessFormControl, tables: Table[]): LookupConfig | undefined {
  if (!ctrl.rowSource) return undefined;
  const rawRowSource = ctrl.rowSource.trim();
  if (!rawRowSource || ctrl.rowSourceType?.toLowerCase() === 'value list') return undefined;

  const targetName = extractTableNameFromSql(rawRowSource);
  if (!targetName) return undefined;
  const lookupTbl = tables.find((t) => t.name.toLowerCase() === targetName.toLowerCase());
  if (!lookupTbl || lookupTbl.fields.length === 0) return undefined;

  const sqlCols = extractSelectColumnsFromSql(rawRowSource);
  const boundIdx = Math.max(0, (ctrl.boundColumn || 1) - 1);

  let valueField =
    (sqlCols[boundIdx]
      ? lookupTbl.fields.find((f) => f.name.toLowerCase() === sqlCols[boundIdx].toLowerCase())
      : undefined) ||
    lookupTbl.fields.find((f) => f.isPrimaryKey) ||
    lookupTbl.fields[0];

  const labelFieldCandidates = sqlCols
    .filter((_, idx) => idx !== boundIdx)
    .map((colName) => lookupTbl.fields.find((f) => f.name.toLowerCase() === colName.toLowerCase()))
    .filter((f): f is Field => Boolean(f));

  if (labelFieldCandidates.length === 0) {
    const fallbackLabel =
      lookupTbl.fields.find((f) => f.id !== valueField.id && !f.isPrimaryKey) || valueField;
    labelFieldCandidates.push(fallbackLabel);
  }

  return {
    tableId: lookupTbl.id,
    valueFieldId: valueField.id,
    labelFields: labelFieldCandidates.map((f) => f.id),
  };
}

function resolveFormSource(
  recordSource: string | undefined,
  tables: Table[],
  queries: Query[],
  rawAccessQueries: AccessQueryMetadata[]
): {
  sourceType: 'table' | 'query';
  sourceId: string;
  baseTable?: Table;
  unbound?: boolean;
} | null {
  const cleaned = recordSource ? stripAccessBrackets(recordSource) : '';
  if (!cleaned) {
    return {
      sourceType: 'table',
      sourceId: tables[0]?.id || '',
      baseTable: undefined,
      unbound: true,
    };
  }

  // 1. Direct table match
  const directTbl = tables.find((t) => t.name.toLowerCase() === cleaned.toLowerCase());
  if (directTbl) {
    return { sourceType: 'table', sourceId: directTbl.id, baseTable: directTbl };
  }

  // 2. Match against imported DBSP query or raw Access query metadata
  const dbspQry = queries.find((q) => q.name.toLowerCase() === cleaned.toLowerCase());
  const rawQry = rawAccessQueries.find((q) => q.name.toLowerCase() === cleaned.toLowerCase());
  if (dbspQry || rawQry) {
    const sqlTableName = extractTableNameFromSql(rawQry?.sql);
    const baseTable = sqlTableName
      ? tables.find((t) => t.name.toLowerCase() === sqlTableName.toLowerCase())
      : dbspQry && 'nodes' in dbspQry && dbspQry.nodes?.[0]
        ? tables.find((t) => t.id === dbspQry.nodes[0].tableId)
        : undefined;
    if (dbspQry) {
      return { sourceType: 'query', sourceId: dbspQry.id, baseTable };
    }
    if (baseTable) {
      return { sourceType: 'table', sourceId: baseTable.id, baseTable };
    }
  }

  // 3. Inline SQL RecordSource: SELECT ... FROM [TableName]
  const sqlTableName = extractTableNameFromSql(recordSource);
  if (sqlTableName) {
    const sqlTbl = tables.find((t) => t.name.toLowerCase() === sqlTableName.toLowerCase());
    if (sqlTbl) {
      return { sourceType: 'table', sourceId: sqlTbl.id, baseTable: sqlTbl };
    }
  }

  return null;
}

export function convertAccessMetadataToDBSP(metadata: AccessDatabaseMetadata): {
  tables: Table[];
  relationships: Relationship[];
  queries: Query[];
  forms: Form[];
  reports: Report[];
} {
  checkSelection(metadata);
  const tables: Table[] = [];
  const tableIdMap = new Map<string, string>();

  for (const accTable of metadata.tables) {
    if (accTable.isSystem) continue;

    const tableId = crypto.randomUUID();
    tableIdMap.set(accTable.name, tableId);

    const fields: Field[] = accTable.columns.map((col) => ({
      id: crypto.randomUUID(),
      name: col.name,
      type: col.mappedType as any,
      isPrimaryKey: Boolean(col.isPrimaryKey),
      allowNull: col.isNullable !== false,
      isAutoIncrement: Boolean(col.isAutoNumber),
      length: col.size,
    }));

    tables.push({
      id: tableId,
      name: accTable.name,
      fields,
      data: accTable.rows,
    });
  }

  const relationships: Relationship[] = [];
  for (const rel of metadata.relationships) {
    const fromTableId = tableIdMap.get(rel.fromTable);
    const toTableId = tableIdMap.get(rel.toTable);
    if (!fromTableId || !toTableId) continue;

    const fromTbl = tables.find((t) => t.id === fromTableId);
    const toTbl = tables.find((t) => t.id === toTableId);
    const fromField = fromTbl?.fields.find((f) => f.name.toLowerCase() === rel.fromColumn.toLowerCase());
    const toField = toTbl?.fields.find((f) => f.name.toLowerCase() === rel.toColumn.toLowerCase());

    if (fromField && toField) {
      relationships.push({
        id: crypto.randomUUID(),
        fromTableId,
        fromFieldId: fromField.id,
        toTableId,
        toFieldId: toField.id,
        type: '1:N',
        referentialIntegrity: true,
        onDelete: rel.cascadeDelete ? 'CASCADE' : 'NO ACTION',
        onUpdate: rel.cascadeUpdate ? 'CASCADE' : 'NO ACTION',
        sourceTableId: fromTableId,
        targetTableId: toTableId,
        sourceFieldId: fromField.id,
        targetFieldId: toField.id,
      } as any);
    }
  }

  // Access SQL cannot in general be expressed by the visual query builder.
  // The dialog displays the original SQL separately. Helpers are only for synthetic templates.
  const queries: Query[] = [];
  if (!metadata.engineUsed && !metadata.queries?.length) {
    tables.forEach((tbl, idx) => {
      queries.push({
        id: `qry_${tbl.name.toLowerCase()}_${idx}`,
        type: 'SELECT',
        name: `Abfrage: ${tbl.name}`,
        nodes: [{ id: 'node_1', tableId: tbl.id, x: 100, y: 100 }],
        columns: tbl.fields.map((f) => ({
          id: `col_${f.id}`,
          tableId: tbl.id,
          fieldId: f.id,
          tableName: tbl.name,
          fieldName: f.name,
          show: true,
          criteria: [],
        })),
      });
    });
  }

  const forms: Form[] = [];
  const formMetaList: AccessFormMetadata[] =
    metadata.engineUsed || metadata.forms?.length
      ? metadata.forms ?? []
      : tables.map((t) => ({ id: `frm_${t.name.toLowerCase()}`, name: `Formular ${t.name}`, sourceTable: t.name }));

  // Pass 1: Resolve sources and pre-register form IDs so SubForm controls can link cleanly
  const resolvedForms = formMetaList
    .map((fm) => {
      const resolved = resolveFormSource(fm.sourceTable, tables, queries, metadata.queries || []);
      if (!resolved) return null;
      // Skip unbound forms only if they have no controls at all
      if (resolved.unbound && (!fm.controls || fm.controls.length === 0)) return null;
      const formId = fm.id || `frm_${resolved.baseTable?.id || fm.name.replace(/[^a-zA-Z0-9]/g, '_')}`;
      return { fm, resolved, formId };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  const formLookupByName = new Map<string, { formId: string; baseTable?: Table }>();
  for (const entry of resolvedForms) {
    formLookupByName.set(entry.fm.name.toLowerCase(), {
      formId: entry.formId,
      baseTable: entry.resolved.baseTable,
    });
  }

  const mapControlToElement = (
    c: AccessFormControl,
    cIdx: number,
    baseTable?: Table
  ): FormElement | null => {
    const labelText = c.attachedLabel || c.caption || c.controlSource || c.name;

    if (c.controlType === 100) {
      return {
        id: `elem_lbl_${cIdx}_${c.name}`,
        type: 'label',
        label: c.caption || c.name,
        width: c.width > 320 ? 'full' : '1/2',
      };
    }
    if (c.controlType === 104) {
      return {
        id: `elem_btn_${cIdx}_${c.name}`,
        type: 'button',
        label: c.caption || c.name,
        width: '1/3',
      };
    }
    if (c.controlType === 112) {
      const rawChildName = (c.sourceObject || '').replace(/^Form\./i, '').trim();
      const childEntry = formLookupByName.get(rawChildName.toLowerCase());
      const masterFieldName = (c.linkMasterFields || '').split(';')[0]?.trim();
      const childFieldName = (c.linkChildFields || '').split(';')[0]?.trim();
      const masterField = masterFieldName
        ? baseTable?.fields.find((f) => f.name.toLowerCase() === masterFieldName.toLowerCase())
        : undefined;
      const childField = childFieldName
        ? childEntry?.baseTable?.fields.find((f) => f.name.toLowerCase() === childFieldName.toLowerCase())
        : undefined;

      const subformConfig: Subform | undefined = childEntry
        ? {
            formId: childEntry.formId,
            masterLinkFieldId: masterField?.id || '',
            childLinkFieldId: childField?.id || '',
            canAdd: true,
            canEdit: true,
            canDelete: true,
          }
        : undefined;

      return {
        id: `elem_sub_${cIdx}_${c.name}`,
        type: 'subform',
        label: labelText || rawChildName || c.name,
        width: 'full',
        ...(subformConfig ? { subform: subformConfig } : {}),
      };
    }
    if (c.controlType === 107) {
      return {
        id: `elem_grp_${cIdx}_${c.name}`,
        type: 'container',
        label: labelText,
        width: 'full',
        children: [],
      };
    }
    if ([106, 109, 110, 111].includes(c.controlType)) {
      const cleanControlSource = c.controlSource ? stripAccessBrackets(c.controlSource) : undefined;
      const matchedField = cleanControlSource
        ? baseTable?.fields.find((f) => f.name.toLowerCase() === cleanControlSource.toLowerCase())
        : undefined;
      const lookup =
        c.controlType === 111 || c.controlType === 110 ? resolveLookupConfig(c, tables) : undefined;

      return {
        id: `elem_${matchedField?.id || c.name}_${cIdx}`,
        type: 'field',
        fieldId: matchedField?.id,
        label: labelText,
        width: c.width > 320 ? 'full' : '1/2',
        widgetType:
          c.controlType === 106
            ? 'checkbox'
            : c.controlType === 111 || c.controlType === 110
              ? 'select'
              : c.height > 38
                ? 'textarea'
                : matchedField?.type === 'DATETIME' || matchedField?.type === 'DATE'
                  ? 'date'
                  : matchedField?.type === 'TIME'
                    ? 'time'
                    : matchedField?.type === 'DECIMAL'
                      ? 'currency'
                      : 'text',
        ...(lookup ? { lookup } : {}),
      };
    }
    return null;
  };

  // Pass 2: Build clean, reading-order sorted native FormElements (no duplicate static HTML block)
  for (const { fm, resolved, formId } of resolvedForms) {
    const tbl = resolved.baseTable;
    let formElements: FormElement[] = [];

    if (fm.controls && fm.controls.length > 0) {
      const sortedControls = [...fm.controls].sort((a, b) => {
        const rowDiff = Math.floor((a.y || 0) / 24) - Math.floor((b.y || 0) / 24);
        return rowDiff !== 0 ? rowDiff : (a.x || 0) - (b.x || 0);
      });

      const tabControls = sortedControls.filter((c) => c.controlType === 123);
      const tabPageNames = new Set(
        tabControls.flatMap((tc) => (tc.pageCaptions || []).map((p) => p.toLowerCase()))
      );

      sortedControls.forEach((c, cIdx) => {
        if (c.controlType === 123) {
          const pages = (c.pageCaptions && c.pageCaptions.length > 0 ? c.pageCaptions : ['Allgemein']).map(
            (pageCaption, pIdx) => {
              const pageChildren = sortedControls
                .filter((child) => child.parentName?.toLowerCase() === pageCaption.toLowerCase())
                .map((child, chIdx) => mapControlToElement(child, cIdx * 100 + pIdx * 20 + chIdx, tbl))
                .filter((el): el is FormElement => Boolean(el));
              return {
                id: `elem_tabpage_${cIdx}_${pIdx}`,
                type: 'tab_page' as const,
                label: pageCaption,
                width: 'full' as const,
                children: pageChildren,
              };
            }
          );
          formElements.push({
            id: `elem_tabs_${cIdx}_${c.name}`,
            type: 'tabs',
            label: c.caption || c.name,
            width: 'full',
            children: pages,
          });
          return;
        }

        // Skip controls already placed inside a TabControl page
        if (c.parentName && tabPageNames.has(c.parentName.toLowerCase())) {
          return;
        }

        const mapped = mapControlToElement(c, cIdx, tbl);
        if (mapped) formElements.push(mapped);
      });
    } else if (tbl) {
      formElements = tbl.fields.map((f) => ({
        id: `elem_${f.id}`,
        type: 'field',
        fieldId: f.id,
        label: f.name,
        width: '1/2',
        widgetType:
          f.type === 'BOOLEAN'
            ? 'checkbox'
            : f.type === 'DATETIME' || f.type === 'DATE'
              ? 'date'
              : f.type === 'TIME'
                ? 'time'
                : f.type === 'DECIMAL'
                  ? 'currency'
                  : 'text',
      }));
    }

    forms.push({
      id: formId,
      name: fm.name,
      sourceType: resolved.sourceType,
      sourceId: resolved.sourceId,
      fields: tbl ? tbl.fields.map((f) => ({ fieldId: f.id, label: f.name })) : [],
      layout: {
        id: `container_${formId}`,
        type: 'container',
        label: fm.caption || tbl?.name || fm.name,
        className: 'grid grid-cols-12 gap-4 p-4 bg-white dark:bg-slate-900 rounded-lg shadow-sm',
        children: formElements,
      },
    } as Form);
  }

  const reports: Report[] = [];
  const reportMetaList =
    metadata.engineUsed || metadata.reports?.length
      ? metadata.reports ?? []
      : tables.map((t) => ({ id: `rpt_${t.name.toLowerCase()}`, name: `Bericht ${t.name}`, sourceTable: t.name }));

  reportMetaList.forEach((rm) => {
    const tbl = tables.find((t) => t.name === rm.sourceTable);
    if (!tbl) return;
    reports.push({
      id: rm.id || `rpt_${tbl.id}`,
      name: rm.name,
      sourceType: 'table',
      sourceId: tbl.id,
      columns: tbl.fields.map((f, i) => ({ fieldId: f.id, label: f.name, visible: true, order: i })),
      summaries: [],
      settings: {
        orientation: 'portrait',
        pageSize: 'A4',
        showReportHeader: true,
        showReportFooter: true,
        showPageFooter: true,
        zebraStriping: true,
        subtitle: `Access Migration Bericht - ${tbl.name}`,
      },
    });
  });

  return { tables, relationships, queries, forms, reports };
}

function sqlTypeForSqlite(mappedType: string): string {
  switch (mappedType) {
    case 'INTEGER':
    case 'INT':
    case 'BOOLEAN':
      return 'INTEGER';
    case 'FLOAT':
      return 'REAL';
    // Avoid SQLite numeric affinity rounding exact decimal and 64-bit values.
    case 'DECIMAL':
    case 'BIGINT':
    default:
      return 'TEXT';
  }
}

function escapeSqlIdent(name: string): string {
  return `"${String(name).replace(/"/g, '""')}"`;
}

export async function exportAccessToSqliteWasm(
  metadata: AccessDatabaseMetadata,
  onVerified?: (counts: Record<string, { written: number; reopened: number }>) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  checkSelection(metadata);
  const SQL = await initSqlJs({ locateFile: (file: string) => typeof window === 'undefined'
    ? process.cwd() + '/public/sqljs/' + file : '/sqljs/' + file });
  const tables = metadata.tables.filter(t => !t.isSystem);
  const selected = new Set(tables.map(t => t.name));
  const links = metadata.relationships.filter(r => selected.has(r.fromTable) && selected.has(r.toTable));
  const counts: Record<string, { written: number; reopened: number }> = Object.create(null);
  const db = new SQL.Database();
  let bytes: Uint8Array;
  try {
    db.run('BEGIN');
    let lastYield = performance.now();
    for (const t of tables) {
      signal?.throwIfAborted();
      const name = escapeSqlIdent(t.name);
      const defs = t.columns.map(c => {
        const referenced = links.some(r => r.fromTable === t.name && r.fromColumn === c.name);
        const key = c.isPrimaryKey ? ' PRIMARY KEY' : referenced ? ' UNIQUE' : '';
        return escapeSqlIdent(c.name) + ' ' + sqlTypeForSqlite(c.mappedType) + key;
      });
      for (const r of links.filter(r => r.toTable === t.name)) {
        defs.push('FOREIGN KEY (' + escapeSqlIdent(r.toColumn) + ') REFERENCES ' +
          escapeSqlIdent(r.fromTable) + '(' + escapeSqlIdent(r.fromColumn) + ')' +
          (r.cascadeDelete ? ' ON DELETE CASCADE' : '') + (r.cascadeUpdate ? ' ON UPDATE CASCADE' : ''));
      }
      db.run('CREATE TABLE ' + name + ' (' + defs.join(', ') + ')');
      const stmt = db.prepare('INSERT INTO ' + name + ' VALUES (' + t.columns.map(() => '?').join(',') + ')');
      try {
        const values = new Array(t.columns.length);
        for (const [i,row] of t.rows.entries()) {
          if (i % 256 === 0 && performance.now() - lastYield > 16) {
            await new Promise(resolve => setTimeout(resolve, 0));
            signal?.throwIfAborted();
            lastYield = performance.now();
          }
          for (let j = 0; j < values.length; j++) {
            const v = row[t.columns[j].name];
            values[j] = v === null ? null : typeof v === 'boolean' ? Number(v) :
              typeof v === 'object' ? JSON.stringify(v) : v;
          }
          stmt.run(values);
        }
      } finally { stmt.free(); }
      counts[t.name] = { written: db.exec('SELECT COUNT(*) FROM ' + name)[0].values[0][0], reopened: 0 };
    }
    db.run('COMMIT');
    bytes = db.export();
  } finally { db.close(); }

  const check = new SQL.Database(bytes);
  try {
    if (check.exec('PRAGMA foreign_key_check').length) throw new Error('SQLite: Ungültige Fremdschlüssel.');
    for (const t of tables) {
      const item = counts[t.name];
      item.reopened = check.exec('SELECT COUNT(*) FROM ' + escapeSqlIdent(t.name))[0].values[0][0];
      if (item.written !== t.rowCount || item.reopened !== t.rowCount) {
        throw new Error(`${t.name}: Soll ${t.rowCount}, geschrieben ${item.written}, erneut gelesen ${item.reopened}`);
      }
    }
  } finally { check.close(); }
  onVerified?.(counts);
  return bytes;
}
