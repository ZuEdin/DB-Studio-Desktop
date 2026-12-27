// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dependencies } from '../package.json';
import * as XLSX from 'xlsx';
import type { BackendConfig } from '../types';
import { generateReactConfigs } from '../utils/generators/react/config';
import { generateAngularConfigs } from '../utils/generators/angular/configs';
import { generateAngularServices } from '../utils/generators/angular/services';
import { generateAngularModernConfigs } from '../utils/generators/angularModern/configs';
import { generateAngularModernComponents } from '../utils/generators/angularModern/components';
import { generateReactApi } from '../utils/generators/react/api';
import { generateQueryPage } from '../utils/generators/react/pages/queryPageGenerator';
import { generateVue } from '../utils/generators/vueGenerator';
import { readWorkbook } from '../features/tools/excel-import/readWorkbook';
import type { Query, Table } from '../types';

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

it('D3: generates valid Excel export helpers in React, Vue, Angular Classic and Angular Modern and resets React import state on corrupt files', () => {
  const sampleTables: Table[] = [{
    id: 't_members',
    name: 'Members',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
      { id: 'f_name', name: 'surname', type: 'VARCHAR' as any },
    ],
    data: [{ id: 1, surname: 'Müller' }],
  }];
  const updateQuery: Query = {
    id: 'q_upd',
    name: 'ImportMembers',
    type: 'UPDATE_FROM_FILE' as any,
    targetTableId: 't_members',
    matchFieldId: 'f_id',
    mapping: { id: 'id', surname: 'surname' },
    nodes: [],
    columns: [],
  } as any;

  // React exportHelper + UPDATE_FROM_FILE reset guard
  const reactApi = generateReactApi(sampleTables, [], config, 'Frontend');
  const reactExport = reactApi.find(f => f.name === 'exportHelper.ts')!.content;
  expect(reactExport).toContain("import * as XLSX from 'xlsx'");
  expect(reactExport).toContain("XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })");

  const importPage = generateQueryPage(updateQuery, sampleTables, 'Frontend').content;
  expect(importPage).toContain('readSeqRef');
  expect(importPage).toContain('setParsedData([]);');
  expect(importPage).toContain('setFile(null);');
  expect(importPage).toContain("if (!csv && !workbook.Workbook) throw new Error('Keine gültige Excel-Arbeitsmappe gefunden.');");

  // Vue exportRowsToExcel
  const vueFiles = generateVue(sampleTables, [], [], config);
  const vueApi = vueFiles.find(f => f.name === 'apiService.ts')!.content;
  expect(vueApi).toContain("import * as XLSX from 'xlsx'");
  expect(vueApi).toContain('exportRowsToExcel');
  expect(vueApi).toContain("XLSX.write(wb, { bookType: 'xlsx', type: 'array' })");

  // Angular Classic export service
  const ngServices = generateAngularServices(sampleTables, [], config, 'Frontend/src/app');
  const ngExport = ngServices.find(f => f.content.includes('XLSX.write'))!.content;
  expect(ngExport).toContain("import * as XLSX from 'xlsx'");
  expect(ngExport).toContain("XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })");

  // Angular Modern exportToExcel
  const ngMod = generateAngularModernComponents(sampleTables, [], [], [], config, 'Frontend/src/app');
  const ngModComp = ngMod.files.find(f => f.content.includes('exportToExcel'))!.content;
  expect(ngModComp).toContain("import * as XLSX from 'xlsx'");
  expect(ngModComp).toContain("XLSX.write(wb, { bookType: 'xlsx', type: 'array' })");
});
