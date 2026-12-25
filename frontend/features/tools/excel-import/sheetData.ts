import { excelImportSheetPreview, type ExcelSheetMeta } from '../../../services/localOpsService';

export async function loadNativeSheet(path: string, sheet: ExcelSheetMeta): Promise<unknown[][]> {
  // Calamine's range includes the header. Request the whole inspected data range.
  const expected = Math.max(0, sheet.rowCount - 1);
  const { sheetName, headers, rows, totalRows } = await excelImportSheetPreview(path, sheet.name, expected);
  if (rows.length !== totalRows || totalRows !== expected) {
    throw new Error(`Import gestoppt. ${rows.length} von ${totalRows} Datenzeilen geladen, ${expected} erwartet. Bitte Datei erneut öffnen.`);
  }
  if (sheetName !== sheet.name || headers.length !== sheet.colCount ||
      rows.some(row => !Array.isArray(row) || row.length !== headers.length)) {
    throw new Error('Das Arbeitsblatt stimmt nicht mit der Auswahl überein. Bitte Datei erneut öffnen.');
  }
  return [headers, ...rows];
}

export function uniqueColumnNames(headers: unknown[]): string[] {
  const used = new Set<string>();
  const suffix = new Map<string, number>();
  return headers.map((header, index) => {
    const base = String(header ?? '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() || `spalte_${index + 1}`;
    let name = base;
    let next = suffix.get(base) ?? 2;
    while (used.has(name)) name = `${base}_${next++}`;
    suffix.set(base, next);
    used.add(name);
    return name;
  });
}

export function validTargets(columns: { selected: boolean; targetName: string }[]): boolean {
  const names = columns.filter(c => c.selected).map(c => c.targetName.trim().toLowerCase());
  return names.length > 0 && !names.includes('') && new Set(names).size === names.length;
}
