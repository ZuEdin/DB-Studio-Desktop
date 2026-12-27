// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { ExcelImportWizard } from '../features/tools/ExcelImportWizard';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { AccessMdbParser } from '../features/access-migration/services/accessMdbParser';
import { DbType, type BackendConfig, type Project, type Table } from '../types';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const members = [{ id: 1, surname: 'Müller' }, { id: 2, surname: "O'Neil" }];
const dues = [
  { id: 1, member: 1, cents: 4200 },
  { id: 2, member: 2, cents: 2500 },
  { id: 3, member: 1, cents: 375 },
];

async function importSheet(file: File, name: string): Promise<Table> {
  const container = document.createElement('div');
  const root = createRoot(container);
  const save = vi.fn();
  const click = async (label: string) => {
    const button = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes(label));
    expect(button?.disabled, label).toBe(false);
    await act(async () => { button!.click(); });
  };
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await act(async () => { root.render(createElement(ExcelImportWizard, { onSave: save, onClose: vi.fn() })); });
    const input = container.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.dynamicImportSettled();
    });
    await click(name);
    // Small numeric samples are suggested as ENUMs. Select integer fields explicitly.
    for (const cell of container.querySelectorAll('thead th')) {
      const field = cell.querySelector<HTMLInputElement>('input[type=text]')!;
      if (field.value === 'surname') continue;
      const type = cell.querySelector('select')!;
      await act(async () => {
        type.value = 'INTEGER';
        type.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    await click('sharedBtns.next');
    await click('finishImport');
    expect(save).toHaveBeenCalledTimes(1);
    return save.mock.calls[0][0];
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
}

function verifyClub(data: Project['data']) {
  const people = data.tables.find(table => table.name === 'Members')!;
  const payments = data.tables.find(table => table.name === 'Dues')!;
  expect(people.data).toEqual(members);
  expect(payments.data).toEqual(dues);
  expect(payments.data!.reduce((sum, row) => sum + row.cents, 0)).toBe(7075);
  expect(data.relationships).toMatchObject([{
    fromTableId: people.id, fromFieldId: people.fields.find(f => f.name === 'id')!.id,
    toTableId: payments.id, toFieldId: payments.fields.find(f => f.name === 'member')!.id,
  }]);
  expect(data.forms).toHaveLength(2);
  expect(data.reports).toHaveLength(2);
}

const restoredDir = process.env.CLUB_RESTORED;
it.skipIf(restoredDir)('imports both Excel sheets into the club template and exports a SQLite API', async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(members), 'Members');
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(dues), 'Dues');
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const file = new File([bytes], 'Club.xlsx');
  const people = await importSheet(file, 'Members');
  const payments = await importSheet(file, 'Dues');
  expect(people.data).toEqual(members);
  expect(payments.data).toEqual(dues);
  // Reuse the Access metadata fixture for field types, forms, reports and relationship.

  const data = AccessMdbParser.convertToDBSP({
    fileName: 'Club.accdb', fileSize: 40960, formatName: 'Access', formatVersion: 'ACE_16',
    pageSize: 4096, tableCount: 2, relationshipCount: 1, formCount: 0, reportCount: 0, queryCount: 0,
    queries: [], forms: [], reports: [],
    tables: [
      { name: 'Members', isSystem: false, primaryKey: 'id', rowCount: people.data!.length,
        columns: [
          { name: 'id', accessType: 'Long', mappedType: 'INT', isPrimaryKey: true },
          { name: 'surname', accessType: 'Text', mappedType: 'VARCHAR' },
        ], rows: people.data! },
      { name: 'Dues', isSystem: false, primaryKey: 'id', rowCount: payments.data!.length,
        columns: [
          { name: 'id', accessType: 'Long', mappedType: 'INT', isPrimaryKey: true },
          { name: 'member', accessType: 'Long', mappedType: 'INT' },
          { name: 'cents', accessType: 'Long', mappedType: 'INT' },
        ], rows: payments.data! },
    ],
    relationships: [{ name: 'member_dues', fromTable: 'Members', fromColumn: 'id', toTable: 'Dues', toColumn: 'member' }],
  });
  const backendConfig: BackendConfig = {
    projectName: 'Club', dbType: DbType.SQLite, language: 'python', port: 5050,
    dbConnection: '', useSwagger: true, frontendFramework: 'react',
  };
  const project: Project = {
    id: 'club-reference', name: 'Club', lastModified: Date.now(),
    data: { ...data, backendConfig, layout: [], tableGroups: [] },
  };
  const out = process.env.CLUB_EXPORT;
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'Club.xlsx'), new Uint8Array(bytes));
  }
  exportClub(project, out);
});

it.runIf(restoredDir)('generates the standalone API from the restored copy', () => {
  const load = (name: string): Project => JSON.parse(readFileSync(join(restoredDir!, name), 'utf8'));
  const original = load('Club.dbsp');
  const restored = load('Club.restored.dbsp');
  expect(restored.id).not.toBe(original.id);
  expect(restored.data).toEqual(original.data);
  const standalone = join(restoredDir!, 'standalone');
  exportClub(restored, standalone);
  copyFileSync(join(restoredDir!, 'Club.xlsx'), join(standalone, 'Club.xlsx'));
  copyFileSync('../docs/Vereinsdemo.md', join(standalone, 'README.md'));
});

