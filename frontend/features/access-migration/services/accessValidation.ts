import type { AccessDatabaseMetadata, AccessTableDefinition } from './accessMetadataTypes';

export function checkCatalog(meta: Pick<AccessDatabaseMetadata, 'tables'> & {tableCount?: number}) {
  if (!Array.isArray(meta?.tables)) throw new Error('Tabellenliste fehlt.');
  const tables = meta.tables.filter(t => !t.isSystem);
  if (meta.tableCount !== undefined && tables.length !== meta.tableCount) {
    throw new Error(`Tabellen: Soll ${meta.tableCount}, Ist ${tables.length}`);
  }
  const names = new Set<string>();
  for (const t of tables) {
    if (!t.name || names.has(t.name.toLowerCase())) throw new Error(`Tabellenname fehlt oder doppelt: ${t.name}`);
    names.add(t.name.toLowerCase());
    if (!t.columns?.length) throw new Error(`Tabelle „${t.name}“: Spalten fehlen.`);
    if (!Number.isSafeInteger(t.rowCount) || !Array.isArray(t.rows) || t.rows.length !== t.rowCount) {
      throw new Error(`Tabelle „${t.name}“ unvollständig: Soll ${t.rowCount}, Ist ${t.rows?.length ?? 'unbekannt'}`);
    }
  }
}

function keyIndex(table: AccessTableDefinition, field: string, primary: boolean) {
  const values = new Set<unknown>();
  for (const [index, row] of table.rows.entries()) {
    const value = row[field];
    if (value == null && !primary) continue;
    if (value == null || values.has(value)) {
      throw new Error(`${table.name}.${field}, Zeile ${index+1}: Schlüssel fehlt oder ist doppelt.`);
    }
    values.add(value);
  }
  return values;
}

// Validate only selected tables. Never promote an inferred key to a primary key.
export function checkSelection(meta: AccessDatabaseMetadata) {
  checkCatalog({ tables: meta.tables });
  const tables = new Map<string, AccessTableDefinition>();
  const indices = new Map<string, Set<unknown>>();
  for (const t of meta.tables) {
    if (t.isSystem) continue;
    tables.set(t.name, t);
    const keys = t.columns.filter(c => c.isPrimaryKey);
    if (keys.length > 1) throw new Error(`${t.name}: Zusammengesetzter Primärschlüssel wird nicht unterstützt.`);
    if (keys.length) indices.set(t.name+'\0'+keys[0].name, keyIndex(t, keys[0].name, true));
    for (const [i,row] of t.rows.entries()) {
      for (const c of t.columns) {
        const value = row?.[c.name];
        if (value === undefined || (typeof value === 'number' && (!Number.isFinite(value) ||
            (Number.isInteger(value) && !Number.isSafeInteger(value)) || c.mappedType === 'DECIMAL' && !Number.isInteger(value)))) {
          throw new Error(`${t.name}.${c.name}, Zeile ${i+1}: Wert nicht verlustfrei darstellbar.`);
        }
      }
    }
  }
  if (!tables.size) throw new Error('Keine Benutzertabelle ausgewählt.');
  const seen = new Set<string>();
  for (const r of meta.relationships) {
    const parent = tables.get(r.fromTable), child = tables.get(r.toTable);
    if (!parent || !child) continue;
    if (seen.has(r.name)) throw new Error(`${r.name}: Zusammengesetzte Beziehung wird nicht unterstützt.`);
    seen.add(r.name);
    if (!parent.columns.some(c => c.name === r.fromColumn) || !child.columns.some(c => c.name === r.toColumn)) {
      throw new Error(`${r.name}: Bezugsspalte fehlt.`);
    }
    const key = parent.name+'\0'+r.fromColumn;
    const values = indices.get(key) ?? keyIndex(parent, r.fromColumn, false);
    indices.set(key, values);
    for (const [i,row] of child.rows.entries()) {
      const value = row[r.toColumn];
      if (value != null && !values.has(value)) throw new Error(`${child.name}.${r.toColumn}, Zeile ${i+1}: Bezug zu ${parent.name} fehlt.`);
    }
  }
}
