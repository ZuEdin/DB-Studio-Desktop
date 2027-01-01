import { Table, VirtualFile, BackendConfig, Query, Relationship } from '../../../types/index';
import { buildAngularModelFiles } from './services/modelsTemplate';
import { buildAngularSeedContext } from './services/seedHelpers';
import { buildAngularApiServiceTemplate } from './services/apiServiceTemplate';
import { buildAngularAuthFiles } from './services/authTemplates';
import { buildAngularExportServiceTemplate, buildAngularFormulaEvaluatorTemplate } from './services/exportAndFormulaTemplates';
import { buildAngularMacroServiceTemplate } from './services/macroServiceTemplate';

export const generateAngularServices = (
  tables: Table[],
  queries: Query[],
  config: BackendConfig,
  appRoot: string,
  macros: any[] = [],
  relationships: Relationship[] = []
): VirtualFile[] => {
  const files: VirtualFile[] = [...buildAngularModelFiles(tables, queries, appRoot)];
  const useAuth = config.authConfig?.useUserLogin;

  const { STORES_DATA, querySqlEntries, queryFallbackEntries } = buildAngularSeedContext(tables, queries, relationships);

  files.push({
    name: 'api.service.ts',
    path: `${appRoot}/services/api.service.ts`,
    content: buildAngularApiServiceTemplate(config, STORES_DATA, querySqlEntries, queryFallbackEntries),
    language: 'typescript'
  });

  if (useAuth) {
    files.push(...buildAngularAuthFiles(appRoot));
  }

  files.push({
    name: 'export.service.ts',
    path: `${appRoot}/services/export.service.ts`,
    content: buildAngularExportServiceTemplate(),
    language: 'typescript'
  });

  files.push({
    name: 'macro.service.ts',
    path: `${appRoot}/services/macro.service.ts`,
    content: buildAngularMacroServiceTemplate(tables, queries, macros),
    language: 'typescript'
  });

  files.push({
    name: 'formulaEvaluator.ts',
    path: `${appRoot}/utils/formulaEvaluator.ts`,
    content: buildAngularFormulaEvaluatorTemplate(),
    language: 'typescript'
  });

  return files;
};
