import type { AccessDatabaseMetadata } from './accessMetadataTypes';

export type Verification = {
  target: 'SQLite' | 'Projekt';
  counts: Record<string, { written: number; reopened: number }>;
};

export function accessReview(meta: AccessDatabaseMetadata, selection: string[], verified?: Verification, failed = false) {
  const selected = new Set(selection);
  const partial = (source?: string) => {
    if (!source || verified?.target === 'SQLite') return 'nicht unterstützt';
    if (!selected.has(source)) return 'Bezugstabelle abgewählt';
    return verified && !failed ? 'teilweise übernommen' : 'manuell prüfen';
  };
  return {
    engine: meta.engineUsed,
    target: verified?.target ?? null,
    status: failed ? 'Fehler' : verified ? 'geprüft' : 'Vorschau',
    warnings: meta.warnings ?? [],
    tables: meta.tables.filter(t => !t.isSystem).map(t => ({
      name: t.name, selected: selected.has(t.name), source: t.rowCount, read: t.rows.length,
      written: verified?.counts[t.name]?.written ?? null, reopened: verified?.counts[t.name]?.reopened ?? null,
      columns: t.columns.map(c => ({ name: c.name, source: c.accessType, target: c.mappedType,
        primaryKey: Boolean(c.isPrimaryKey), autoNumber: Boolean(c.isAutoNumber) })),
    })),
    relationships: meta.relationships.map(r => ({
      name: r.name, fromTable: r.fromTable, fromColumn: r.fromColumn,
      toTable: r.toTable, toColumn: r.toColumn,
      selected: selected.has(r.fromTable) && selected.has(r.toTable),
    })),
    // Exclude SQL literals, control contents, file paths, passwords and row data.
    queries: meta.queries.map(q => ({ name: q.name, sqlAvailable: Boolean(q.sql?.trim()), status: 'manuell prüfen' })),
    forms: meta.forms.map(f => ({ name: f.name, status: partial(f.sourceTable) })),
    reports: meta.reports.map(r => ({ name: r.name, status: partial(r.sourceTable) })),
    macros: 'nicht unterstützt', vba: 'nicht unterstützt',
  };
}
