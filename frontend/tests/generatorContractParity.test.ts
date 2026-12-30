import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  DbType,
  type BackendConfig,
  type DeleteQuery,
  type MakeTableQuery,
  type Relationship,
  type SelectQuery,
  type Table,
} from '../types/index';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { generateDotNet } from '../utils/generators/dotnetGenerator';
import { toCleanSnakeCase } from '../utils/cleanCodeNaming';

const kundenTable: Table = {
  id: 't_kunden',
  name: 'kunden',
  fields: [
    { id: 'f_kid', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'f_kname', name: 'nachname', type: 'VARCHAR', allowNull: false },
  ],
  data: [
    { id: 1, nachname: 'Gruber' },
    { id: 2, nachname: 'Bauer' },
  ],
};

const bestellungenTable: Table = {
  id: 't_bestellungen',
  name: 'bestellungen',
  fields: [
    { id: 'f_bid', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'f_bkid', name: 'kunde_id', type: 'INTEGER', allowNull: false },
    { id: 'f_betrag', name: 'betrag_eur', type: 'CURRENCY', allowNull: false },
  ],
  data: [{ id: 10, kunde_id: 1, betrag_eur: 149.9 }],
};

const relKundeBestellungen: Relationship = {
  id: 'r_kb',
  fromTableId: 't_kunden',
  fromFieldId: 'f_kid',
  toTableId: 't_bestellungen',
  toFieldId: 'f_bkid',
  type: '1:N',
  onDelete: 'RESTRICT',
};

const activeOrdersQuery: SelectQuery = {
  id: 'q_orders',
  type: 'SELECT',
  name: 'BestellUebersicht',
  nodes: [{ id: 'n1', tableId: 't_bestellungen' }],
  columns: [
    { id: 'c1', tableId: 't_bestellungen', fieldId: 'f_bid', tableName: 'bestellungen', fieldName: 'id', show: true, criteria: [] },
    { id: 'c2', tableId: 't_bestellungen', fieldId: 'f_betrag', tableName: 'bestellungen', fieldName: 'betrag_eur', show: true, criteria: [] },
  ],
};

const archiveMakeTable: MakeTableQuery = {
  id: 'q_mt_orders',
  type: 'MAKE_TABLE',
  name: 'Bestellungen_Archiv',
  sourceType: 'query',
  sourceId: 'q_orders',
  targetId: 't_orders_archive',
  targetName: 'bestellungen_archiv',
  mode: 'recreate',
  allowEmpty: false,
  directRun: true,
  backup: 'always',
  backupLimit: 5,
  parameterDefaults: {},
  roleGrants: [{ roleId: 'r_admin', roleName: 'Admin', execute: true, overwrite: true, backups: true }],
  projection: [
    { name: 'id', type: 'INTEGER', primary: true },
    { name: 'betrag_eur', type: 'CURRENCY', primary: false },
  ],
};

const cleanupDeleteQuery: DeleteQuery = {
  id: 'q_del_zero',
  type: 'DELETE',
  name: 'NullBestellungenLoeschen',
  targetTableId: 't_bestellungen',
  criteria: [{ id: 'c_del_1', fieldId: 'f_betrag', operator: '=', value: '0' }],
};

const baseConfig: BackendConfig = {
  language: 'python',
  dbType: DbType.SQLite,
  projectName: 'ContractParityApp',
  port: 5050,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
  stylingFramework: 'tailwind',
  authConfig: {
    useUserLogin: true,
    useWindowsAuth: false,
    useAdGroups: false,
    devBypass: false,
    isMobileReady: false,
  },
};

function concatGeneratedCode(files: { path: string; content: string }[]): string {
  return files.map((f) => `/* ${f.path} */\n${f.content}`).join('\n');
}

describe('Etappe 4.1 – Technologieübergreifende Contract-Parität (.NET, Laravel, FastAPI, Node.js)', () => {
  const tables = [kundenTable, bestellungenTable];
  const relationships = [relKundeBestellungen];
  const queries = [activeOrdersQuery, archiveMakeTable, cleanupDeleteQuery];

  const stacks = [
    {
      name: 'Python/FastAPI',
      files: generatePython(tables, relationships, queries, { ...baseConfig, language: 'python' }),
    },
    {
      name: 'Laravel 12',
      files: generateLaravel(tables, relationships, queries, { ...baseConfig, language: 'laravel' as any }),
    },
    {
      name: 'Node/Express',
      files: generateNodeJs(tables, relationships, queries, { ...baseConfig, language: 'nodejs' }),
    },
    {
      name: '.NET 10',
      files: generateDotNet(tables, relationships, queries, { ...baseConfig, language: 'dotnet' }),
    },
  ];

  if (process.env.CONTRACT_EXPORT) {
    it('exports isolated applications for the live HTTP tests', () => {
      const root = process.env.CONTRACT_EXPORT!;
      mkdirSync(root, { recursive: true });
      writeFileSync(join(root, 'ContractParityApp.dbsp'), JSON.stringify({
        formatVersion: '2.0', id: 'contract-parity', name: baseConfig.projectName,
        data: { tables, relationships, queries, forms: [], reports: [] },
      }));
      stacks.forEach(({ files }, i) => {
        const dir = join(root, ['python', 'laravel', 'node', 'dotnet'][i]);
        for (const file of files) {
          const path = join(dir, file.path);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, file.content);
        }
      });
    });
  }

  it.each(stacks)('$name stellt alle Vertrags-Endpunkte (Make-Table, Target-Data, Backups, History & Action-Queries) bereit', ({ files }) => {
    const bundle = concatGeneratedCode(files);
    expect(bundle).toContain('make-table');
    expect(bundle).toContain('target-data');
    expect(bundle).toContain('backups');
    expect(bundle).toContain('restore');
    expect(bundle).toContain('history');
    expect(bundle).toContain('action-queries');
  });

  it.each(stacks)('$name enthält die 4 Systemtabellen für Metadaten, Backups, Audit und Locks', ({ files }) => {
    const bundle = concatGeneratedCode(files);
    expect(bundle).toContain('_dbstudio_make_table_meta');
    expect(bundle).toContain('_dbstudio_make_table_backups');
    expect(bundle).toContain('_dbstudio_make_table_audit');
    expect(bundle).toContain('_dbstudio_make_table_locks');
  });

  it.each(stacks)('$name bildet beide Entitäten in zielsprachgerechter Konvention ab', ({ name, files }) => {
    const bundle = concatGeneratedCode(files);
    if (name === '.NET 10') {
      expect(bundle).toContain('Kunden');
      expect(bundle).toContain('Bestellungen');
    } else {
      expect(bundle).toContain('kunden');
      expect(bundle).toContain('bestellungen');
      expect(bundle).toContain('kunde_id');
      expect(bundle).toContain('betrag_eur');
    }
  });

  it('B8 – strikt case-sensitive Namensparität zwischen GUI (cleanCodeNaming.ts) und Rust-CLI (templates.rs)', () => {
    const vectors: [string, 'tbl' | 'col', string][] = [
      ['KundenÜbersicht', 'tbl', 'kunden_uebersicht'],
      ['Straße & Hausnr.', 'col', 'strasse_hausnr'],
      ['HTTPResponse', 'col', 'http_response'],
      ['123Kunden', 'tbl', 'tbl_123_kunden'],
      ['Select', 'col', 'col_select'],
      ['Order', 'tbl', 'tbl_order'],
      ['class', 'col', 'col_class'],
      ['return', 'col', 'col_return'],
    ];
    for (const [raw, prefix, expected] of vectors) {
      expect(toCleanSnakeCase(raw, prefix)).toBe(expected);
    }
  });
});