function exportClub(project: Project, out?: string) {
  const { data } = project;
  verifyClub(data);
  const files = generatePython(data.tables, data.relationships, data.queries, data.backendConfig);
  const router = files.find(f => f.path.endsWith('/routers/queries.py'))!.content;
  expect(router).toContain('AbfrageDues');
  expect(router).not.toContain('{safeName}');
  expect(files.map(f => f.name)).toEqual(expect.arrayContaining(['main.py', 'requirements.txt', 'members.py', 'dues.py']));
  // D4: Verify SQLite FK pragma, FK validation on POST/PUT, and 409 delete guard
  const dbPy = files.find(f => f.path.endsWith('/config/database.py'))!.content;
  expect(dbPy).toContain('PRAGMA foreign_keys=ON');
  const duesModel = files.find(f => f.path.endsWith('/models/dues.py'))!.content;
  expect(duesModel).toContain('ForeignKey("members.id", ondelete="RESTRICT")');
  const duesRouter = files.find(f => f.path.endsWith('/routers/dues.py'))!.content;
  expect(duesRouter).toContain('_validate_foreign_keys');
  expect(duesRouter).toContain('status_code=400');
  const membersRouter = files.find(f => f.path.endsWith('/routers/members.py'))!.content;
  expect(membersRouter).toContain('status_code=409');
  expect(membersRouter).toContain('Cannot delete Members while referenced by Dues');
  if (!out) return;
  mkdirSync(out, { recursive: true });
  for (const file of files) {
    const target = resolve(out, relative('Backend/Club', file.path));
    if (!target.startsWith(resolve(out) + (process.platform === 'win32' ? '\\' : '/'))) throw Error(file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  writeFileSync(join(out, 'Club.dbsp'), JSON.stringify(project));
  copyFileSync('../scripts/verify_club.py', join(out, 'verify_club.py'));
}

it('E3: produces byte-identical files across repeated exports and isolates model field changes', () => {
  const clubTables: Table[] = [
    {
      id: 't_members',
      name: 'Members',
      fields: [
        { id: 'f_m_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_m_name', name: 'surname', type: 'VARCHAR' as any },
      ],
      data: members,
    },
    {
      id: 't_dues',
      name: 'Dues',
      fields: [
        { id: 'f_d_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_d_member', name: 'member', type: 'INTEGER' as any },
        { id: 'f_d_cents', name: 'cents', type: 'INTEGER' as any },
      ],
      data: dues,
    },
  ];
  const clubRels = [{
    id: 'rel_1',
    fromTableId: 't_members',
    fromFieldId: 'f_m_id',
    toTableId: 't_dues',
    toFieldId: 'f_d_member',
    type: '1:N' as any,
    referentialIntegrity: true,
  }];
  const cfg: BackendConfig = {
    projectName: 'Club', dbType: DbType.SQLite, language: 'python', port: 5050,
    dbConnection: '', useSwagger: true, frontendFramework: 'react',
  };

  const run1 = generatePython(clubTables, clubRels, [], cfg);
  const run2 = generatePython(clubTables, clubRels, [], cfg);

  expect(run1.map(f => f.path)).toEqual(run2.map(f => f.path));
  for (let i = 0; i < run1.length; i++) {
    expect(run1[i].content, run1[i].path).toBe(run2[i].content);
  }

  // Add a model field to Members and verify only Members model/schema/seed change
  const updatedTables = structuredClone(clubTables);
  updatedTables[0].fields.push({ id: 'f_m_email', name: 'email', type: 'VARCHAR' as any, allowNull: true });
  const run3 = generatePython(updatedTables, clubRels, [], cfg);
  const changedPaths = run3
    .filter((f, idx) => f.content !== run1[idx]?.content)
    .map(f => f.path)
    .sort();
  expect(changedPaths).toEqual([
    'Backend/Club/models/members.py',
    'Backend/Club/schemas/members.py',
    'Backend/Club/seed.sql',
  ]);
});

it('E2: generates a deterministic, standalone Laravel 11 API with migrations, FK checks and delete guard', () => {
  const clubTables: Table[] = [
    {
      id: 't_members',
      name: 'Members',
      fields: [
        { id: 'f_m_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_m_name', name: 'surname', type: 'VARCHAR' as any },
      ],
      data: members,
    },
    {
      id: 't_dues',
      name: 'Dues',
      fields: [
        { id: 'f_d_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
        { id: 'f_d_member', name: 'member', type: 'INTEGER' as any },
        { id: 'f_d_cents', name: 'cents', type: 'INTEGER' as any },
      ],
      data: dues,
    },
  ];
  const clubRels = [{
    id: 'rel_1',
    fromTableId: 't_members',
    fromFieldId: 'f_m_id',
    toTableId: 't_dues',
    toFieldId: 'f_d_member',
    type: '1:N' as any,
    referentialIntegrity: true,
  }];
  const cfg: BackendConfig = {
    projectName: 'Club', dbType: DbType.SQLite, language: 'php', port: 8000,
    dbConnection: '', useSwagger: false, frontendFramework: 'react',
  };

  const run1 = generateLaravel(clubTables, clubRels, [], cfg);
  const run2 = generateLaravel(clubTables, clubRels, [], cfg);
  expect(run1.map(f => f.path)).toEqual(run2.map(f => f.path));
  for (let i = 0; i < run1.length; i++) {
    expect(run1[i].content, run1[i].path).toBe(run2[i].content);
  }
  expect(run1.map(f => f.name)).toEqual(expect.arrayContaining([
    'composer.json', 'artisan', 'app.php', 'index.php', 'Controller.php',
    '.env.example', 'Members.php', 'Dues.php', 'MembersController.php', 'DuesController.php', 'DatabaseSeeder.php',
  ]));

  const out = process.env.LARAVEL_EXPORT;
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const file of run1) {
      const target = resolve(out, relative('Backend/Club', file.path));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, file.content);
    }
  }
});
