import { Table, VirtualFile, BackendConfig, Query, Report, Relationship } from '../../../types/index';
import { buildReactSeedContext } from './api/seedHelpers';
import { buildReactApiServiceTemplate } from './api/apiServiceTemplate';
import { buildReactTypesTemplate } from './api/typesTemplate';
import { buildReactExportHelperTemplate, buildReactFormulaEvaluatorTemplate } from './api/exportHelperTemplate';
import { buildReactMacroServiceTemplate } from './api/macroServiceTemplate';

export const generateReactApi = (
  tables: Table[],
  queries: Query[],
  config: BackendConfig,
  root: string,
  reports: Report[] = [],
  macros: any[] = [],
  relationships: Relationship[] = []
): VirtualFile[] => {
  const files: VirtualFile[] = [];
  const { STORES_DATA, querySqlEntries, queryFallbackEntries } = buildReactSeedContext(tables, queries, relationships);

  files.push({
    name: 'api.ts',
    path: `${root}/src/services/api.ts`,
    content: buildReactApiServiceTemplate(config, STORES_DATA, querySqlEntries, queryFallbackEntries),
    language: 'typescript'
  });

  files.push({
    name: 'types.ts',
    path: `${root}/src/types/index.ts`,
    content: buildReactTypesTemplate(tables, queries),
    language: 'typescript'
  });

  files.push({
    name: 'exportHelper.ts',
    path: `${root}/src/utils/exportHelper.ts`,
    content: buildReactExportHelperTemplate(),
    language: 'typescript'
  });

  files.push({
    name: 'formulaEvaluator.ts',
    path: `${root}/src/utils/formulaEvaluator.ts`,
    content: buildReactFormulaEvaluatorTemplate(),
    language: 'typescript'
  });

  files.push({
    name: 'macroService.ts',
    path: `${root}/src/services/macroService.ts`,
    content: buildReactMacroServiceTemplate(tables, queries, reports, macros),
    language: 'typescript'
  });

  return files;
};
