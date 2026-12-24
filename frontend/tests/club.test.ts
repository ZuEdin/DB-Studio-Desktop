import { expect, it } from 'vitest';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { AccessMdbParser } from '../features/access-migration/services/accessMdbParser';
import { DbType, type BackendConfig } from '../types';
import { generatePython } from '../utils/generators/pythonGenerator';

it('imports members and dues, creates forms and reports, and exports a SQLite API', () => {
  const data = AccessMdbParser.convertToDBSP({
    fileName: 'Club.accdb', fileSize: 40960, formatName: 'Access', formatVersion: 'ACE_16',
    pageSize: 4096, tableCount: 2, relationshipCount: 1, formCount: 0, reportCount: 0, queryCount: 0,
    queries: [], forms: [], reports: [],
    tables: [
      { name: 'Members', isSystem: false, primaryKey: 'id', rowCount: 1,
        columns: [
          { name: 'id', accessType: 'Long', mappedType: 'INT', isPrimaryKey: true },
          { name: 'surname', accessType: 'Text', mappedType: 'VARCHAR' },
        ], rows: [{ id: 1, surname: 'Müller' }] },
      { name: 'Dues', isSystem: false, primaryKey: 'id', rowCount: 1,
        columns: [
          { name: 'id', accessType: 'Long', mappedType: 'INT', isPrimaryKey: true },
          { name: 'member', accessType: 'Long', mappedType: 'INT' },
          { name: 'cents', accessType: 'Long', mappedType: 'INT' },
        ], rows: [{ id: 1, member: 1, cents: 4200 }] },
    ],
    relationships: [{ name: 'member_dues', fromTable: 'Members', fromColumn: 'id', toTable: 'Dues', toColumn: 'member' }],
  });
  expect(data.forms).toHaveLength(2);
  expect(data.reports).toHaveLength(2);
  expect(data.relationships).toHaveLength(1);
  expect(data.tables[1].data?.[0].cents).toBe(4200);
  const backendConfig = { projectName: 'Club', dbType: DbType.SQLite, language: 'python', port: 5050 } as BackendConfig;
  const files = generatePython(data.tables, data.relationships, [], backendConfig);
  expect(files.map(f => f.name)).toEqual(expect.arrayContaining(['main.py', 'requirements.txt', 'members.py', 'dues.py']));
  const out = process.env.CLUB_EXPORT;
  if (!out) return;
  mkdirSync(out, { recursive: true });
  for (const file of files) {
    const target = resolve(out, relative('Backend/Club', file.path));
    if (!target.startsWith(resolve(out) + (process.platform === 'win32' ? '\\' : '/'))) throw Error(file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  writeFileSync(join(out, 'Club.dbsp'), JSON.stringify({
    id: 'club-reference', name: 'Club', lastModified: Date.now(),
    data: { ...data, backendConfig, layout: [], tableGroups: [] },
  }));
  copyFileSync('../scripts/verify_club.py', join(out, 'verify_club.py'));
});
