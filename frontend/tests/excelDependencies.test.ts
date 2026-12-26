// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dependencies } from '../package.json';
import * as XLSX from 'xlsx';
import type { BackendConfig } from '../types';
import { generateReactConfigs } from '../utils/generators/react/config';
import { generateAngularConfigs } from '../utils/generators/angular/configs';
import { generateAngularModernConfigs } from '../utils/generators/angularModern/configs';
import { generateVue } from '../utils/generators/vueGenerator';
import { readWorkbook } from '../features/tools/excel-import/readWorkbook';

const config = { projectName: 'ExcelTest', port: 5000 } as BackendConfig;
const pinned = dependencies.xlsx;

it.each([
  ['react', () => generateReactConfigs(config, 'Frontend')],
  ['angular', () => generateAngularConfigs(config, 'Frontend')],
  ['angular-modern', () => generateAngularModernConfigs(config, 'Frontend')],
  ['vue', () => generateVue([], [], [], config)],
] as const)('pins the verified SheetJS release in %s', (name, generate) => {
  expect(XLSX.version).toBe('0.20.3');
  const manifest = generate().find(f => f.name === 'package.json')!.content;
  expect(JSON.parse(manifest).dependencies.xlsx).toBe(pinned);
  if (process.env.EXCEL_EXPORT) {
    const dir = join(process.env.EXCEL_EXPORT, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), manifest);
  }
});

it.each(['xls', 'xlsx'] as const)('reads dates, gaps and Unicode after %s export', bookType => {
  const date = new Date(2026, 11, 25);
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['Name', 'Leer', 'Datum', 'Cent'], ['Müller', null, date, 4200]]);
  XLSX.utils.book_append_sheet(book, sheet, 'Beiträge');
  const bytes = XLSX.write(book, { type: 'array', bookType });
  const result = readWorkbook(bytes, 'Club.' + bookType.toUpperCase());
  const rows = XLSX.utils.sheet_to_json(result.Sheets['Beiträge'], { header: 1, defval: null });
  expect(rows[1]).toEqual(['Müller', null, date, 4200]);
  expect(() => readWorkbook(bytes.slice(0, 12), 'Club.' + bookType)).toThrow();
});

it('rejects plain text disguised as Excel while retaining CSV import', () => {
  const bytes = Uint8Array.from([65, 44, 66, 10, 49, 44, 50]).buffer;
  expect(() => readWorkbook(bytes, 'text.xlsx')).toThrow();
  expect(() => readWorkbook(bytes, 'text.xls')).toThrow();
  expect(readWorkbook(bytes, 'text.csv').SheetNames).toHaveLength(1);
});
