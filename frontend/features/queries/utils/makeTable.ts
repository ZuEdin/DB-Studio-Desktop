import type { MakeTableQuery, ProjectData, Query, Table } from '../../../types';
import { extractQueryParameters } from './queryExecution';

export const modes = {
  create: 'Nur neu anlegen',
  append: 'Daten anhängen',
  replace: 'Daten ersetzen und Struktur behalten',
  recreate: 'Tabelle löschen und neu erstellen'
};

export function prompts(source?: Query) {
  if (!source || !('columns' in source)) return [];
  return [...new Set([...extractQueryParameters(source), ...(source.parameters ?? []).map(p =>
    p.name.startsWith('[') ? p.name : '[' + p.name + ']')])];
}

function references(value: unknown, id: string): boolean {
  if (value === id) return true;
  return !!value && typeof value === 'object' && Object.values(value).some(v => references(v, id));
}

export function planMakeTable(q: MakeTableQuery, project: ProjectData,
  execute: (source: Query, context: Record<string, unknown>) => Record<string, unknown>[],
  parameters: Record<string, string> = {}) {
  const { tables, queries, relationships } = project;
  const target = tables.find(t => t.id === q.targetId);
  const name = q.targetName.trim();
  if (!q.id || !q.targetId || !name || !q.projection.length || !Object.hasOwn(modes, q.mode))
    throw new Error('Ziel, Modus und Spalten prüfen.');
  if (tables.some(t => t.id !== q.targetId && t.name.trim().toLowerCase() === name.toLowerCase()))
    throw new Error('Eine andere Tabelle trägt diesen Namen. Bitte das Ziel ausdrücklich auswählen.');
  if (target && target.name !== name) throw new Error('Zieltabelle wurde umbenannt. Bitte Ziel erneut auswählen.');
  if (target && q.mode === 'create') throw new Error('Die Zieltabelle existiert bereits.');
  if (target && q.mode === 'recreate' && target.createdByQueryId !== q.id)
    throw new Error('Nur die Abfrage, die diese Tabelle erstellt hat, darf sie neu erstellen.');
  if (q.sourceId === q.targetId) throw new Error('Quelle und Ziel müssen verschieden sein.');
  const destructive = !!target && (q.mode === 'replace' || q.mode === 'recreate');
  if (destructive && relationships.some(r => r.fromTableId === q.targetId || r.toTableId === q.targetId))
    throw new Error('Die Zieltabelle wird in Beziehungen verwendet.');
  if (target && q.mode === 'recreate') {
    const dependents = [queries.filter(other => other.id !== q.id), project.forms, project.reports, project.pages,
      project.charts, project.workflows, project.customComponents, project.backendConfig?.navigationConfig,
      tables.filter(t => t !== target).map(t => t.fields)];
    if (references(dependents, target.id)) throw new Error('Andere Projektobjekte verwenden die Zieltabelle.');
  }
  const source = q.sourceType === 'query' ? queries.find(s => s.id === q.sourceId) : undefined;
  const table = q.sourceType === 'table' ? tables.find(t => t.id === q.sourceId) : undefined;
  if (!table && !(source && 'columns' in source)) throw new Error('Datenquelle fehlt.');
  if (source && 'columns' in source) {
    if (!source.nodes.length) throw new Error('Die Quellabfrage hat keine Tabellen.');
    for (const node of source.nodes) {
      const id = node.tableId || node.data?.tableId || node.id;
      const input = tables.find(t => t.id === id);
      if (!input || !input.data) throw new Error('Eine Quelltabelle fehlt oder ist nicht geladen.');
      if (input.id === q.targetId) throw new Error('Die Quellabfrage verwendet das Ziel.');
    }
    if (references(source.columns, q.targetId)) throw new Error('Die Quellabfrage verwendet das Ziel.');
  }
  if (prompts(source).some(key => !parameters[key]?.trim())) throw new Error('Bitte alle Parameter eingeben.');
  const rows = source ? execute(source, { parameters }) : table?.data;
  if (!rows) throw new Error('Quelldaten sind nicht geladen.');
  if (!rows.length && destructive && !q.allowEmpty) throw new Error('Keine Treffer. Die Zieltabelle bleibt unverändert.');
  const names = q.projection.map(f => f.name.toLowerCase());
  if (names.some(n => !n.trim()) || new Set(names).size !== names.length)
    throw new Error('Spaltennamen müssen eindeutig sein.');
  const keepStructure = target && (q.mode === 'append' || q.mode === 'replace');
  if (keepStructure && (target.fields.length !== names.length ||
    q.projection.some(p => !target.fields.some(f => f.name === p.name && f.type === p.type))))
    throw new Error('Die Spalten und Datentypen stimmen nicht mit dem Ziel überein.');
  if (target && !target.data) throw new Error('Zieldaten sind nicht geladen.');
  const fields = keepStructure ? target.fields : q.projection.map(p => ({
    id: crypto.randomUUID(), name: p.name, type: p.type, isPrimaryKey: p.primary
  }));
  const incoming = rows.map(row => Object.fromEntries(q.projection.map(p => {
    if (!Object.hasOwn(row, p.name) || row[p.name] === undefined) throw new Error('Quellspalte fehlt: ' + p.name);
    return [p.name, row[p.name]];
  })));
  const data = q.mode === 'append' ? [...(target?.data ?? []), ...incoming] : incoming;
  const keys = fields.filter(f => f.isPrimaryKey);
  if (keys.length) {
    const seen = new Set<string>();
    for (const row of data) {
      const values = keys.map(k => row[k.name]);
      const key = JSON.stringify(values);
      if (values.some(v => v == null || v === '') || seen.has(key))
        throw new Error('Leerer oder doppelter Primärschlüssel. Bitte Feldauswahl prüfen.');
      seen.add(key);
    }
  }
  const next: Table = keepStructure ? { ...target, data } : {
    id: q.targetId, name, createdByQueryId: q.id, fields, data,
    isTemporary: !!q.tempScope, tempScope: q.tempScope
  };
  return { next, previous: target?.data?.length ?? 0, incoming: incoming.length, destructive };
}
