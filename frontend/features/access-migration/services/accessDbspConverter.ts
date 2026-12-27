import { checkSelection } from './accessValidation';
import initSqlJs from 'sql.js';
import { Table, Field, Relationship } from '../../../types';
import { Query } from '../../../types/query';
import { Form, FormElement } from '../../../types/form';
import { Report } from '../../../types/report';
import { AccessDatabaseMetadata } from './accessMetadataTypes';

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
  const formMetaList =
    metadata.engineUsed || metadata.forms?.length
      ? metadata.forms ?? []
      : tables.map((t) => ({ id: `frm_${t.name.toLowerCase()}`, name: `Formular ${t.name}`, sourceTable: t.name }));

  formMetaList.forEach((fm) => {
    const tbl =
      tables.find((t) => t.name.toLowerCase() === (fm.sourceTable || '').toLowerCase());
    if (!tbl) return;

    const formElements: FormElement[] =
      fm.controls && fm.controls.length > 0
        ? fm.controls
            .filter((c) => [100, 104, 106, 109, 110, 111].includes(c.controlType))
            .map((c, cIdx) => {
              const matchedField = c.controlSource
                ? tbl.fields.find(
                    (f) => f.name.toLowerCase() === c.controlSource!.toLowerCase()
                  )
                : undefined;

              if (c.controlType === 100) {
                return {
                  id: `elem_lbl_${cIdx}_${c.name}`,
                  type: 'label',
                  label: c.caption || c.name,
                  width: c.width > 320 ? 'full' : '1/2',
                } as FormElement;
              }
              if (c.controlType === 104) {
                return {
                  id: `elem_btn_${cIdx}_${c.name}`,
                  type: 'button',
                  label: c.caption || c.name,
                  width: '1/3',
                } as FormElement;
              }
              return {
                id: `elem_${matchedField?.id || c.name}_${cIdx}`,
                type: 'field',
                fieldId: matchedField?.id,
                label: c.caption || c.controlSource || c.name,
                width: c.width > 320 ? 'full' : '1/2',
                widgetType:
                  c.controlType === 106
                    ? 'checkbox'
                    : c.controlType === 111 || c.controlType === 110
                      ? 'select'
                      : c.height > 38
                        ? 'textarea'
                        : matchedField?.type === 'DATETIME'
                          ? 'date'
                          : matchedField?.type === 'DECIMAL'
                            ? 'currency'
                            : 'text',
              } as FormElement;
            })
        : tbl.fields.map((f) => ({
            id: `elem_${f.id}`,
            type: 'field',
            fieldId: f.id,
            label: f.name,
            width: '1/2',
            widgetType:
              f.type === 'BOOLEAN'
                ? 'checkbox'
                : f.type === 'DATETIME'
                  ? 'date'
                  : f.type === 'DECIMAL'
                    ? 'currency'
                    : 'text',
          }));

    if (fm.html) {
      formElements.unshift({
        id: `elem_html_${fm.id}`,
        type: 'html',
        label: fm.caption || fm.name,
        content: fm.html,
        width: 'full',
      } as unknown as FormElement);
    }

    forms.push({
      id: fm.id || `frm_${tbl.id}`,
      name: fm.name,
      sourceType: 'table',
      sourceId: tbl.id,
      fields: tbl.fields.map((f) => ({ fieldId: f.id, label: f.name })),
      layout: {
        id: `container_${tbl.id}`,
        type: 'container',
        label: fm.caption || tbl.name,
        className: 'grid grid-cols-12 gap-4 p-4 bg-white dark:bg-slate-900 rounded-lg shadow-sm',
        children: formElements,
      },
      ...(fm.html ? { customHtml: fm.html } : {}),
    } as Form);
  });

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
