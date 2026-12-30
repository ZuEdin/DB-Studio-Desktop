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
