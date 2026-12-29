import { expect, it, vi } from 'vitest';
import type { MakeTableQuery, Table, ProjectData, SelectQuery } from '../types';
import { planMakeTable } from '../features/queries/utils/makeTable';
import { projectSnapshot, useProjectStore } from '../stores/useProjectStore';
import { executeSelectQuery } from '../features/queries/utils/queryExecution';

const source: Table = {
  id: 'src', name: 'Quelle', fields: [{ id: 'f', name: 'Nummer', type: 'INTEGER', isPrimaryKey: true }],
  data: [{ Nummer: 2 }, { Nummer: 3 }]
};
const query: MakeTableQuery = {
  id: 'make', name: 'Archivieren', type: 'MAKE_TABLE', sourceType: 'table', sourceId: source.id,
  mode: 'recreate', targetName: 'Archiv', targetId: 'target',
  projection: [{ name: 'Nummer', type: 'INTEGER', primary: true }]
};
const target: Table = { ...source, name: query.targetName, id: query.targetId, createdByQueryId: query.id, data: [{ Nummer: 1 }] };
const project: ProjectData = { ...useProjectStore.getInitialState(), tables: [source, target], queries: [query] };
const run = (options: Partial<MakeTableQuery>, data: Partial<ProjectData> = {}) =>
  planMakeTable({ ...query, ...options }, { ...project, ...data }, vi.fn());

it('erstellt ein Ziel mit stabiler Herkunft und schützt vorhandene Tabellen', () => {
  const first = run({ mode: 'create' }, { tables: [source] });
  expect(first.next.createdByQueryId).toBe(query.id);
  expect(first.next.data).toEqual(source.data);
  expect(() => run({ mode: 'create' })).toThrow(/existiert/);
  expect(() => run({ id: 'Kopie' })).toThrow(/selbst|Nur die Abfrage/);
  expect(() => run({ targetId: 'anderes-ziel' })).toThrow(/Namen/);
  expect(() => run({ sourceId: target.id })).toThrow(/verschieden/);
});

it('behält beim Anfügen und Ersetzen das Schema und baut es nur beim Neuerstellen um', () => {
  const appended = run({ mode: 'append' });
  expect(appended.next.data).toEqual([{ Nummer: 1 }, { Nummer: 2 }, { Nummer: 3 }]);
  expect(appended.next.fields).toBe(target.fields);
  const replaced = run({ mode: 'replace' });
  expect(replaced.next.fields).toBe(target.fields);
  expect(replaced.next.data).toEqual(source.data);
  expect(run({}).next.fields[0].id).not.toBe('f');
  expect(target.data).toEqual([{ Nummer: 1 }]);
  expect(() => run({ mode: 'append' }, { tables: [source, appended.next] })).toThrow(/Primärschlüssel/);
});

it('verhindert Datenverlust bei leerer Quelle oder Abhängigkeiten', () => {
  const empty = { tables: [{ ...source, data: [] }, target] };
  expect(() => run({}, empty)).toThrow(/Keine Treffer/);
  expect(() => run({ mode: 'replace' }, empty)).toThrow(/Keine Treffer/);
  expect(run({ allowEmpty: true }, empty).next.data).toEqual([]);
  expect(() => run({}, { queries: [query, { ...query, id: 'q2', sourceId: target.id }] })).toThrow(/Projektobjekte/);
  expect(() => run({}, { relationships: [{ id: 'r', fromTableId: 'src', fromFieldId: 'a',
    toTableId: target.id, toFieldId: 'f', type: '1:n' }] })).toThrow(/Beziehungen/);
});

it('übergibt Parameter der Auswahlabfrage und verwendet nur deren Ergebnis', () => {
  const select: SelectQuery = { id: 'select', type: 'SELECT', name: 'Filter', nodes: [{ tableId: 'src' }], columns: [
    { id: 'c', tableId: 'src', tableName: 'Quelle', fieldName: 'Nummer', fieldId: 'f', show: true, criteria: ['= [Nr]'] }
  ] };
  const saved = { ...query, sourceType: 'query' as const, sourceId: select.id };
  const state = { ...project, queries: [saved, select] };
  const execute = vi.fn((_: unknown, context: Record<string, unknown>) => executeSelectQuery(select, state.tables, [], context));
  expect(() => planMakeTable(saved, state, execute)).toThrow(/Parameter/);
  const preview = planMakeTable(saved, state, execute, { '[Nr]': '3' });
  expect(execute).toHaveBeenCalledWith(select, { parameters: { '[Nr]': '3' } });
  expect(preview.next.data).toEqual([{ Nummer: 3 }]);
  expect(() => planMakeTable(saved, state, execute, { '[Nr]': '42' })).toThrow(/Keine Treffer/);
});

it('behält Ziel-ID und Herkunft bei der Projektspeicherung', () => {
  const snapshot = projectSnapshot({ ...useProjectStore.getInitialState(), projectId: 'test',
    tables: [source, target], queries: [query] });
  const restored = JSON.parse(JSON.stringify(snapshot)).data;
  expect(planMakeTable(restored.queries[0], restored, vi.fn()).next.id).toBe(target.id);
});
