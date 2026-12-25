import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const reference = read('frontend/package-lock.json').packages['node_modules/xlsx'];
const root = process.argv[2] || 'excel-deps.local';
for (const project of ['react', 'vue', 'angular', 'angular-modern']) {
  const dir = resolve(root, project);
  const manifest = read(resolve(dir, 'package.json'));
  const lock = read(resolve(dir, 'package-lock.json'));
  assert.equal(manifest.dependencies.xlsx, reference.resolved);
  const entries = Object.entries(lock.packages).filter(([path]) => path.endsWith('node_modules/xlsx'));
  assert.ok(entries.length > 0);
  for (const [, entry] of entries) {
    assert.equal(entry.version, '0.20.3');
    assert.equal(entry.integrity, reference.integrity);
  }
  const require = createRequire(resolve(dir, 'package.json'));
  const XLSX = require('xlsx');
  assert.equal(XLSX.version, reference.version);
  for (const bookType of ['xls', 'xlsx']) {
    const date = new Date(2026, 11, 25);
    const rows = [{ Name: 'Müller', Leer: null, Datum: date, Cent: 4200 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Daten');
    const data = XLSX.write(book, { type: 'array', bookType });
    const parsed = XLSX.read(data, { type: 'array', cellDates: true });
    assert.deepEqual(XLSX.utils.sheet_to_json(parsed.Sheets.Daten, { defval: null }), rows);
    assert.throws(() => XLSX.read(data.slice(0, 12), { type: 'array' }));
  }
  console.log(project, XLSX.version, 'XLS/XLSX OK');
}
