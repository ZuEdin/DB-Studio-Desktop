import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateNodeBackendProject } from '../utils/generators/nodeNestFastifyGenerator';
import type { Table } from '../types';

const sampleTables: Table[] = [
  {
    id: 't_item',
    name: 'Item',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, allowNull: false },
      { id: 'f_amount', name: 'amount', type: 'DECIMAL', allowNull: false },
      { id: 'f_title', name: 'title', type: 'VARCHAR', allowNull: false },
    ],
    data: [],
  },
];

function executeGeneratedExpressScaffold(indexTs: string) {
  // Strip TypeScript import/dotenv/listen boilerplate and run generated route registrations
  // against a minimal Express + Zod runtime harness (no network, deterministic).
  const routes: Record<string, (req: any, res: any) => Promise<any> | any> = {};
  const app = {
    use: () => {},
    get: (path: string, handler: any) => { routes[`GET ${path}`] = handler; },
    post: (path: string, handler: any) => { routes[`POST ${path}`] = handler; },
    put: (path: string, handler: any) => { routes[`PUT ${path}`] = handler; },
    delete: (path: string, handler: any) => { routes[`DELETE ${path}`] = handler; },
    listen: () => {},
  };

  const z = {
    number: () => ({
      optional: () => ({ check: (v: unknown) => v === undefined || typeof v === 'number' }),
      check: (v: unknown) => typeof v === 'number' && Number.isFinite(v),
    }),
    boolean: () => ({
      optional: () => ({ check: (v: unknown) => v === undefined || typeof v === 'boolean' }),
      check: (v: unknown) => typeof v === 'boolean',
    }),
    string: () => ({
      optional: () => ({ check: (v: unknown) => v === undefined || typeof v === 'string' }),
      check: (v: unknown) => typeof v === 'string',
    }),
    object: (shape: Record<string, { check: (v: unknown) => boolean }>) => ({
      safeParse: (input: unknown) => {
        if (!input || typeof input !== 'object') {
          return { success: false, error: { format: () => ({ _errors: ['Expected object'] }) } };
        }
        const record = input as Record<string, unknown>;
        const errors: Record<string, string[]> = {};
        for (const [k, validator] of Object.entries(shape)) {
          if (!validator.check(record[k])) errors[k] = [`Invalid value for ${k}`];
        }
        if (Object.keys(errors).length > 0) {
          return { success: false, error: { format: () => errors } };
        }
        return { success: true, data: record };
      },
    }),
  };

  const body = indexTs
    .replace(/^import .*$/gm, '')
    .replace(/dotenv\.config\(\);/g, '')
    .replace(/const app = express\(\);/g, '');

  const register = new Function('app', 'express', 'z', 'console', body);
  register(app, { json: () => () => {} }, z, { log: () => {} });

  const invoke = async (method: string, path: string, reqBody?: unknown) => {
    const handler = routes[`${method} ${path}`];
    if (!handler) throw new Error(`Route not registered: ${method} ${path}`);
    let statusCode = 200;
    let payload: any;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(data: any) {
        payload = data;
        return res;
      },
    };
    await handler({ body: reqBody }, res);
    return { statusCode, payload };
  };

  return { routes, invoke };
}

describe('AUD-001 (T1 Option A) – Node Express/Drizzle Scaffold fails closed with HTTP 501', () => {
  const files = generateNodeBackendProject(sampleTables, [], {
    framework: 'EXPRESS',
    orm: 'DRIZZLE',
    useZod: true,
    useSwagger: true,
  });

  it('aligns package.json and Drizzle schema with Express + drizzle-orm (no Fastify mismatch or typo)', () => {
    const pkg = JSON.parse(files['package.json']);
    expect(pkg.dependencies.express).toBeTruthy();
    expect(pkg.dependencies['drizzle-orm']).toBeTruthy();
    expect(pkg.dependencies.fastify).toBeUndefined();
    expect(pkg.dependencies.drizzle_orm).toBeUndefined();

    expect(files['src/db/schema.ts']).toContain("amount: numeric('amount').notNull()");
    expect(files['src/db/schema.ts']).not.toContain("amount: integer('amount')");
  });

  it('never generates fake HTTP 201 writes or empty GET [] lists in src/index.ts', () => {
    const indexTs = files['src/index.ts'];
    expect(indexTs).not.toContain('status(201)');
    expect(indexTs).not.toContain('data: []');
    expect(indexTs).toContain('status(501)');
    expect(indexTs).toContain('PERSISTENCE_NOT_IMPLEMENTED');
  });

  it('returns 501 on GET/POST/PUT/DELETE and 400 on invalid POST deterministically across 20 runs', async () => {
    const { invoke } = executeGeneratedExpressScaffold(files['src/index.ts']);

    for (let run = 0; run < 20; run++) {
      const health = await invoke('GET', '/health');
      expect(health.statusCode).toBe(200);
      expect(health.payload.status).toBe('ok');
      expect(health.payload.persistenceImplemented).toBe(false);

      const getRes = await invoke('GET', '/api/items');
      expect(getRes.statusCode).toBe(501);
      expect(getRes.payload.code).toBe('PERSISTENCE_NOT_IMPLEMENTED');

      const invalidPost = await invoke('POST', '/api/items', { id: 'bad', amount: 'NaN' });
      expect(invalidPost.statusCode).toBe(400);
      expect(invalidPost.payload.errors).toBeTruthy();

      const validPost = await invoke('POST', '/api/items', { id: 1, amount: 12.34, title: 'Probe' });
      expect(validPost.statusCode).toBe(501);
      expect(validPost.payload.code).toBe('PERSISTENCE_NOT_IMPLEMENTED');

      const putRes = await invoke('PUT', '/api/items/:id', { title: 'Updated' });
      expect(putRes.statusCode).toBe(501);

      const deleteRes = await invoke('DELETE', '/api/items/:id');
      expect(deleteRes.statusCode).toBe(501);
    }
  });

  it('aligns FullStackCodeGenModal tab label and framework option with Express/Drizzle scaffold', () => {
    const modalSrc = readFileSync(
      resolve(__dirname, '../features/codegen/FullStackCodeGenModal.tsx'),
      'utf8'
    );
    expect(modalSrc).toContain("framework: 'EXPRESS'");
    expect(modalSrc).toContain('Node.js Express / Drizzle (Vorlage · 501)');
    expect(modalSrc).not.toContain('Node.js Fastify / Drizzle');
    expect(modalSrc).toContain('Experimental / Vorlage');
  });
});
