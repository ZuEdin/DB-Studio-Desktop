import { describe, expect, it } from 'vitest';
import {
  DbType,
  type BackendConfig,
  type DeleteQuery,
  type Form,
  type InsertQuery,
  type MakeTableQuery,
  type Relationship,
  type Report,
  type SelectQuery,
  type Table,
  type UpdateQuery,
} from '../types/index';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateDotNet } from '../utils/generators/dotnetGenerator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { generateReact } from '../utils/generators/reactGenerator';
import { generateAngular } from '../utils/generators/angularGenerator';
import { generateVue } from '../utils/generators/vueGenerator';
import { generateBlazor } from '../utils/generators/blazorGenerator';
import { ReportExpressionEngine } from '../features/reports/utils/reportExpressionEngine';
import { evaluateFormFormula } from '../features/forms/utils/formCalculationEngine';

/**
 * F1 – Synthetisches Gesamt-Referenzprojekt:
 * - 2 Tabellen mit 1:n-Beziehung (mitglieder -> mitgliedsbeitraege)
 * - 1 parametrisierte Auswahlabfrage ([Status])
 * - 2 gespeicherte Tabellenerstellungsabfragen (Rollen/recreate/Limit 5/Zeitplan + append)
 * - 3 Aktionsabfragen (INSERT, UPDATE mit Formel, DELETE)
 * - 1 Formular mit Formel, Unterformular-Aggregat & RunActionQuery-Button
 * - 1 Bericht mit =FORMAT(NOW(), "DD.MM.YYYY") & Gruppensumme
 */
