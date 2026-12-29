import { describe, expect, it } from 'vitest';
import { DbType, type BackendConfig, type MakeTableQuery, type Table } from '../types/index';
import { generateReact } from '../utils/generators/reactGenerator';
import { generateAngular } from '../utils/generators/angularGenerator';
import { generateVue } from '../utils/generators/vueGenerator';
import { generateBlazor } from '../utils/generators/blazorGenerator';

const sampleTable: Table = {
  id: 't_m',
  name: 'mitglieder',
  fields: [
    { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
    { id: 'f_name', name: 'nachname', type: 'VARCHAR' },
  ],
  data: [{ id: 1, nachname: 'Müller' }],
};

const makeTableQuery: MakeTableQuery = {
  id: 'q_mt_1',
  type: 'MAKE_TABLE',
  name: 'Archiv_Mitglieder',
  sourceType: 'table',
  sourceId: 't_m',
  targetId: 't_arch',
  targetName: 'mitglieder_archiv',
  mode: 'recreate',
  backup: 'ask',
  backupLimit: 5,
  directRun: true,
  projection: [{ name: 'id', type: 'INTEGER', primary: true }],
};

const cfg: BackendConfig = {
  language: 'python',
  dbType: DbType.SQLite,
  projectName: 'DemoApp',
  port: 5000,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
  stylingFramework: 'tailwind',
};

describe('Phase E – Generierte Frontends (Abfragen, Formulare, Berichte & i18n)', () => {
  it('React: erzeugt MakeTablePage, /make-table/:id Route, eigenes Sidebar-Symbol, portable Formel-Engine & i18n', () => {
    const files = generateReact([sampleTable], [], [makeTableQuery], cfg);
    const app = files.find((f) => f.name === 'App.tsx');
    const sidebar = files.find((f) => f.name === 'Sidebar.tsx');
    const page = files.find((f) => f.name === 'MakeTablePage.tsx');
    const formula = files.find((f) => f.name === 'formulaEngine.ts');
    const i18nFile = files.find((f) => f.name === 'makeTableI18n.ts');
    const evaluator = files.find((f) => f.name === 'formulaEvaluator.ts');

    expect(app?.content).toContain('/make-table/:id');
    expect(sidebar?.content).toContain('TableProperties');
    expect(sidebar?.content).toContain(`/make-table/${makeTableQuery.id}`);
    expect(page?.content).toContain('normalizeApiRoot');
    expect(page?.content).toContain("API_ROOT + '/make-table'");
    expect(page?.content).not.toContain("API_BASE + '/api/make-table'");
    expect(page?.content).toContain('trReason');
    expect(formula?.content).toContain('export function evaluateFormula');
    expect(formula?.content).toContain('toCanonicalFormula');
    expect(i18nFile?.content).toContain('reason_already_running');
    expect(evaluator?.content).toContain("from './formulaEngine'");
  });

  it('Angular: erzeugt MakeTableService, portable Formel-Engine & i18n-Wörterbuch', () => {
    const files = generateAngular([sampleTable], [], [makeTableQuery], [], { ...cfg, frontendFramework: 'angular' });
    const svc = files.find((f) => f.name === 'make-table.service.ts');
    const formula = files.find((f) => f.name === 'formula-engine.ts');
    const i18nFile = files.find((f) => f.name === 'make-table-i18n.ts');
    expect(svc?.content).toContain('/backups/');
    expect(svc?.content).toContain('/history');
    expect(formula?.content).toContain('export function evaluateFormula');
    expect(i18nFile?.content).toContain('reason_denied');
  });

  it('Vue: erzeugt makeTableApi, portable Formel-Engine & i18n-Wörterbuch', () => {
    const files = generateVue([sampleTable], [], [makeTableQuery], { ...cfg, frontendFramework: 'vue' });
    const api = files.find((f) => f.name === 'makeTableApi.ts');
    const formula = files.find((f) => f.name === 'formulaEngine.ts');
    const i18nFile = files.find((f) => f.name === 'makeTableI18n.ts');
    expect(api?.content).toContain('normalizeApiRoot');
    expect(api?.content).toContain("API_ROOT + '/make-table'");
    expect(api?.content).not.toContain("API_BASE + '/api/make-table'");
    expect(formula?.content).toContain('export function evaluateFormula');
    expect(i18nFile?.content).toContain('reason_schema');
  });

  it('Blazor: erzeugt FormulaHelper.cs (inkl. FORMAT/NOW) & MakeTableApiService.cs', () => {
    const files = generateBlazor([sampleTable], [], [makeTableQuery], { ...cfg, frontendFramework: 'blazor' });
    const formula = files.find((f) => f.name === 'FormulaHelper.cs');
    const svc = files.find((f) => f.name === 'MakeTableApiService.cs');
    expect(formula?.content).toContain('public static class FormulaHelper');
    expect(formula?.content).toContain('JJJJ');
    expect(svc?.content).toContain('api/make-table/');
    expect(svc?.content).toContain('RestoreAsync');
  });
});
