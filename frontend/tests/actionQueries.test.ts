import { describe, expect, it } from 'vitest';
import type { Criterion, Table, UpdateQuery, DeleteQuery, InsertQuery } from '../types';
import { executeActionQuery } from '../features/queries/utils/queryExecution';

const table: Table = {
  id: 't', name: 'Beispiel',
  fields: [
    { id: 'id', name: 'ID', type: 'INTEGER', isAutoIncrement: true, isPrimaryKey: true },
    { id: 'city', name: 'Ort', type: 'TEXT' },
    { id: 'n', name: 'Zahl', type: 'INTEGER' },
    { id: 'flag', name: 'Aktiv', type: 'BOOLEAN' },
  ],
  data: [
    { ID: 1, Ort: 'Wien', Zahl: 10 },
    { ID: 2, Ort: 'Wien', Zahl: 20 },
    { ID: 3, Ort: 'Graz', Zahl: 20 }
  ]
};
const c = (fieldId: string, operator: string, value: string): Criterion => ({ id: fieldId, fieldId, operator, value });
const base = { id: 'q', name: 'Test', targetTableId: 't' };
const update: UpdateQuery = { ...base, type: 'UPDATE', criteria: [], updateMap: { n: '99', flag: 'Ja' } };
const remove: DeleteQuery = { ...base, type: 'DELETE', criteria: [] };
const cases: [Criterion[], number[]][] = [
  [[c('city', '=', 'wien')], [1, 2]],
  [[c('city', '!=', 'Wien')], [3]],
  [[c('city', 'contains', 'IeN')], [1, 2]],
  [[c('n', 'between', '10 und 15')], [1]],
  [[c('city', '=', 'Wien'), c('n', '>=', '20')], [2]],
  [[c('n', '>', '10')], [2, 3]],
  [[c('n', '<', '20')], [1]],
  [[c('n', '<=', '10')], [1]],
  [[c('n', '>', '20')], []]
];

describe('Aktionsabfragen', () => {
  it.each(cases)('UPDATE und DELETE treffen dieselben Zeilen bei %j', (criteria, ids) => {
    const changed = executeActionQuery({ ...update, criteria }, [table], []);
    const deleted = executeActionQuery({ ...remove, criteria }, [table], []);
    expect(changed.error ?? deleted.error).toBeUndefined();
    expect(changed.updatedTables[0].data?.filter(r => r.Zahl === 99 && r.Aktiv === true).map(r => r.ID)).toEqual(ids);
    expect(deleted.updatedTables[0].data?.map(r => r.ID)).toEqual([1, 2, 3].filter(id => !ids.includes(id)));
    expect(changed.affectedRows).toBe(ids.length);
    expect(deleted.affectedRows).toBe(ids.length);
    expect(table.data?.map(r => r.Zahl)).toEqual([10, 20, 20]);
  });

  it('blockiert unvollständige oder unbekannte Filter ohne Teiländerungen', () => {
    for (const q of [update, remove]) {
      for (const criteria of [[], [c('n', '>=', '')], [c('missing', '=', '1')], [c('n', 'between', '1')],
        [c('city', '!=', '[Parameter]')], [c('n', 'bad', '8')], [c('n', '>', 'abc')]]) {
        const result = executeActionQuery({ ...q, criteria }, [table], []);
        expect(result.error).toBeTruthy();
        expect(result.updatedTables[0]).toBe(table);
      }
      expect(executeActionQuery({ ...q, allowAllRows: true }, [table], []).affectedRows).toBe(3);
    }
  });

  it('verwirft ungültige Zahlen statt sie als Text zu speichern', () => {
    const result = executeActionQuery({ ...update, allowAllRows: true, updateMap: { n: '1.5' } }, [table], []);
    expect(result.error).toBeTruthy();
    expect(result.updatedTables[0]).toBe(table);
  });

  it('fügt Felder und Konstanten mit fortlaufenden IDs an und prüft Zuordnungen', () => {
    const source = { ...table, id: 'src' };
    const insert: InsertQuery = { ...base, type: 'INSERT', sourceTableId: 'src', fieldMapping: { city: 'city', n: 'CONST:42' } };
    const result = executeActionQuery(insert, [table, source], []);
    expect(result.affectedRows).toBe(3);
    expect(result.updatedTables[0].data?.slice(3)).toEqual([
      { ID: 4, Ort: 'Wien', Zahl: 42 }, { ID: 5, Ort: 'Wien', Zahl: 42 }, { ID: 6, Ort: 'Graz', Zahl: 42 }
    ]);
    expect(executeActionQuery({ ...insert, fieldMapping: { city: 'unknown' } }, [table, source], []).error).toBeTruthy();
  });
});
