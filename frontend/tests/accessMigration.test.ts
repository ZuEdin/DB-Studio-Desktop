import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import initSqlJs from 'sql.js';
import { AccessMdbParser as parser, type AccessDatabaseMetadata } from '../features/access-migration/services/accessMdbParser';
import { accessReview } from '../features/access-migration/services/accessReview';
import { accessInspectNativeOledb } from '../services/nativeDbService';

vi.mock('../services/nativeDbService', () => ({ accessInspectNativeOledb: vi.fn() }));

const folder = process.env.ACCESS_FIXTURES;
const counts = [0, 499, 500, 501, 10001];
function verify(rows: number[][], n: number) {
  expect(rows.length).toBe(n);
  expect(rows.map(r => r[0]).sort((a,b) => a-b)).toEqual(Array.from({ length: n }, (_, i) => i+1));
  expect(rows.reduce((sum,r) => sum+r[1],0)).toBe(17*n*(n+1)/2 - 42*n);
}

for (const ext of ['mdb','accdb']) {
  for (const engine of ['browser','native']) {
    it.runIf(folder)(`${engine} ${ext} preserves counts, values and references through DBSP and SQLite`, async () => {
      const file = join(folder!, 'Members.'+ext);
      const start = performance.now();
      let meta: AccessDatabaseMetadata;
      if (engine === 'native') {
        vi.mocked(accessInspectNativeOledb).mockResolvedValueOnce(JSON.parse(readFileSync(file+'.json','utf8')));
        meta = await parser.inspectViaNativeOledb(file);
      } else {
        meta = await parser.parseAccessBuffer(Uint8Array.from(readFileSync(file)).buffer, file);
      }
      console.log(engine, ext, 'read ms', Math.round(performance.now()-start));
      const path = file+'.'+engine+'.dbsp';
      writeFileSync(path, JSON.stringify({ id: 'club-reference', name: 'Members', data: parser.convertToDBSP(meta) }));
      const project = JSON.parse(readFileSync(path,'utf8')).data;
      for (const n of counts) {
        const table = project.tables.find((t: any) => t.name === 'Members'+n);
        verify(table.data.map((r: any) => [r.ID,r.Cents]), n);
      }
      const samples = project.tables.find((t: any) => t.name === 'Samples');
      expect(samples.fields.some((f: any) => f.isPrimaryKey)).toBe(false);
      expect(samples.data.map((r: any) => r.Stamp)).toEqual(['2026-12-26 14:35:42','2026-03-29 00:00:00','14:35:42']);
      expect(samples.data[0].Paid).toBe('-123.4567');
      expect(project.queries.some((q: any) => q.name === 'LargeOrders')).toBe(false);
      if (engine === 'native') expect(meta.queries.find(q => q.name === 'LargeOrders')?.sql).toMatch(/sum\s*\(/i);
      const SQL = await initSqlJs();
      const db = new SQL.Database(await parser.exportToSqliteWasm(meta));
      try {
        for (const n of counts) verify(db.exec('SELECT ID,Cents FROM Members'+n)[0]?.values ?? [],n);
        expect(db.exec('PRAGMA foreign_key_check')).toEqual([]);
        expect(db.exec('PRAGMA foreign_key_list(Orders)')[0].values[0].slice(2,5)).toEqual(['Members501','MemberID','ID']);
        expect(db.exec('SELECT m.ID, SUM(o.Cents) FROM Members501 m JOIN Orders o ON m.ID=o.MemberID WHERE o.Cents>100000 GROUP BY m.ID')[0].values).toEqual([[2,300001]]);
      } finally { db.close(); }
    }, 20000);
  }
}

it('rejects a partial native read and accepts empty tables', async () => {
  const table = { name:'Members', columns:[{name:'ID',dataType:'Int32'}], rowCount:501, rows:Array(500).fill({ID:1}) };
  vi.mocked(accessInspectNativeOledb).mockResolvedValueOnce({tables:[table]});
  await expect(parser.inspectViaNativeOledb('test.mdb')).rejects.toThrow(/Members.*501.*500/);
  vi.mocked(accessInspectNativeOledb).mockResolvedValueOnce({tables:[{...table,rowCount:0,rows:[]}]});
  expect((await parser.inspectViaNativeOledb('test.mdb')).tables[0].rows).toEqual([]);
});

it('rejects a damaged file', async () => {
  await expect(parser.parseAccessBuffer(new ArrayBuffer(80), 'broken.mdb')).rejects.toThrow();
});

async function sample() {
  vi.mocked(accessInspectNativeOledb).mockResolvedValueOnce({
    tables: [{ name:'People',rowCount:1,columns:[
      {name:'Number',dataType:'Int64',isPrimaryKey:true},
      {name:'Amount',dataType:'Decimal'},
      {name:'Note',dataType:'String'},
      {name:'Missing',dataType:'String'},
    ],rows:[{Number:'9007199254740993',Amount:'-123.4567',Note:'',Missing:null}]}],
    queries:[{name:'Secret',sql:"SELECT 'never export literals'"},{name:'Unknown',sql:''}],
  });
  return parser.inspectViaNativeOledb('sample.mdb');
}

it('keeps exact integers, four decimals, empty text and SQL NULL distinct', async () => {
  const meta = await sample();
  const SQL = await initSqlJs();
  const db = new SQL.Database(await parser.exportToSqliteWasm(meta));
  try {
    expect(db.exec('SELECT * FROM People')[0].values).toEqual([['9007199254740993','-123.4567','',null]]);
  } finally { db.close(); }
  expect(parser.convertToDBSP(meta).queries).toEqual([]);
  const report = accessReview(meta,[]);
  expect(report.tables[0].selected).toBe(false);
  expect(report.queries.every(q => q.status === 'manuell prüfen')).toBe(true);
  expect(JSON.stringify(report)).not.toMatch(/9007199254740993|never export literals/);
});

it('blocks lossy values, composite keys, duplicate keys and orphans before export', async () => {
  const meta = await sample();
  const t = meta.tables[0];
  const row = t.rows[0];
  row.Number = Number.MAX_SAFE_INTEGER+1;
  await expect(parser.exportToSqliteWasm(meta)).rejects.toThrow(/People.Number.*Zeile 1/);
  row.Number = '42';
  t.columns[1].isPrimaryKey = true;
  expect(() => parser.convertToDBSP(meta)).toThrow(/Zusammengesetzter/);
  t.columns[1].isPrimaryKey = false;
  t.rows.push(row);
  t.rowCount++;
  expect(() => parser.convertToDBSP(meta)).toThrow(/doppelt/);
  t.rows.pop();
  t.rowCount--;
  meta.relationships.push({ name:'Orders', fromTable:'People',fromColumn:'Number',toTable:'Orders',toColumn:'Member' });
  expect(parser.convertToDBSP(meta).relationships).toEqual([]);
  meta.tables.push({ name:'Orders',isSystem:false,rowCount:1,rows:[{Member:'1'}],
    columns:[{name:'Member',accessType:'Int64',mappedType:'BIGINT'}] });
  await expect(parser.exportToSqliteWasm(meta)).rejects.toThrow(/Orders.Member.*Bezug/);
});

it.runIf(folder)('checks the supplied MDB password before exposing any table', async () => {
  const file = join(folder!, 'Protected.mdb');
  const bytes = () => Uint8Array.from(readFileSync(file)).buffer;
  await expect(parser.parseAccessBuffer(bytes(), file, 'wrong')).rejects.toThrow(/Passwort/);
  await expect(parser.parseAccessBuffer(bytes(), file)).rejects.toThrow(/Passwort/);
  expect((await parser.parseAccessBuffer(bytes(), file, 'fixture')).tableCount).toBe(1);
});

it('terminates the parser on cancellation and ignores pending data', async () => {
  const stop = vi.fn();
  vi.stubGlobal('Worker', class {
    postMessage() {}
    terminate = stop;
  });
  try {
    const controller = new AbortController();
    const pending = parser.parseAccessBuffer(new ArrayBuffer(16), 'cancel.mdb', undefined, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(stop).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});
