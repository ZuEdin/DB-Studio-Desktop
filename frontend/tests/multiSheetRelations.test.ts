import { describe, expect, it } from 'vitest';
import {
  detectMultiSheetRelationships,
  isForeignKeyMatchForTable,
  type SheetTableCandidate,
} from '../features/tools/excel-import/multiSheetRelations';

describe('Multi-Sheet Excel Beziehungserkennung (Etappe 7.3)', () => {
  it('verhindert falsche 1:1 PK-zu-PK Verknüpfungen (id <-> id)', () => {
    expect(isForeignKeyMatchForTable('id', 'kundenliste')).toBe(false);
    expect(isForeignKeyMatchForTable('ID', 'werkzeugliste')).toBe(false);
    expect(isForeignKeyMatchForTable('nr', 'kunden')).toBe(false);
    expect(isForeignKeyMatchForTable('kunde_id', 'kundenliste')).toBe(true);
    expect(isForeignKeyMatchForTable('werkzeug_id', 'werkzeugliste')).toBe(true);
    expect(isForeignKeyMatchForTable('mitarbeiter_id', 'mitarbeiter_filialen')).toBe(true);
  });

  it('erkennt saubere 1:N-Beziehungen für das Werkzeugvermietung-Multi-Sheet-Workbook', () => {
    const sheets: SheetTableCandidate[] = [
      {
        id: 't_kunden',
        sheetName: 'Kundenliste',
        tableName: 'kundenliste',
        fields: [
          { id: 'f_kid', name: 'id', type: 'INTEGER', isPrimaryKey: true },
          { id: 'f_kname', name: 'nachname', type: 'VARCHAR', isPrimaryKey: false },
        ],
        rows: [{ id: 1, nachname: 'Gruber' }, { id: 2, nachname: 'Huber' }],
      },
      {
        id: 't_werkzeuge',
        sheetName: 'Werkzeugliste',
        tableName: 'werkzeugliste',
        fields: [
          { id: 'f_wid', name: 'id', type: 'INTEGER', isPrimaryKey: true },
          { id: 'f_wname', name: 'bezeichnung', type: 'VARCHAR', isPrimaryKey: false },
        ],
        rows: [{ id: 10, bezeichnung: 'Bohrhammer' }],
      },
      {
        id: 't_vermietungen',
        sheetName: 'Vermietungen',
        tableName: 'vermietungen',
        fields: [
          { id: 'f_vid', name: 'id', type: 'INTEGER', isPrimaryKey: true },
          { id: 'f_vkid', name: 'kunde_id', type: 'INTEGER', isPrimaryKey: false },
          { id: 'f_vwid', name: 'werkzeug_id', type: 'INTEGER', isPrimaryKey: false },
        ],
        rows: [
          { id: 100, kunde_id: 1, werkzeug_id: 10 },
          { id: 101, kunde_id: 1, werkzeug_id: 10 },
        ],
      },
    ];

    const rels = detectMultiSheetRelationships(sheets);
    expect(rels).toHaveLength(2);
    expect(rels.every((r) => r.type === '1:N')).toBe(true);
    expect(rels.some((r) => r.fromTableName === 'kundenliste' && r.toTableName === 'vermietungen' && r.toFieldName === 'kunde_id')).toBe(true);
    expect(rels.some((r) => r.fromTableName === 'werkzeugliste' && r.toTableName === 'vermietungen' && r.toFieldName === 'werkzeug_id')).toBe(true);
    // Keine falsche id <-> id Verbindung
    expect(rels.some((r) => r.toFieldName === 'id')).toBe(false);
  });
});
