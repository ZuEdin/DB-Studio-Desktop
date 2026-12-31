import { describe, expect, it } from 'vitest';
import {
  generateDotNetActionQueryFiles,
  generateLaravelActionQueryFiles,
  generateNodeActionQueryFiles,
  generatePythonActionQueryFiles,
} from '../utils/generators/makeTableBackend/actionQueriesBackendGenerator';
import { generatePythonMakeTableFiles } from '../utils/generators/makeTableBackend/pythonMakeTableGenerator';
import { generateNodeMakeTableFiles } from '../utils/generators/makeTableBackend/nodeMakeTableGenerator';
import { generateLaravelMakeTableFiles } from '../utils/generators/makeTableBackend/laravelMakeTableGenerator';
import { generateDotNetMakeTableFiles } from '../utils/generators/makeTableBackend/dotnetMakeTableGenerator';
import { generatePython } from '../utils/generators/pythonGenerator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateDotNet } from '../utils/generators/dotnetGenerator';
import { DbType, type BackendConfig, type Query, type Table } from '../types/index';

const tables: Table[] = [
  {
    id: 't_items',
    name: 'items',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
      { id: 'f_name', name: 'name', type: 'VARCHAR' },
    ],
  },
];

const queries: Query[] = [
  {
    id: 'q_del',
    type: 'DELETE',
    name: 'DeleteOld',
    targetTableId: 't_items',
    criteria: [{ id: 'c1', fieldId: 'f_name', operator: '=', value: 'old' }],
    allowAllRows: false,
  },
  {
    id: 'q_mt',
    type: 'MAKE_TABLE',
    name: 'ExportItems',
    sourceType: 'table',
    sourceId: 't_items',
    targetName: 'items_export',
    mode: 'recreate',
    backup: 'before',
    backupLimit: 3,
    directRun: false,
    roleGrants: [],
    projection: [
      { name: 'id', type: 'INTEGER', primary: true },
      { name: 'name', type: 'VARCHAR', primary: false },
    ],
  } as any,
];

const authConfig: BackendConfig = {
  projectName: 'SecureApp',
  port: 5000,
  frontendFramework: 'react',
  language: 'python',
  dbType: DbType.SQLite,
  dbConnection: '',
  useSwagger: false,
  authConfig: { useUserLogin: true } as any,
};

describe('Fail-Closed Backend Auth & JWT Verification (Audit B3)', () => {
  it('removes X-User-Role and dummy-jwt-token bypasses from all 4 ActionQuery & MakeTable generators', () => {
    const actionFiles = [
      generatePythonActionQueryFiles('backend', tables, queries).files[0].content,
      generateNodeActionQueryFiles('backend', tables, queries).files[0].content,
      generateLaravelActionQueryFiles('backend', tables, queries).files[0].content,
      generateDotNetActionQueryFiles('backend', 'SecureApp', tables, queries, authConfig)[0].content,
    ];
    const makeTableFiles = [
      generatePythonMakeTableFiles('backend', tables, [], queries, authConfig).files[0].content,
      generateNodeMakeTableFiles('backend', tables, [], queries, authConfig).files[0].content,
      generateLaravelMakeTableFiles('backend', tables, [], queries, authConfig).files.find((f) => f.name === 'MakeTableController.php')!.content,
      generateDotNetMakeTableFiles('backend', 'SecureApp', tables, [], queries, authConfig)[0].content,
    ];

    for (const code of [...actionFiles, ...makeTableFiles]) {
      expect(code.toLowerCase()).not.toContain('x-user-role');
      expect(code).not.toContain('dummy-jwt-token-for-');
      expect(code).toContain('JWT_SECRET');
      expect(code).toContain('HS256');
    }

    expect(actionFiles[0]).toContain('compare_digest');
    expect(actionFiles[1]).toContain('timingSafeEqual');
    expect(actionFiles[2]).toContain('hash_equals');
    expect(actionFiles[3]).toContain('FixedTimeEquals');
  });

  it('protects /api/* data endpoints with HS256 JWT middleware across all 4 stacks when useUserLogin is enabled', () => {
    const pyMain = generatePython(tables, [], queries, { ...authConfig, language: 'python' }).find((f) => f.name === 'main.py')?.content || '';
    const nodeServer = generateNodeJs(tables, [], queries, { ...authConfig, language: 'nodejs' }).find((f) => f.name === 'server.js')?.content || '';
    const laravelFiles = generateLaravel(tables, [], queries, { ...authConfig, language: 'laravel' });
    const laravelMw = laravelFiles.find((f) => f.name === 'JwtAuthMiddleware.php')?.content || '';
    const laravelBootstrap = laravelFiles.find((f) => f.name === 'app.php')?.content || '';
    const dotnetProgram = generateDotNet(tables, [], queries, { ...authConfig, language: 'dotnet' }).find((f) => f.name === 'Program.cs')?.content || '';

    expect(pyMain).toContain('require_jwt_auth_middleware');
    expect(pyMain).toContain('JWT_SECRET');
    expect(pyMain).toContain('status_code=401');

    expect(nodeServer).toContain("app.use('/api'");
    expect(nodeServer).toContain('JWT_SECRET');
    expect(nodeServer).toContain('timingSafeEqual');

    expect(laravelMw).toContain('JWT_SECRET');
    expect(laravelMw).toContain('hash_equals');
    expect(laravelBootstrap).toContain('JwtAuthMiddleware');

    expect(dotnetProgram).toContain('JWT_SECRET');
    expect(dotnetProgram).toContain('FixedTimeEquals');
    expect(dotnetProgram).toContain('StatusCode = 401');
  });
});
