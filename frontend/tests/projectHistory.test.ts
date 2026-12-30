import type { Table } from '../types';
import { getBuiltInFallbackTemplates } from '../services/externalFallbackSchemas';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { useProjectStore } from '../stores/useProjectStore';
import { syncTablesToSql } from '../services/sqlEngine';

vi.mock('../services/sqlEngine', () => ({ syncTablesToSql: vi.fn() }));
vi.mock('../services/storageService', () => ({ saveProjectToStorage: vi.fn() }));
const state = useProjectStore.getState;

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  useProjectStore.setState(useProjectStore.getInitialState(), true);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('replays edits in order and syncs only the final table state', () => {
  state().addTable({ id: 'a', name: 'Members', fields: [] });
  state().executeAction(s => { s.tables[0].name = 'People'; });
  state().executeAction(s => { s.tables[0].data = [{ id: 1 }]; });
  const expected = state().tables;
  for (let cycle = 0; cycle < 2; cycle++) {
    state().undo();
    expect(state().tables[0].data).toBeUndefined();
    state().undo();
    expect(state().tables[0].name).toBe('members');
    state().undo();
    expect(state().tables).toEqual([]);
    state().redo();
    state().redo();
    state().redo();
    expect(state().tables).toEqual(expected);
  }
  vi.advanceTimersByTime(501);
  expect(syncTablesToSql).toHaveBeenCalledExactlyOnceWith(expected);
});

it('clears redo on a real branch and limits history to 50 actions', () => {
  for (let i = 0; i < 55; i++) state().executeAction(s => { s.projectName = String(i); });
  expect(state().history.past).toHaveLength(50);
  state().undo();
  state().executeAction(() => {});
  expect(state().history.future).toHaveLength(1);
  state().executeAction(s => { s.projectName = 'Branch'; });
  state().redo();
  expect(state().projectName).toBe('Branch');
  expect(state().history.future).toEqual([]);
});

it('restores deleted fields, data and dependent objects as one history entry', () => {
  const members: Table = {
    id: 'm', name: 'Members',
    fields: [{ id: 'id', name: 'Id', type: 'INT' }, { id: 'club', name: 'Club', type: 'INT' }],
    data: [{ Id: 1, Club: 2 }],
  };
  const clubs: Table = { id: 'c', name: 'Clubs', fields: [{ id: 'key', name: 'Id', type: 'INT' }] };
  useProjectStore.setState({
    tables: [members, clubs],
    relationships: [{ id: 'r', fromTableId: 'c', fromFieldId: 'key', toTableId: 'm', toFieldId: 'club', type: '1:N' }],
    forms: [{
      id: 'form', name: 'Members', sourceId: 'm', sourceType: 'table',
      fields: [{ fieldId: 'club', label: 'Club' }],
      layout: { id: 'root', type: 'container', children: [
        { id: 'linked', type: 'field', fieldId: 'club' },
        { id: 'kept', type: 'field', fieldId: 'id', lookup: {
          tableId: 'm', valueFieldId: 'id', labelFields: ['club', 'id'],
        } },
      ] },
    }],
    reports: [{
      id: 'report', name: 'Members', sourceId: 'm', sourceType: 'table',
      groupingFieldId: 'club', summaries: [{ fieldId: 'club', fieldName: 'Club', calculation: 'COUNT' }],
    }],
  });
  const before = state();
  state().setTables([{ ...members, fields: members.fields.slice(0, 1) }, clubs]);
  const after = state();
  expect(after.tables[0].data).toEqual([{ Id: 1 }]);
  expect(after.relationships).toEqual([]);
  expect(after.reports[0].summaries).toEqual([]);
  expect(after.reports[0].groupingFieldId).toBeUndefined();
  expect(after.forms[0].fields).toEqual([]);
  expect(after.forms[0].layout?.children).toHaveLength(1);
  expect(after.forms[0].layout?.children?.[0].lookup?.labelFields).toEqual(['id']);
  vi.advanceTimersByTime(501);
  expect(syncTablesToSql).toHaveBeenLastCalledWith(after.tables);
  state().undo();
  for (const key of ['tables', 'forms', 'relationships', 'reports'] as const) {
    expect(state()[key]).toEqual(before[key]);
  }
  expect(state().forms[0].layout?.children?.[1].lookup?.labelFields).toEqual(['club', 'id']);
  state().redo();
  for (const key of ['tables', 'forms', 'relationships', 'reports'] as const) {
    expect(state()[key]).toEqual(after[key]);
  }
});

it.each(['enterprise', 'community'])('resolves %s template relationship IDs across undo', provider => {
  const { tables, relationships } = getBuiltInFallbackTemplates(provider, provider, '')[0].data;
  const [rel] = relationships;
  expect(tables.find(t => t.id === rel.fromTableId)?.fields.some(f => f.id === rel.fromFieldId)).toBe(true);
  expect(tables.find(t => t.id === rel.toTableId)?.fields.some(f => f.id === rel.toFieldId)).toBe(true);
  useProjectStore.setState({ tables, relationships });
  state().setTables(tables.filter(t => t.id !== rel.fromTableId));
  expect(state().relationships).toEqual([]);
  state().undo();
  expect(state().relationships).toEqual(relationships);
});
