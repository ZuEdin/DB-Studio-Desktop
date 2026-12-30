import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { buildExcelPipelineWorkbook } from '../features/tools/excel-import/excelPipelineExport';

describe('A6 (EX2) – Excel-Pipeline-Export mit AutoFilter & echten Excel-Formeln', () => {
  it('schreibt Abfrage-Ergebnisse mit AutoFilter, COUNTA- & SUM-Formeln und erweitert bestehende Workbooks', () => {
    const firstBytes = buildExcelPipelineWorkbook({
      sheetName: 'Offene_Beitraege',
      columns: ['nachname', 'soll_eur', 'bezahlt_eur'],
      rows: [
        { nachname: 'Gruber', soll_eur: 75, bezahlt_eur: 50 },
        { nachname: 'Bauer', soll_eur: 60, bezahlt_eur: 60 },
      ],
      addAutoFilter: true,
      addSummaryFormulaRow: true,
    });

    const wb1 = XLSX.read(firstBytes, { type: 'array' });
    expect(wb1.SheetNames).toEqual(['Offene_Beitraege']);
    const ws = wb1.Sheets['Offene_Beitraege'];
    expect(ws['!autofilter']?.ref).toBe('A1:C3');
    expect(ws['A4']?.f).toBe('COUNTA(A2:A3)');
    expect(ws['B4']?.f).toBe('SUM(B2:B3)');
    expect(ws['C4']?.f).toBe('SUM(C2:C3)');

    // Zweites Arbeitsblatt in bestehende .xlsx-Datei hinzufügen
    const secondBytes = buildExcelPipelineWorkbook({
      sheetName: 'Zusammenfassung',
      columns: ['status', 'anzahl'],
      rows: [{ status: 'offen', anzahl: 1 }],
      existingWorkbookBuffer: firstBytes,
    });
    const wb2 = XLSX.read(secondBytes, { type: 'array' });
    expect(wb2.SheetNames).toEqual(['Offene_Beitraege', 'Zusammenfassung']);
  });
});
