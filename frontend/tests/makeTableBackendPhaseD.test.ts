import { describe, expect, it } from 'vitest';
import { DbType, type BackendConfig, type MakeTableQuery, type SelectQuery, type Table } from '../types/index';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateDotNet } from '../utils/generators/dotnetGenerator';
import { getMakeTableUnsupportedStackNotice } from '../utils/generators/makeTableBackend/sharedSpec';

const membersTable: Table = {
  id: 't_members',
  name: 'mitglieder',
  fields: [
    { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'f_name', name: 'nachname', type: 'VARCHAR' },
    { id: 'f_status', name: 'status', type: 'VARCHAR' },
  ],
  data: [
    { id: 1, nachname: 'Müller', status: 'aktiv' },
    { id: 2, nachname: "O'Neil", status: 'inaktiv' },
  ],
};

const filterQuery: SelectQuery = {
  id: 'q_active',
  type: 'SELECT',
  name: 'AktiveMitglieder',
  nodes: [{ id: 'n1', tableId: 't_members' }],
  columns: [
    { id: 'c1', tableId: 't_members', fieldId: 'f_id', tableName: 'mitglieder', fieldName: 'id', show: true, criteria: [] },
    { id: 'c2', tableId: 't_members', fieldId: 'f_name', tableName: 'mitglieder', fieldName: 'nachname', show: true, criteria: [] },
    { id: 'c3', tableId: 't_members', fieldId: 'f_status', tableName: 'mitglieder', fieldName: 'status', show: false, criteria: ['= [Status]'] },
  ],
};

const makeTableQuery: MakeTableQuery = {
  id: 'q_mt_archive',
  type: 'MAKE_TABLE',
  name: 'Archiv_Erstellen',
  sourceType: 'query',
  sourceId: 'q_active',
  targetId: 't_archive',
  targetName: 'mitglieder_archiv',
  mode: 'recreate',
  allowEmpty: false,
  directRun: true,
  backup: 'ask',
  backupLimit: 5,
  parameterDefaults: { '[Status]': 'aktiv' },
  roleGrants: [{ roleId: 'r2', roleName: 'Manager', execute: true, overwrite: true, backups: true }],
  projection: [
    { name: 'id', type: 'INTEGER', primary: true },
    { name: 'nachname', type: 'VARCHAR', primary: false },
  ],
  schedule: { enabled: true, runOnStartup: false, cron: '0 6 * * *', timezone: 'Europe/Vienna' },
};

const baseConfig: BackendConfig = {
  language: 'python',
  dbType: DbType.SQLite,
  projectName: 'VereinsTest',
  port: 5000,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
  stylingFramework: 'tailwind',
};

