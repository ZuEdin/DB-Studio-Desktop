import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  buildExcelPipelineWorkbook,
  generateExcelOfficeScript,
  generateExcelVbaModule,
  runExcelPipeline,
} from '../features/tools/excel-import/excelPipelineExport';

describe('A6 (EX2–EX4) – Excel-Pipeline-Export, 1-Klick-Pipeline & VBA/Office-Script', () => {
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

  it('EX3 & EX4: führt wiederverwendbare 1-Klick-Pipeline aus und erzeugt VBA-.bas & Office Script', () => {
    const spec = {
      id: 'pipe_offen',
      name: 'OffeneRechnungen',
      targetSheetName: 'Offen_2026',
      columns: ['kunde', 'status', 'betrag'],
      filterField: 'status',
      filterEquals: 'offen',
      sortBy: 'kunde',
    };
    const res = runExcelPipeline(
      [
        { kunde: 'Ziegler', status: 'offen', betrag: 120 },
        { kunde: 'Bauer', status: 'bezahlt', betrag: 60 },
        { kunde: 'Aigner', status: 'offen', betrag: 80 },
      ],
      spec
    );
    expect(res.exportedRowCount).toBe(2);
    const wb = XLSX.read(res.bytes, { type: 'array' });
    expect(wb.SheetNames).toEqual(['Offen_2026']);
    expect(wb.Sheets['Offen_2026']['A2']?.v).toBe('Aigner');

    const vba = generateExcelVbaModule(spec);
    expect(vba).toContain('Attribute VB_Name = "Mod_OffeneRechnungen"');
    expect(vba).toContain('Public Sub OffeneRechnungen()');

    const officeScript = generateExcelOfficeScript(spec);
    expect(officeScript).toContain('ExcelScript.Workbook');
    expect(officeScript).toContain('Offen_2026');
  });
});
