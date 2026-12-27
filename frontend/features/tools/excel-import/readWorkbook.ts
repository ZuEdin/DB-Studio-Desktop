import * as XLSX from 'xlsx';

export function readWorkbook(data: ArrayBuffer, fileName: string, sheetIndex?: number): XLSX.WorkBook {
  const csv = fileName.toLowerCase().endsWith('.csv');
  if (!csv && !/\.xlsx?$/i.test(fileName)) throw new Error('Unbekanntes Dateiformat.');
  const book = XLSX.read(data, { type: 'array', cellDates: true, dense: true, cellText: false, cellHTML: false, sheets: sheetIndex });
  // SheetJS also accepts arbitrary text as a single-column CSV. Do not silently
  // treat that fallback as a successfully parsed Excel workbook.
  if ((!csv && !book.Workbook) || !book.SheetNames.length ||
      (sheetIndex === undefined ? book.SheetNames : [book.SheetNames[sheetIndex]]).some(name => !book.Sheets[name])) {
    throw new Error('Keine gültige Excel-Arbeitsmappe gefunden.');
  }
  return book;
}

export function readSheetRows(bytes: ArrayBuffer, fileName: string, index?: number) {
  const book = readWorkbook(bytes, fileName, index ?? 0);
  const names = book.SheetNames;
  const rows = index === undefined && names.length > 1 ? undefined
    : XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[names[index ?? 0]], { header: 1 });
  return { names, rows };
}
