import { describe, it, expect } from 'vitest';
import {
  validateProjectSchema,
  extractLayoutSnapshot,
  applyLayoutSnapshot,
} from '../utils/generators/projectSchemaValidator';
import type { Project } from '../types/index';

const validProject = (): Project => ({
  id: 'club-ref',
  name: 'Club',
  lastModified: 1700000000000,
  data: {
    tables: [
      {
        id: 't_members',
        name: 'Members',
        fields: [
          { id: 'f_m_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
          { id: 'f_m_name', name: 'surname', type: 'VARCHAR' as any },
        ],
        data: [{ id: 1, surname: 'Müller' }],
      },
      {
        id: 't_dues',
        name: 'Dues',
        fields: [
          { id: 'f_d_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
          { id: 'f_d_member', name: 'member', type: 'INTEGER' as any },
        ],
        data: [{ id: 1, member: 1 }],
      },
    ],
    relationships: [
      {
        id: 'rel_1',
        fromTableId: 't_members',
        fromFieldId: 'f_m_id',
        toTableId: 't_dues',
        toFieldId: 'f_d_member',
        type: '1:N' as any,
      },
    ],
    queries: [],
    forms: [{ id: 'frm_1', name: 'Mitgliederformular', sourceId: 't_members', sourceType: 'table', fields: [] } as any],
    reports: [{ id: 'rpt_1', name: 'Beitragsbericht', sourceId: 't_dues', sourceType: 'table', columns: [] } as any],
    layout: [{ tableId: 't_members', x: 100, y: 120 }] as any,
    tableGroups: [],
    backendConfig: {
      projectName: 'Club',
      language: 'python',
      dbType: 'SQLite' as any,
      port: 5050,
      dbConnection: '',
      useSwagger: true,
      frontendFramework: 'react',
    },
  },
});

describe('P3: Project JSON-Schema validation & layout separation', () => {
  it('accepts a valid Club project model', () => {
    const res = validateProjectSchema(validProject());
    expect(res.valid).toBe(true);
    expect(res.issues).toEqual([]);
  });

  it('rejects missing IDs, duplicate table/field names, broken relationship refs and invalid ports', () => {
    const broken = validProject();
    broken.name = '';
    broken.data.tables.push({
      id: 't_members', // duplicate ID
      name: 'members', // duplicate name (case-insensitive)
      fields: [
        { id: 'f_dup', name: 'Title', type: 'VARCHAR' as any },
        { id: 'f_dup2', name: 'title', type: 'VARCHAR' as any },
      ],
    });
    broken.data.relationships[0].toFieldId = 'nonexistent_field';
    broken.data.backendConfig!.port = 70000;

    const res = validateProjectSchema(broken);
    expect(res.valid).toBe(false);
    const messages = res.issues.map((i) => i.message).join(' | ');
    expect(messages).toContain('Projektname fehlt');
    expect(messages).toContain('Doppelte Tabellen-ID');
    expect(messages).toContain('Doppelter Tabellenname');
    expect(messages).toContain('Doppelter Feldname');
    expect(messages).toContain('Zielfeld „nonexistent_field“ existiert nicht');
    expect(messages).toContain('Ungültiger Port');
  });

  it('extracts and reapplies layout snapshots without mutating table schemas or row data', () => {
    const p1 = validProject();
    const snapshot = extractLayoutSnapshot(p1);
    expect(snapshot.forms).toHaveLength(1);
    expect(snapshot.reports).toHaveLength(1);
    expect(snapshot.layout).toEqual([{ tableId: 't_members', x: 100, y: 120 }]);

    // Model evolves: new column added to Members, forms/layout cleared
    const p2 = validProject();
    p2.data.tables[0].fields.push({ id: 'f_m_email', name: 'email', type: 'VARCHAR' as any });
    p2.data.forms = [];
    p2.data.reports = [];
    p2.data.layout = [];

    const merged = applyLayoutSnapshot(p2, snapshot);
    expect(merged.data.tables[0].fields.map((f) => f.name)).toEqual(['id', 'surname', 'email']);
    expect(merged.data.tables[0].data).toEqual([{ id: 1, surname: 'Müller' }]);
    expect(merged.data.forms.map((f) => f.name)).toEqual(['Mitgliederformular']);
    expect(merged.data.reports.map((r) => r.name)).toEqual(['Beitragsbericht']);
    expect(merged.data.layout).toEqual([{ tableId: 't_members', x: 100, y: 120 }]);
  });
});
