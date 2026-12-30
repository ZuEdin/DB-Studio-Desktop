import * as XLSX from 'xlsx';

export interface ExcelPipelineExportOptions {
  sheetName: string;
  columns: string[];
  rows: Record<string, unknown>[];
  addAutoFilter?: boolean;
  addSummaryFormulaRow?: boolean;
  existingWorkbookBuffer?: ArrayBuffer | Uint8Array;
}

function sanitizeExcelSheetName(raw: string): string {
  const cleaned = String(raw || 'Ergebnis')
    .replace(/[\\/?*[\]:]/g, '_')
    .trim();
  return (cleaned || 'Ergebnis').slice(0, 31);
}

/**
 * Exports query or table results into a new or existing .xlsx workbook as a dedicated worksheet
 * with optional AutoFilter and real Excel summary formulas (SUM for numeric columns, COUNTA for first column).
 */
export function buildExcelPipelineWorkbook(options: ExcelPipelineExportOptions): Uint8Array {
  const {
    sheetName,
    columns,
    rows,
    addAutoFilter = true,
    addSummaryFormulaRow = true,
    existingWorkbookBuffer,
  } = options;

  const wb = existingWorkbookBuffer
    ? XLSX.read(existingWorkbookBuffer, { type: 'array' })
    : XLSX.utils.book_new();

  const aoa: unknown[][] = [columns];
  for (const row of rows) {
    aoa.push(columns.map((c) => row[c] ?? null));
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const lastCol = Math.max(0, columns.length - 1);
  const lastDataRow = rows.length + 1; // 1-indexed Excel row

  if (addAutoFilter && columns.length > 0) {
    const startRef = XLSX.utils.encode_cell({ r: 0, c: 0 });
    const endRef = XLSX.utils.encode_cell({ r: Math.max(0, rows.length), c: lastCol });
    ws['!autofilter'] = { ref: `${startRef}:${endRef}` };
  }

  if (addSummaryFormulaRow && columns.length > 0 && rows.length > 0) {
    const summaryRowIdx = rows.length + 1; // 0-indexed -> Excel row lastDataRow + 1
    columns.forEach((col, cIdx) => {
      const colLetter = XLSX.utils.encode_col(cIdx);
      const cellRef = XLSX.utils.encode_cell({ r: summaryRowIdx, c: cIdx });
      const isNumericCol = rows.some((r) => typeof r[col] === 'number' && Number.isFinite(r[col] as number));
      if (cIdx === 0) {
        ws[cellRef] = { t: 'n', f: `COUNTA(${colLetter}2:${colLetter}${lastDataRow})` };
      } else if (isNumericCol) {
        ws[cellRef] = { t: 'n', f: `SUM(${colLetter}2:${colLetter}${lastDataRow})` };
      }
    });
    ws['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: summaryRowIdx, c: lastCol },
    });
  }

  const safeName = sanitizeExcelSheetName(sheetName);
  // Replace sheet if it already exists in target workbook
  const existingIdx = wb.SheetNames.indexOf(safeName);
  if (existingIdx >= 0) {
    wb.SheetNames.splice(existingIdx, 1);
    delete wb.Sheets[safeName];
  }
  XLSX.utils.book_append_sheet(wb, ws, safeName);

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}

export interface ExcelPipelineSpec {
  id: string;
  name: string;
  targetSheetName: string;
  columns: string[];
  filterField?: string;
  filterEquals?: string;
  sortBy?: string;
  sortDesc?: boolean;
  addAutoFilter?: boolean;
  addSummaryFormulaRow?: boolean;
}

/**
 * EX3: Executes a reusable 1-click Excel pipeline (filter -> sort -> write worksheet with formulas)
 * without requiring .xlsm macros.
 */
export function runExcelPipeline(
  sourceRows: Record<string, unknown>[],
  spec: ExcelPipelineSpec,
  existingWorkbookBuffer?: ArrayBuffer | Uint8Array
): { bytes: Uint8Array; exportedRowCount: number } {
  let rows = [...sourceRows];
  if (spec.filterField && spec.filterEquals !== undefined && spec.filterEquals !== '') {
    const expected = spec.filterEquals.trim().toLowerCase();
    rows = rows.filter((r) => String(r[spec.filterField!] ?? '').trim().toLowerCase() === expected);
  }
  if (spec.sortBy) {
    const field = spec.sortBy;
    const dir = spec.sortDesc ? -1 : 1;
    rows.sort((a, b) => String(a[field] ?? '').localeCompare(String(b[field] ?? ''), undefined, { numeric: true }) * dir);
  }
  const bytes = buildExcelPipelineWorkbook({
    sheetName: spec.targetSheetName,
    columns: spec.columns,
    rows,
    addAutoFilter: spec.addAutoFilter ?? true,
    addSummaryFormulaRow: spec.addSummaryFormulaRow ?? true,
    existingWorkbookBuffer,
  });
  return { bytes, exportedRowCount: rows.length };
}

/**
 * EX4: Generates an optional VBA (.bas) module for Excel Desktop automation.
 */
export function generateExcelVbaModule(spec: ExcelPipelineSpec): string {
  const safeProc = spec.name.replace(/[^a-zA-Z0-9_]/g, '_') || 'RunDbStudioPipeline';
  return [
    `Attribute VB_Name = "Mod_${safeProc}"`,
    'Option Explicit',
    '',
    `Public Sub ${safeProc}()`,
    `    Dim ws As Worksheet`,
    `    Set ws = ThisWorkbook.Worksheets("${spec.targetSheetName}")`,
    `    ws.UsedRange.AutoFilter`,
    `    MsgBox "DB Studio Pipeline '${spec.name}' aktualisiert.", vbInformation`,
    'End Sub',
    '',
  ].join('\n');
}

/**
 * EX4: Generates an optional TypeScript Office Script for Excel Web / Microsoft 365.
 */
export function generateExcelOfficeScript(spec: ExcelPipelineSpec): string {
  return [
    `// DB Studio Pro – Office Script for Pipeline: ${spec.name}`,
    'function main(workbook: ExcelScript.Workbook) {',
    `  const sheet = workbook.getWorksheet("${spec.targetSheetName}");`,
    '  if (!sheet) return;',
    '  const used = sheet.getUsedRange();',
    '  if (used) sheet.getAutoFilter().apply(used);',
    '}',
    '',
  ].join('\n');
}
