import { describe, expect, it } from 'vitest';
import { isElementReadOnly, isElementVisible } from '../features/forms/utils/formConditionEvaluator';
import { generateNodeJs } from '../utils/generators/nodeGenerator';
import { DbType, type BackendConfig, type Table } from '../types/index';

describe('Field RBAC Session Roles & Node HTTP 400 Validation (Audit M1 & M8)', () => {
  it('denies restricted fields by default when no privileged session roles are passed (M1)', () => {
    const adminOnlyEl = {
      id: 'el_secret',
      type: 'field',
      fieldRbac: { readRoles: ['admin'], writeRoles: ['admin'] },
    } as any;

    expect(isElementVisible(adminOnlyEl, {})).toBe(false);
    expect(isElementVisible(adminOnlyEl, {}, ['guest'])).toBe(false);
    expect(isElementVisible(adminOnlyEl, {}, ['admin'])).toBe(true);

    expect(isElementReadOnly(adminOnlyEl, {})).toBe(true);
    expect(isElementReadOnly(adminOnlyEl, {}, ['user'])).toBe(true);
    expect(isElementReadOnly(adminOnlyEl, {}, ['admin'])).toBe(false);
  });

  it('generates HTTP 400 validation for missing required fields and SequelizeValidationError in Node backend (M8)', () => {
    const tables: Table[] = [
      {
        id: 't_customers',
        name: 'customers',
        fields: [
          { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_name', name: 'company_name', type: 'VARCHAR', allowNull: false },
          { id: 'f_note', name: 'note', type: 'TEXT', allowNull: true },
        ],
      },
    ];
    const config: BackendConfig = {
      projectName: 'NodeValidationApp',
      port: 5000,
      frontendFramework: 'react',
      language: 'nodejs',
      dbType: DbType.SQLite,
      dbConnection: '',
      useSwagger: false,
    };

    const serverJs = generateNodeJs(tables, [], [], config).find((f) => f.name === 'server.js')?.content || '';
    expect(serverJs).toContain('const requiredFields = ["companyName"]');
    expect(serverJs).toContain('res.status(400).json({ error: \'Missing required fields\', fields: missingFields })');
    expect(serverJs).toContain("e.name === 'SequelizeValidationError'");
    expect(serverJs).toContain('NOT NULL constraint failed');
  });
});
