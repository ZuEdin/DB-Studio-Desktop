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
  const tables: Table[] = [];
  const tableIdMap = new Map<string, string>();

  for (const accTable of metadata.tables) {
    if (accTable.isSystem) continue;

    const tableId = `tbl_${accTable.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36).slice(-4)}`;
    tableIdMap.set(accTable.name, tableId);

    const fields: Field[] = accTable.columns.map((col) => ({
      id: `fld_${col.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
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
        id: `rel_${rel.fromTable}_${rel.toTable}_${Date.now().toString(36)}`,
        fromTableId,
        fromFieldId: fromField.id,
        toTableId,
        toFieldId: toField.id,
        type: '1:N',
        sourceTableId: fromTableId,
        targetTableId: toTableId,
        sourceFieldId: fromField.id,
        targetFieldId: toField.id,
      } as any);
      fromField.isPrimaryKey = true;
    }
  }

  for (const tbl of tables) {
    if (!tbl.fields.some((f) => f.isPrimaryKey) && tbl.fields.length > 0) {
      const lowerTbl = tbl.name.toLowerCase();
      const cand =
        tbl.fields.find((f) => {
          const lower = f.name.toLowerCase();
          return lower === 'id' || lower === `${lowerTbl}id` || lower.endsWith('id') || lower.endsWith('nr');
        }) || tbl.fields[0];
      if (cand) cand.isPrimaryKey = true;
    }
  }

  const queries: Query[] = [];
  if (metadata.queries && metadata.queries.length > 0) {
    for (const q of metadata.queries) {
      const targetTbl = tables[0];
      if (!targetTbl) continue;
      queries.push({
        id: q.id || `qry_${Date.now().toString(36)}`,
        type: 'SELECT',
        name: q.name,
        nodes: [{ id: 'node_1', tableId: targetTbl.id, x: 100, y: 100 }],
        columns: targetTbl.fields.map((f) => ({
          id: `col_${f.id}`,
          tableId: targetTbl.id,
          fieldId: f.id,
          tableName: targetTbl.name,
          fieldName: f.name,
          show: true,
          criteria: [],
        })),
      });
    }
  } else {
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
    metadata.forms && metadata.forms.length > 0
      ? metadata.forms
      : tables.map((t) => ({ id: `frm_${t.name.toLowerCase()}`, name: `Formular ${t.name}`, sourceTable: t.name }));

  formMetaList.forEach((fm, idx) => {
    const tbl =
      tables.find((t) => t.name.toLowerCase() === (fm.sourceTable || '').toLowerCase()) ||
      tables[idx] ||
      tables[0];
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
    metadata.reports && metadata.reports.length > 0
      ? metadata.reports
      : tables.map((t) => ({ id: `rpt_${t.name.toLowerCase()}`, name: `Bericht ${t.name}`, sourceTable: t.name }));

  reportMetaList.forEach((rm, idx) => {
    const tbl = tables.find((t) => t.name === rm.sourceTable) || tables[idx] || tables[0];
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
    case 'BIGINT':
    case 'BOOLEAN':
      return 'INTEGER';
    case 'FLOAT':
    case 'DECIMAL':
      return 'REAL';
    default:
      return 'TEXT';
  }
}

function escapeSqlIdent(name: string): string {
  return `"${String(name).replace(/"/g, '""')}"`;
}

export async function exportAccessToSqliteWasm(metadata: AccessDatabaseMetadata): Promise<Uint8Array> {
  const initializer =
    typeof window !== 'undefined' && (window as any).initSqlJs
      ? (window as any).initSqlJs
      : typeof initSqlJs === 'function'
        ? initSqlJs
        : (initSqlJs as any)?.default;

  if (!initializer) {
    throw new Error('sql.js WASM Initializer ist nicht verfügbar.');
  }

  let SQL: any;
  try {
    SQL = await initializer({
      locateFile: (file: string) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${file}`,
    });
  } catch {
    SQL = await initializer({
      locateFile: (file: string) => `https://sql.js.org/dist/${file}`,
    });
  }

  const db = new SQL.Database();
  const userTables = metadata.tables.filter((t) => !t.isSystem);

  for (const tbl of userTables) {
    const colDefs = tbl.columns.map((c) => {
      const pk = c.isPrimaryKey ? ' PRIMARY KEY' : '';
      return `${escapeSqlIdent(c.name)} ${sqlTypeForSqlite(c.mappedType)}${pk}`;
    });
    if (colDefs.length === 0) continue;
    db.run(`CREATE TABLE IF NOT EXISTS ${escapeSqlIdent(tbl.name)} (${colDefs.join(', ')});`);

    const colNames = tbl.columns.map((c) => escapeSqlIdent(c.name)).join(', ');
    const placeholders = tbl.columns.map(() => '?').join(', ');
    const stmt = db.prepare(`INSERT INTO ${escapeSqlIdent(tbl.name)} (${colNames}) VALUES (${placeholders});`);

    for (const row of tbl.rows) {
      const vals = tbl.columns.map((c) => {
        const v = row[c.name];
        if (v === undefined || v === null) return null;
        if (typeof v === 'boolean') return v ? 1 : 0;
        if (typeof v === 'object') return JSON.stringify(v);
        return v;
      });
      stmt.run(vals);
    }
    stmt.free();
  }

  const binary = db.export();
  db.close();
  return binary;
}
