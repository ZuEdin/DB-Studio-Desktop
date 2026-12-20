import { Table, Relationship, Query, BackendConfig, VirtualFile, DbType } from '../../types/index';
import { generateDatabaseScripts } from './databaseGenerator';
import {
  generatePhpComposerFile,
  generatePhpDatabaseFile,
  generatePhpEnvFiles
} from './php/databaseConfig';
import {
  generatePhpBaseModel,
  generatePhpTableModelsAndControllers
} from './php/modelsAndControllers';
import {
  generatePhpQueriesController,
  generatePhpSyncController
} from './php/queriesAndSync';
import {
  generatePhpRouterFile,
  generatePhpAuthControllerFile,
  generatePhpHtaccessAndReadme
} from './php/routerAndAuth';

export const generatePhp = (
  tables: Table[],
  rawRelationships: Relationship[],
  queries: Query[],
  config: BackendConfig
): VirtualFile[] => {
  const relationships = rawRelationships.filter(
    (rel, index, self) =>
      index ===
      self.findIndex(
        r =>
          r.fromTableId === rel.fromTableId &&
          r.fromFieldId === rel.fromFieldId &&
          r.toTableId === rel.toTableId &&
          r.toFieldId === rel.toFieldId
      )
  );

  const files: VirtualFile[] = [];
  const root = `Backend/${config.projectName}`;
  const isNoSql = config.dbType === DbType.NoSQL;

  files.push(generatePhpComposerFile(root, config));
  files.push(generatePhpDatabaseFile(root, config));
  files.push(...generatePhpEnvFiles(root, config));
  files.push(generatePhpBaseModel(root, isNoSql));
  files.push(...generatePhpTableModelsAndControllers(root, tables, isNoSql));

  const queriesController = generatePhpQueriesController(root, queries);
  if (queriesController) {
    files.push(queriesController);
  }

  files.push(generatePhpSyncController(root, tables));
  files.push(generatePhpRouterFile(root, config));

  const dbScripts = generateDatabaseScripts(tables, relationships, config, queries);
  const sqlFile = dbScripts.find(f => f.name === 'schema.sql');
  if (sqlFile) {
    files.push({
      name: 'schema.sql',
      path: `${root}/database/schema.sql`,
      content: sqlFile.content,
      language: 'sql'
    });
    files.push({
      name: 'seed.sql',
      path: `${root}/database/seed.sql`,
      content: sqlFile.content,
      language: 'sql'
    });
  }

  if (config.authConfig?.useUserLogin) {
    files.push(generatePhpAuthControllerFile(root));
  }

  files.push(...generatePhpHtaccessAndReadme(root, config));

  return files;
};
