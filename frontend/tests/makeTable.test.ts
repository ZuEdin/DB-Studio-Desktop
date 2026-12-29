import { expect, it, vi } from 'vitest';
import type { MakeTableQuery, Table, ProjectData, SelectQuery } from '../types';
import { evaluateUnattendedMakeTablePolicy, planMakeTable, planRestoreBackup } from '../features/queries/utils/makeTable';
import { classifyOrphanedBackupKeys, formatBackupLabel, formatTimestampSuffix, type BackupKey, type BackupSnapshot } from '../features/queries/utils/tableBackups';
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

it('behält beim wiederholten Neuerstellen (recreate) über setTables alle Zeilendaten', () => {
  const store = useProjectStore.getState();
  store.setTables([source, target]);
  for (let i = 0; i < 3; i++) {
    const current = useProjectStore.getState();
    const planned = planMakeTable(query, current, vi.fn());
    current.setTables(current.tables.map(t => t.id === query.targetId ? planned.next : t));
    const updated = useProjectStore.getState().tables.find(t => t.id === query.targetId);
    expect(updated?.data).toEqual([{ Nummer: 2 }, { Nummer: 3 }]);
  }
});

it('formatiert Zeitstempel und Backup-Namen immer mit Datum und _HHMMSS', () => {
  const ts1 = new Date(2026, 11, 29, 17, 5, 9).getTime();
  const ts2 = new Date(2026, 11, 29, 17, 6, 42).getTime();
  expect(formatTimestampSuffix(ts1)).toBe('20261229_170509');
  expect(formatBackupLabel('Monatsdaten', ts1)).toBe('Monatsdaten_20261229_170509');
  expect(formatBackupLabel('TabellenExport_20261229', ts1)).toBe('TabellenExport_20261229_170509');
  expect(formatBackupLabel('TabellenExport_20261229_170509', ts2)).toBe('TabellenExport_20261229_170642');
});

it('erkennt verwaiste Sicherungen nach gelöschten Projekten oder gelöschten Abfragen', () => {
  const keys: BackupKey[] = [
    ['proj-active', 'make', 1000, 'b1', 'Archiv', 2],
    ['proj-active', 'deleted-query', 2000, 'b2', 'Alt', 3],
    ['proj-gone', 'make', 3000, 'b3', 'Weg', 4],
  ];
  const activeProjects = new Set(['proj-active']);
  const queriesByProject = new Map([['proj-active', new Set(['make'])]]);
  const orphans = classifyOrphanedBackupKeys(keys, activeProjects, queriesByProject);
  expect(orphans).toEqual([
    { key: keys[1], reason: 'deleted_query' },
    { key: keys[2], reason: 'deleted_project' },
  ]);
});

it('sichert Wiederherstellung gegen Schemawechsel, Beziehungen, FK-Verweise und PK-Fehler ab', () => {
  const snapshot: BackupSnapshot = {
    id: target.id,
    name: target.name,
    createdByQueryId: query.id,
    fields: [{ name: 'Nummer', type: 'INTEGER', isPrimaryKey: true }],
    data: [{ Nummer: 10 }, { Nummer: 20 }],
  };

  // Erfolgreiche Wiederherstellung liefert isolierte Kopie
  const ok = planRestoreBackup(query, snapshot, project);
  expect(ok.rows).toEqual([{ Nummer: 10 }, { Nummer: 20 }]);
  expect(ok.rows[0]).not.toBe(snapshot.data![0]);

  // Blockiert bei expliziter Beziehung
  expect(() => planRestoreBackup(query, snapshot, {
    ...project,
    relationships: [{ id: 'r1', fromTableId: 'src', fromFieldId: 'f', toTableId: target.id, toFieldId: 'f', type: '1:n' }]
  })).toThrow(/Beziehungen/);

  // Blockiert bei Fremdschlüssel-Feld auf der Zieltabelle
  expect(() => planRestoreBackup(query, snapshot, {
    ...project,
    tables: [
      source,
      { ...target, fields: [{ id: 'f', name: 'Nummer', type: 'INTEGER', isPrimaryKey: true, isForeignKey: true }] },
    ]
  })).toThrow(/Beziehungen/);

  // Blockiert bei Schemawechsel (Datentyp, zusätzliche Spalte, PK-Änderung)
  expect(() => planRestoreBackup(query, snapshot, {
    ...project,
    tables: [source, { ...target, fields: [{ id: 'f', name: 'Nummer', type: 'VARCHAR', isPrimaryKey: true }] }]
  })).toThrow(/Spaltennamen und Datentypen/);

  expect(() => planRestoreBackup(query, snapshot, {
    ...project,
    tables: [source, { ...target, fields: [...target.fields, { id: 'extra', name: 'Neu', type: 'TEXT' }] }]
  })).toThrow(/Spaltennamen und Datentypen/);

  // Blockiert bei doppeltem Primärschlüssel im Backup
  expect(() => planRestoreBackup(query, { ...snapshot, data: [{ Nummer: 1 }, { Nummer: 1 }] }, project)).toThrow(/Primärschlüssel/);
});

