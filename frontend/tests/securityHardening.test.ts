import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { DbType, type BackendConfig, type Table } from '../types/index';
import { generateLaravel } from '../utils/generators/laravelGenerator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { generatePhp } from '../utils/generators/phpGenerator';
import { generateControllers } from '../utils/generators/dotnet/controllers';

const sampleTables: Table[] = [
  {
    id: 't_users',
    name: 'Members',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER' as any, isPrimaryKey: true },
      { id: 'f_name', name: 'surname', type: 'VARCHAR' as any },
    ],
  },
];

const authConfig: BackendConfig = {
  projectName: 'SecTest',
  dbType: DbType.SQLite,
  language: 'nodejs',
  port: 5000,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
  authConfig: {
    useUserLogin: true,
    useWindowsAuth: false,
    useAdGroups: false,
    devBypass: false,
    isMobileReady: false,
  },
};

describe('S1 & S2: Tauri CSP and generator demo-auth production guards', () => {
  it('S1: enforces a non-null, restrictive CSP in src-tauri/tauri.conf.json and minimal capabilities', () => {
    const tauriConf = JSON.parse(readFileSync(resolve(__dirname, '../../src-tauri/tauri.conf.json'), 'utf8'));
    const csp: string = tauriConf.app?.security?.csp;
    expect(typeof csp).toBe('string');
    expect(csp.length).toBeGreaterThan(20);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");

    const cap = JSON.parse(readFileSync(resolve(__dirname, '../../src-tauri/capabilities/default.json'), 'utf8'));
    expect(Array.isArray(cap.permissions)).toBe(true);
    expect(cap.permissions).not.toContain('shell:allow-execute');
  });

  it('S2: guards demo auth stubs against production use across Laravel, Node.js, .NET and PHP', () => {
    const laravelAuth = generateLaravel(sampleTables, [], [], { ...authConfig, language: 'laravel' as any })
      .find((f) => f.name === 'AuthController.php')!.content;
    expect(laravelAuth).toContain('DEMO AUTH STUB');
    expect(laravelAuth).toContain('ALLOW_DEMO_AUTH');
    expect(laravelAuth).toContain('503');

    const nodeServer = generateNodeJs(sampleTables, [], [], authConfig)
      .find((f) => f.name === 'server.js')!.content;
    expect(nodeServer).toContain('DEMO AUTH STUB');
    expect(nodeServer).toContain('isDemoAuthAllowed');
    expect(nodeServer).toContain('ALLOW_DEMO_AUTH');
    expect(nodeServer).toContain('503');

    const dotnetAuth = generateControllers(sampleTables, [], [], { ...authConfig, language: 'dotnet' }, 'Backend/SecTest')
      .find((f) => f.name === 'AuthController.cs')!.content;
    expect(dotnetAuth).toContain('DEMO AUTH STUB');
    expect(dotnetAuth).toContain('IsDevelopment()');
    expect(dotnetAuth).toContain('ALLOW_DEMO_AUTH');
    expect(dotnetAuth).toContain('503');

    const phpAuth = generatePhp(sampleTables, [], [], { ...authConfig, language: 'php' })
      .find((f) => f.name === 'AuthController.php')!.content;
    expect(phpAuth).toContain('DEMO AUTH STUB');
    expect(phpAuth).toContain('ALLOW_DEMO_AUTH');
    expect(phpAuth).toContain('503');
  });
});