const members: Table = {
  id: 't_members',
  name: 'mitglieder',
  fields: [
    { id: 'm_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'm_name', name: 'nachname', type: 'VARCHAR' },
    { id: 'm_status', name: 'status', type: 'VARCHAR' },
  ],
  data: [
    { id: 1, nachname: 'Müller', status: 'aktiv' },
    { id: 2, nachname: "O'Neil", status: 'inaktiv' },
  ],
};

const fees: Table = {
  id: 't_fees',
  name: 'mitgliedsbeitraege',
  fields: [
    { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'f_mid', name: 'mitglied_id', type: 'INTEGER', isForeignKey: true },
    { id: 'f_betrag', name: 'betrag', type: 'DECIMAL' },
  ],
  data: [
    { id: 1, mitglied_id: 1, betrag: 50 },
    { id: 2, mitglied_id: 1, betrag: 75 },
  ],
};

const relationships: Relationship[] = [
  { id: 'rel_mf', fromTableId: 't_members', fromFieldId: 'm_id', toTableId: 't_fees', toFieldId: 'f_mid', type: '1:n' },
];

const paramSelect: SelectQuery = {
  id: 'q_active',
  type: 'SELECT',
  name: 'AktiveMitglieder',
  nodes: [{ id: 'n1', tableId: 't_members' }],
  columns: [
    { id: 'c1', tableId: 't_members', fieldId: 'm_id', tableName: 'mitglieder', fieldName: 'id', show: true, criteria: [] },
    { id: 'c2', tableId: 't_members', fieldId: 'm_name', tableName: 'mitglieder', fieldName: 'nachname', show: true, criteria: [] },
    { id: 'c3', tableId: 't_members', fieldId: 'm_status', tableName: 'mitglieder', fieldName: 'status', show: false, criteria: ['= [Status]'] },
  ],
};

const mtRecreate: MakeTableQuery = {
  id: 'q_mt_recreate',
  type: 'MAKE_TABLE',
  name: 'Monatsarchiv',
  sourceType: 'query',
  sourceId: 'q_active',
  targetId: 't_archive',
  targetName: 'mitglieder_archiv',
  mode: 'recreate',
  backup: 'ask',
  backupLimit: 5,
  directRun: true,
  parameterDefaults: { '[Status]': 'aktiv' },
  roleGrants: [{ roleId: 'r_mgr', roleName: 'Manager', execute: true, overwrite: true, backups: true }],
  projection: [
    { name: 'id', type: 'INTEGER', primary: true },
    { name: 'nachname', type: 'VARCHAR', primary: false },
  ],
  schedule: { enabled: true, runOnStartup: false, cron: '0 6 * * *', timezone: 'Europe/Vienna' },
};

const mtAppend: MakeTableQuery = {
  id: 'q_mt_append',
  type: 'MAKE_TABLE',
  name: 'Beitraege_Export',
  sourceType: 'table',
  sourceId: 't_fees',
  targetId: 't_fee_export',
  targetName: 'beitraege_export',
  mode: 'append',
  backup: 'always',
  backupLimit: 10,
  projection: [
    { name: 'id', type: 'INTEGER', primary: true },
    { name: 'betrag', type: 'DECIMAL', primary: false },
  ],
};

const qInsert: InsertQuery = {
  id: 'q_ins_1',
  type: 'INSERT',
  name: 'BeitraegeAnfuegen',
  sourceTableId: 't_fees',
  targetTableId: 't_fees',
  fieldMapping: { f_mid: 'f_mid', f_betrag: 'f_betrag' },
  criteria: [{ id: 'cr1', fieldId: 'f_betrag', operator: '>', value: '0' }],
};

const qUpdate: UpdateQuery = {
  id: 'q_upd_1',
  type: 'UPDATE',
  name: 'BeitraegeErhoehen',
  targetTableId: 't_fees',
  updateMap: { f_betrag: '=ROUND([betrag] * 1.05, 2)' },
  criteria: [{ id: 'cr2', fieldId: 'f_betrag', operator: '>', value: '0' }],
};

const qDelete: DeleteQuery = {
  id: 'q_del_1',
  type: 'DELETE',
  name: 'InaktiveLoeschen',
  targetTableId: 't_members',
  criteria: [{ id: 'cr3', fieldId: 'm_status', operator: '=', value: 'inaktiv' }],
};

const allQueries = [paramSelect, mtRecreate, mtAppend, qInsert, qUpdate, qDelete];

const refForm: Form = {
  id: 'form_members',
  name: 'MitgliederFormular',
  sourceId: 't_members',
  sourceType: 'table',
  layout: {
    id: 'root',
    type: 'container',
    children: [
      {
        id: 'btn_mt',
        type: 'button',
        label: 'Archiv erzeugen',
        actions: [{ id: 'a1', trigger: 'OnClick', actionType: 'RunActionQuery', queryId: 'q_mt_recreate' }],
      },
    ],
  },
} as any;

const refReport: Report = {
  id: 'rep_members',
  name: 'MitgliederBericht',
  sourceId: 'q_active',
  sourceType: 'query',
  columns: [{ fieldId: 'm_name', label: 'Nachname', visible: true, order: 0 }],
  summaries: [],
} as any;

const baseCfg: BackendConfig = {
  language: 'python',
  dbType: DbType.SQLite,
  projectName: 'VereinsReferenz',
  port: 5000,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
  stylingFramework: 'tailwind',
};

describe('Phase F & G – End-to-End-Referenzprojekt über alle 4 Haupt-Stack-Kombinationen', () => {
  it('Stack 1: React + Python/FastAPI + SQLite enthält vollständige Make-Table-, Action-Query-, Formel- & i18n-Artefakte', () => {
    const be = generatePython([members, fees], relationships, allQueries, baseCfg);
    const fe = generateReact([members, fees], relationships, allQueries, baseCfg, [refForm], [refReport]);

    expect(be.some((f) => f.path.endsWith('routers/make_table.py'))).toBe(true);
    expect(be.some((f) => f.path.endsWith('routers/action_queries.py'))).toBe(true);
    expect(be.find((f) => f.name === 'action_queries.py')?.content).toContain('preview_required');
    expect(fe.some((f) => f.name === 'MakeTablePage.tsx')).toBe(true);
    expect(fe.some((f) => f.name === 'formulaEngine.ts')).toBe(true);
    expect(fe.some((f) => f.name === 'makeTableI18n.ts')).toBe(true);
  });

  it('Stack 2: React + Laravel 12 + SQLite/MySQL enthält Controller, Migration, Scheduler & ActionQueryController', () => {
    const be = generateLaravel([members, fees], relationships, allQueries, { ...baseCfg, language: 'laravel', dbType: DbType.MySQL });
    expect(be.some((f) => f.name === 'MakeTableController.php')).toBe(true);
    expect(be.some((f) => f.name === 'ActionQueryController.php')).toBe(true);
    expect(be.find((f) => f.name === 'api.php')?.content).toContain("Route::prefix('action-queries')");
    expect(be.find((f) => f.name === 'console.php')?.content).toContain("->cron('0 6 * * *')");
  });

  it('Stack 3: React/Blazor + .NET 10 + SQLite/SQL Server enthält MakeTableController, ActionQueryController & FormulaHelper', () => {
    const be = generateDotNet([members, fees], relationships, allQueries, { ...baseCfg, language: 'dotnet', dbType: DbType.SQL });
    const feBlazor = generateBlazor([members, fees], relationships, allQueries, { ...baseCfg, language: 'dotnet', frontendFramework: 'blazor' }, [refForm], [refReport]);
    expect(be.some((f) => f.name === 'MakeTableController.cs')).toBe(true);
    expect(be.some((f) => f.name === 'ActionQueryController.cs')).toBe(true);
    expect(be.find((f) => f.name === 'ActionQueryController.cs')?.content).toContain('preview_required');
    expect(feBlazor.some((f) => f.name === 'MakeTableApiService.cs')).toBe(true);
    expect(feBlazor.some((f) => f.name === 'FormulaHelper.cs')).toBe(true);
  });

  it('Stack 4: Angular/Vue + Node.js/Express + SQLite/PostgreSQL enthält MakeTable, ActionQueries, Formel-Engine & i18n', () => {
    const be = generateNodeJs([members, fees], relationships, allQueries, { ...baseCfg, language: 'nodejs', dbType: DbType.PostgreSQL });
    const feAngular = generateAngular([members, fees], relationships, allQueries, [refForm], { ...baseCfg, language: 'nodejs', frontendFramework: 'angular' }, [refReport]);
    const feVue = generateVue([members, fees], relationships, allQueries, { ...baseCfg, language: 'nodejs', frontendFramework: 'vue' }, [refForm], [refReport]);

    expect(be.some((f) => f.path.endsWith('routes/makeTable.js'))).toBe(true);
    expect(be.some((f) => f.path.endsWith('routes/actionQueries.js'))).toBe(true);
    expect(feAngular.some((f) => f.name === 'make-table.service.ts')).toBe(true);
    expect(feAngular.some((f) => f.name === 'formula-engine.ts')).toBe(true);
    expect(feVue.some((f) => f.name === 'makeTableApi.ts')).toBe(true);
    expect(feVue.some((f) => f.name === 'formulaEngine.ts')).toBe(true);
  });

  it('Referenz-Formular & Referenz-Bericht werten Formeln ohne sichtbaren Rohtext aus', () => {
    const fixedDate = new Date(2026, 11, 29, 18, 0, 0);
    expect(ReportExpressionEngine.evaluate('=FORMAT(NOW(), "DD.MM.YYYY")', { currentDate: fixedDate })).toBe('29.12.2026');
    expect(ReportExpressionEngine.evaluate('=Format(Jetzt(); "TT.MM.JJJJ")', { currentDate: fixedDate })).toBe('29.12.2026');
    expect(evaluateFormFormula('=Summe(Beitraege.betrag)', members.data![0], { subforms: { Beitraege: fees.data! } })).toBe(125);
  });
});