it('setzt verbindliche Regeln für unbeaufsichtigte Läufe (B3) durch', () => {
  const paramSelect: SelectQuery = {
    id: 'sel_p',
    type: 'SELECT',
    name: 'Filter',
    nodes: [{ tableId: 'src' }],
    columns: [{ id: 'c', tableId: 'src', tableName: 'Quelle', fieldName: 'Nummer', fieldId: 'f', show: true, criteria: ['= [Jahr]'] }],
  };
  const baseMt: MakeTableQuery = { ...query, sourceType: 'query', sourceId: paramSelect.id, backup: 'ask' };

  // Ohne parameterDefaults wird ein geplanter Lauf blockiert
  const blocked = evaluateUnattendedMakeTablePolicy(baseMt, paramSelect, true, 'schedule');
  expect(blocked.allowed).toBe(false);
  expect(blocked.reason).toBe('params');
  expect(blocked.missingParameters).toEqual(['[Jahr]']);

  // Mit parameterDefaults wird 'ask' automatisch auf 'always' eskaliert (nie ungesichert überschreiben)
  const scheduled = evaluateUnattendedMakeTablePolicy(
    { ...baseMt, parameterDefaults: { '[Jahr]': '2026' } },
    paramSelect,
    true,
    'schedule'
  );
  expect(scheduled.allowed).toBe(true);
  expect(scheduled.requiresConfirmation).toBe(false);
  expect(scheduled.effectiveBackup).toBe('always');
  expect(scheduled.requiresLock).toBe(true);

  // Explizites 'never' wird auch im Workflow respektiert
  const noBackup = evaluateUnattendedMakeTablePolicy(
    { ...baseMt, backup: 'never', parameterDefaults: { '[Jahr]': '2026' } },
    paramSelect,
    true,
    'workflow'
  );
  expect(noBackup.effectiveBackup).toBe('never');

  // Manueller Lauf verlangt Bestätigung und behält 'ask'
  const manual = evaluateUnattendedMakeTablePolicy(baseMt, paramSelect, true, 'manual');
  expect(manual.allowed).toBe(true);
  expect(manual.requiresConfirmation).toBe(true);
  expect(manual.effectiveBackup).toBe('ask');
});

it('legt bei appendTimestamp bei jeder Ausführung eine neue Tabelle mit Datum & Uhrzeit an', () => {
  const first = run({ targetName: 'Archiv_20260101_000000', appendTimestamp: true }, { tables: [source] });
  expect(first.next.name).toMatch(/^Archiv_\d{8}_\d{6}$/);
  expect(first.next.id).not.toBe(query.targetId);

  const second = run({ targetName: 'Archiv_20260101_000000', appendTimestamp: true }, { tables: [source, first.next] });
  expect(second.next.name).not.toBe(first.next.name);
  expect(second.next.id).not.toBe(first.next.id);
});
