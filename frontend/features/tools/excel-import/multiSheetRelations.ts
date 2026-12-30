import { toCleanSnakeCase } from '../../../utils/cleanCodeNaming';
import type { Table } from '../../../types/index';

export interface SheetTableCandidate {
  id: string;
  sheetName: string;
  tableName: string;
  fields: {
    id: string;
    name: string;
    type: string;
    isPrimaryKey: boolean;
  }[];
  rows: Record<string, unknown>[];
}

export interface ProposedExcelRelation {
  id: string;
  enabled: boolean;
  fromTableId: string;
  fromTableName: string;
  fromFieldId: string;
  fromFieldName: string;
  toTableId: string;
  toTableName: string;
  toFieldId: string;
  toFieldName: string;
  type: '1:N' | '1:1';
  reason: string;
}

const GENERIC_PK_NAMES = new Set(['id', 'pk', 'uid', 'uuid', 'nr', 'no', 'code', 'key']);

function normalizeStem(raw: string): string {
  const snake = toCleanSnakeCase(raw, 'tbl');
  // Strip common German/English collection suffixes so "kundenliste" matches "kunde_id"
  return snake
    .replace(/_?(liste|stamm|tabelle|daten|table|list|items)$/i, '')
    .replace(/(en|er|es|s)$/i, '');
}

/**
 * Checks if a column name in a child table looks like a foreign key pointing to a target table,
 * while strictly refusing generic PK-to-PK collisions (e.g. tableA.id <-> tableB.id).
 */
export function isForeignKeyMatchForTable(columnName: string, targetTableName: string): boolean {
  const col = toCleanSnakeCase(columnName, 'col');
  if (GENERIC_PK_NAMES.has(col)) return false;

  const targetSnake = toCleanSnakeCase(targetTableName, 'tbl');
  const targetStem = normalizeStem(targetTableName);

  // Explicit FK patterns: <table_or_stem>_id, fk_<table_or_stem>, <table_or_stem>id
  const fkBase = col
    .replace(/^fk_/, '')
    .replace(/_id$/, '')
    .replace(/id$/, '');

  const hasFkMarker = col.endsWith('_id') || col.startsWith('fk_') || (col.endsWith('id') && col.length > 3);
  if (!hasFkMarker || !fkBase || GENERIC_PK_NAMES.has(fkBase)) {
    return false;
  }

  const fkStem = normalizeStem(fkBase);
  if (fkBase === targetSnake || fkStem === targetStem) return true;
  if (targetSnake.startsWith(fkBase) && fkBase.length >= 4) return true;
  if (fkStem.length >= 4 && targetStem.startsWith(fkStem)) return true;
  return false;
}

/**
 * Infers 1:N vs 1:1 cardinality from actual imported rows (defaults to 1:N for FK -> PK).
 */
function inferCardinality(rows: Record<string, unknown>[], fkFieldName: string): '1:N' | '1:1' {
  if (rows.length === 0) return '1:N';
  const seen = new Set<string>();
  for (const r of rows) {
    const raw = r[fkFieldName];
    if (raw == null || String(raw).trim() === '') continue;
    const key = String(raw).trim();
    if (seen.has(key)) return '1:N';
    seen.add(key);
  }
  // Even when a small sample happens to have unique FK values, FK -> PK is almost always 1:N.
  return '1:N';
}

/**
 * Detects clean FK relationships across multiple Excel sheets (and optional existing tables)
 * without creating false PK-to-PK (id <-> id) 1:1 links.
 */
export function detectMultiSheetRelationships(
  incomingSheets: SheetTableCandidate[],
  existingTables: Table[] = []
): ProposedExcelRelation[] {
  const allTargets: {
    id: string;
    name: string;
    pkField: { id: string; name: string };
  }[] = [];

  for (const sheet of incomingSheets) {
    const pk = sheet.fields.find((f) => f.isPrimaryKey) || sheet.fields[0];
    if (pk) {
      allTargets.push({ id: sheet.id, name: sheet.tableName, pkField: { id: pk.id, name: pk.name } });
    }
  }
  for (const tbl of existingTables) {
    const pk = tbl.fields.find((f) => f.isPrimaryKey) || tbl.fields[0];
    if (pk) {
      allTargets.push({ id: tbl.id, name: tbl.name, pkField: { id: pk.id, name: pk.name } });
    }
  }

  const proposals: ProposedExcelRelation[] = [];
  const dedupe = new Set<string>();

  for (const child of incomingSheets) {
    for (const field of child.fields) {
      if (field.isPrimaryKey) continue; // Never link PK <-> PK blindly
      for (const parent of allTargets) {
        if (parent.id === child.id) continue;
        if (!isForeignKeyMatchForTable(field.name, parent.name)) continue;

        const key = `${child.id}:${field.id}->${parent.id}:${parent.pkField.id}`;
        if (dedupe.has(key)) continue;
        dedupe.add(key);

        const relType = inferCardinality(child.rows, field.name);
        proposals.push({
          id: `rel_${child.tableName}_${field.name}_${parent.name}`,
          enabled: true,
          fromTableId: parent.id,
          fromTableName: parent.name,
          fromFieldId: parent.pkField.id,
          fromFieldName: parent.pkField.name,
          toTableId: child.id,
          toTableName: child.tableName,
          toFieldId: field.id,
          toFieldName: field.name,
          type: relType,
          reason: `FK-Spalte „${field.name}“ verweist auf „${parent.name}.${parent.pkField.name}“`,
        });
        break;
      }
    }
  }

  return proposals;
}
