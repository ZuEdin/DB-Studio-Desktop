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
    expect(toCleanSnakeCase('123test', 'col')).toBe('col_123test');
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
    expect(res.tables[0].data[0]).toEqual({ user_id: 42, betrag: 99.5 });
    expect((res.queries[0] as any).columns[0].fieldName).toBe('user_id');
    expect((res.forms[0].fields[0] as any).fieldName).toBe('betrag');
  });
});
