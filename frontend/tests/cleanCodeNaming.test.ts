// @ts-nocheck
// 
// 
// 
// 
// 
import { describe, expect, it } from 'vitest';
import {
  normalizeIdentifierForCleanCode,
  normalizeProjectToCleanCode,
  toCleanCamelCase,
  toCleanPascalCase,
  toCleanSnakeCase,
} from '../utils/cleanCodeNaming';

describe('cleanCodeNaming', () => {
  it('converts camelCase, spaces, umlauts, and symbols into clean snake_case', () => {
    expect(toCleanSnakeCase('userId')).toBe('user_id');
    expect(toCleanSnakeCase('Vorname Kunde')).toBe('vorname_kunde');
    expect(toCleanSnakeCase('Betrag (€)')).toBe('betrag');
    expect(toCleanSnakeCase('Mitgliedsbeiträge')).toBe('mitgliedsbeitraege');
    expect(toCleanSnakeCase('Straße')).toBe('strasse');
    expect(toCleanSnakeCase('HTTPStatus')).toBe('http_status');
    expect(toCleanSnakeCase('HTTPResponse')).toBe('http_response');
    expect(toCleanSnakeCase('123test', 'col')).toBe('col_123test');
    expect(toCleanSnakeCase('123Kunden', 'tbl')).toBe('tbl_123_kunden');
    expect(toCleanSnakeCase('Müller')).toBe('mueller');
  });

  it('guards reserved SQL and programming language keywords and stays idempotent', () => {
    expect(toCleanSnakeCase('SELECT', 'col')).toBe('col_select');
    expect(toCleanSnakeCase('order', 'tbl')).toBe('tbl_order');
    expect(toCleanSnakeCase('class', 'col')).toBe('col_class');
    expect(toCleanSnakeCase('default', 'col')).toBe('col_default');
    expect(toCleanSnakeCase('return', 'col')).toBe('col_return');
    // Idempotence: normalizing twice yields the exact same identifier
    expect(toCleanSnakeCase(toCleanSnakeCase('SELECT', 'col'), 'col')).toBe('col_select');
    expect(toCleanSnakeCase(toCleanSnakeCase('FirstName', 'col'), 'col')).toBe('first_name');
  });

  it('resolves identifier collisions cleanly when FirstName and first_name coexist', () => {
    const res = normalizeProjectToCleanCode(
      [
        {
          id: 't_col',
          name: 'Kunden',
          fields: [
            { id: 'f1', name: 'FirstName', type: 'VARCHAR' },
            { id: 'f2', name: 'first_name', type: 'VARCHAR' },
          ],
          data: [{ FirstName: 'Anna', first_name: 'Lukas' }],
        } as any,
      ],
      [],
      [],
      [],
      []
    );
    expect(res.tables[0].fields.map((f) => f.name)).toEqual(['first_name', 'first_name_2']);
    expect(res.tables[0].data?.[0]).toEqual({ first_name: 'Anna', first_name_2: 'Lukas' });
  });

  it('derives consistent PascalCase and camelCase from any input', () => {
    expect(toCleanPascalCase('user_id')).toBe('UserId');
    expect(toCleanPascalCase('Vorname Kunde')).toBe('VornameKunde');
    expect(toCleanCamelCase('vorname_kunde')).toBe('vornameKunde');
  });

  it('preserves original label as caption when Clean Code is enabled and leaves untouched when disabled', () => {
    const enabled = normalizeIdentifierForCleanCode('userId', true, 'col');
    expect(enabled.name).toBe('user_id');
    expect(enabled.caption).toBe('userId');
    expect(enabled.changed).toBe(true);

    const disabled = normalizeIdentifierForCleanCode('userId', false, 'col');
    expect(disabled.name).toBe('userId');
    expect(disabled.changed).toBe(false);
  });

  it('normalizes an entire project while keeping row data and query/form references intact', () => {
    const res = normalizeProjectToCleanCode(
      [
        {
          id: 't1',
          name: 'MitgliedsBeiträge',
          fields: [
            { id: 'f1', name: 'userId', type: 'INTEGER', isPrimaryKey: true },
            { id: 'f2', name: 'Betrag (€)', type: 'DECIMAL' },
          ],
          data: [{ userId: 42, 'Betrag (€)': 99.5 }],
        } as any,
      ],
      [],
      [
        {
          id: 'q1',
          name: 'Beitraege',
          type: 'SELECT',
          nodes: [{ id: 'n1', tableId: 't1', tableName: 'MitgliedsBeiträge' }],
          columns: [{ id: 'c1', tableId: 't1', tableName: 'MitgliedsBeiträge', fieldId: 'f1', fieldName: 'userId' }],
        } as any,
      ],
      [
        {
          id: 'form1',
          name: 'Form1',
          sourceType: 'table',
          sourceId: 't1',
          fields: [{ id: 'e1', fieldId: 'f2', fieldName: 'Betrag (€)' }],
        } as any,
      ],
      []
    );

    expect(res.renamedTables).toBe(1);
    expect(res.renamedFields).toBe(2);
    expect(res.tables[0].name).toBe('mitglieds_beitraege');
    expect(res.tables[0].fields[0].name).toBe('user_id');
    expect(res.tables[0].fields[0].caption).toBe('userId');
    expect(res.tables[0].fields[1].name).toBe('betrag');
    expect(res.tables[0].fields[1].caption).toBe('Betrag (€)');
    expect(res.tables[0].data?.[0]).toEqual({ user_id: 42, betrag: 99.5 });
    expect((res.queries[0] as any).columns[0].fieldName).toBe('user_id');
    expect((res.forms[0].fields[0] as any).fieldName).toBe('betrag');
  });

  it('T17: handles empty/symbol inputs, table name collisions, relationships, and reports cleanly', () => {
    expect(toCleanSnakeCase('   ', 'col')).toBe('col');
    expect(toCleanSnakeCase('!!!', 'tbl')).toBe('tbl');
    expect(toCleanSnakeCase('', 'col')).toBe('col');

    const alreadyClean = normalizeIdentifierForCleanCode('kunden_id', true, 'col');
    expect(alreadyClean.name).toBe('kunden_id');
    expect(alreadyClean.changed).toBe(false);

    const res = normalizeProjectToCleanCode(
      [
        {
          id: 't1',
          name: 'Aufträge',
          fields: [
            { id: 'f1', name: 'AuftragsID', type: 'INTEGER', isPrimaryKey: true },
            { id: 'f2', name: 'KundenID', type: 'INTEGER' },
          ],
          data: [{ AuftragsID: 1, KundenID: 10 }],
        } as any,
        {
          id: 't2',
          name: 'auftraege',
          fields: [{ id: 'f3', name: 'ID', type: 'INTEGER', isPrimaryKey: true }],
          data: [{ ID: 10 }],
        } as any,
      ],
      [
        {
          id: 'r1',
          fromTableId: 't1',
          toTableId: 't2',
          fromFieldId: 'f2',
          toFieldId: 'f3',
          fromTable: 'Aufträge',
          toTable: 'auftraege',
          fromField: 'KundenID',
          toField: 'ID',
        } as any,
      ],
      [],
      [],
      [
        {
          id: 'rep1',
          name: 'Umsatzbericht',
          sourceType: 'table',
          sourceId: 't1',
          elements: [{ id: 'el1', fieldName: 'AuftragsID', label: 'AuftragsID' }],
        } as any,
      ]
    );

    expect(res.tables.map((t) => t.name)).toEqual(['auftraege', 'auftraege_2']);
    expect((res.relationships[0] as any).fromTable).toBe('auftraege');
    expect((res.relationships[0] as any).toTable).toBe('auftraege_2');
    expect((res.relationships[0] as any).fromField).toBe('kunden_id');
    expect((res.relationships[0] as any).toField).toBe('id');
  });
});
