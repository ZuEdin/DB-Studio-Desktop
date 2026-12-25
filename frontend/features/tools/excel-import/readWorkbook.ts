import * as XLSX from 'xlsx';

export function readWorkbook(data: ArrayBuffer, fileName: string): XLSX.WorkBook {
  const csv = fileName.toLowerCase().endsWith('.csv');
  if (!csv && !/\.xlsx?$/i.test(fileName)) throw new Error('Unbekanntes Dateiformat.');
  const book = XLSX.read(data, { type: 'array', cellDates: true });
  // SheetJS also accepts arbitrary text as a single-column CSV. Do not silently
  // treat that fallback as a successfully parsed Excel workbook.
  if ((!csv && !book.Workbook) || !book.SheetNames.length ||
      book.SheetNames.some(name => !book.Sheets[name])) {
    throw new Error('Keine gültige Excel-Arbeitsmappe gefunden.');
  }
  return book;
}