describe('Phase D – Backend-Vertrag & Generierte Backends für Tabellenerstellungsabfragen', () => {
  it('liefert klaren Phase-4B-Hinweis für nicht unterstützte Spezial-Stacks und null für Phase-4A-Backends', () => {
    expect(getMakeTableUnsupportedStackNotice('python', [makeTableQuery])).toBeNull();
    expect(getMakeTableUnsupportedStackNotice('laravel', [makeTableQuery])).toBeNull();
    expect(getMakeTableUnsupportedStackNotice('dotnet', [makeTableQuery])).toBeNull();
    expect(getMakeTableUnsupportedStackNotice('nodejs', [makeTableQuery])).toBeNull();
    expect(getMakeTableUnsupportedStackNotice('wordpress', [makeTableQuery])).toContain('Phase 4B');
    expect(getMakeTableUnsupportedStackNotice('wordpress', [filterQuery])).toBeNull();
  });

  it('generiert alle 7 REST-Endpunkte, 4 Systemtabellen, Locks, Backups & Audit in Python/FastAPI', () => {
    const files = generatePython([membersTable], [], [filterQuery, makeTableQuery], baseConfig);
    const mtFile = files.find((f) => f.path.endsWith('routers/make_table.py'));
    const mainFile = files.find((f) => f.name === 'main.py');
    expect(mtFile).toBeDefined();
    expect(mainFile?.content).toContain('makeTableRouter');
    for (const token of [
      '/api/make-table',
      '/{query_id}/preview',
      '/{query_id}/execute',
      '/{query_id}/backups',
      '/{query_id}/backups/{backup_id}/restore',
      '/{query_id}/history',
      '_dbstudio_make_table_meta',
      '_dbstudio_make_table_backups',
      '_dbstudio_make_table_locks',
      '_dbstudio_make_table_audit',
      'already_running',
      '%Y%m%d_%H%M%S',
    ]) {
      expect(mtFile!.content).toContain(token);
    }
  });

  it('generiert alle 7 REST-Endpunkte, Systemtabellen, Locks, Backups & Audit in Node.js/Express', () => {
    const files = generateNodeJs([membersTable], [], [filterQuery, makeTableQuery], { ...baseConfig, language: 'nodejs' });
    const mtFile = files.find((f) => f.path.endsWith('routes/makeTable.js'));
    expect(mtFile).toBeDefined();
    for (const token of [
      '/:id/preview',
      '/:id/execute',
      '/:id/backups',
      '/:id/backups/:backupId/restore',
      '/:id/history',
      '_dbstudio_make_table_meta',
      '_dbstudio_make_table_backups',
      '_dbstudio_make_table_locks',
      '_dbstudio_make_table_audit',
      'already_running',
    ]) {
      expect(mtFile!.content).toContain(token);
    }
  });

  it('generiert Controller, Migration, API-Routen und Scheduler in Laravel 12', () => {
    const files = generateLaravel([membersTable], [], [filterQuery, makeTableQuery], { ...baseConfig, language: 'laravel' });
    const ctrl = files.find((f) => f.name === 'MakeTableController.php');
    const mig = files.find((f) => f.name.includes('create_dbstudio_make_table_system_tables'));
    const api = files.find((f) => f.name === 'api.php');
    const consolePhp = files.find((f) => f.name === 'console.php');
    expect(ctrl).toBeDefined();
    expect(mig).toBeDefined();
    expect(api?.content).toContain("Route::prefix('make-table')");
    expect(consolePhp?.content).toContain("->cron('0 6 * * *')");
    for (const tbl of ['_dbstudio_make_table_meta', '_dbstudio_make_table_backups', '_dbstudio_make_table_locks', '_dbstudio_make_table_audit']) {
      expect(mig!.content).toContain(tbl);
    }
  });

  it('generiert MakeTableController.cs mit allen 7 Endpunkten & 4 Systemtabellen in .NET 10', () => {
    const files = generateDotNet([membersTable], [], [filterQuery, makeTableQuery], { ...baseConfig, language: 'dotnet' });
    const ctrl = files.find((f) => f.name === 'MakeTableController.cs');
    expect(ctrl).toBeDefined();
    for (const token of [
      '[Route("api/make-table")]',
      '[HttpPost("{id}/preview")]',
      '[HttpPost("{id}/execute")]',
      '[HttpGet("{id}/backups")]',
      '[HttpPost("{id}/backups/{backupId}/restore")]',
      '[HttpDelete("{id}/backups/{backupId}")]',
      '[HttpGet("{id}/history")]',
      '_dbstudio_make_table_meta',
      '_dbstudio_make_table_backups',
      '_dbstudio_make_table_locks',
      '_dbstudio_make_table_audit',
    ]) {
      expect(ctrl!.content).toContain(token);
    }
  });

  it('erzeugt keine Make-Table-Dateien, wenn das Projekt keine MAKE_TABLE-Abfragen enthält', () => {
    expect(generatePython([membersTable], [], [filterQuery], baseConfig).some((f) => f.name === 'make_table.py')).toBe(false);
    expect(generateNodeJs([membersTable], [], [filterQuery], baseConfig).some((f) => f.name === 'makeTable.js')).toBe(false);
    expect(generateLaravel([membersTable], [], [filterQuery], baseConfig).some((f) => f.name === 'MakeTableController.php')).toBe(false);
    expect(generateDotNet([membersTable], [], [filterQuery], baseConfig).some((f) => f.name === 'MakeTableController.cs')).toBe(false);
  });
});
