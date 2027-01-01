import { Table, Relationship } from '../../types';

export interface NodeBackendOptions {
  framework: 'NESTJS' | 'FASTIFY' | 'EXPRESS';
  orm: 'DRIZZLE' | 'PRISMA' | 'KYSELY';
  useZod: boolean;
  useSwagger: boolean;
}

export const generateNodeBackendProject = (
  tables: Table[],
  _relationships: Relationship[],
  _options: NodeBackendOptions
): Record<string, string> => {
  const files: Record<string, string> = {};

  // package.json — aligned with the actually generated Express + Drizzle schema scaffold
  files['package.json'] = JSON.stringify(
    {
      name: 'node-express-scaffold',
      version: '1.0.0',
      private: true,
      description:
        'Experimental Express + Drizzle schema scaffold. CRUD persistence is not implemented and fails closed with HTTP 501.',
      scripts: {
        dev: 'tsx watch src/index.ts',
        build: 'tsc',
        start: 'node dist/index.js',
        test: 'jest',
      },
      dependencies: {
        express: '^4.19.2',
        'drizzle-orm': '^0.33.0',
        zod: '^3.23.8',
        dotenv: '^16.4.5',
      },
      devDependencies: {
        typescript: '^5.5.4',
        '@types/express': '^4.17.21',
        '@types/node': '^20.14.10',
        jest: '^29.7.0',
        tsx: '^4.16.2',
      },
    },
    null,
    2
  );

  // Schema definition for Drizzle ORM
  const drizzleTables = tables
    .map((t) => {
      const cols = (t.fields || [])
        .map((c) => {
          const isInt = c.type === 'INTEGER' || c.type === 'INT' || c.type === 'BIGINT';
          const isDec = c.type === 'DECIMAL' || c.type === 'NUMERIC' || c.type === 'CURRENCY' || c.type === 'MONEY' || c.type === 'SMALLMONEY';
          const isFloat = c.type === 'DOUBLE' || c.type === 'FLOAT';
          const tName = isInt
            ? 'integer'
            : isDec
              ? 'numeric'
              : isFloat
                ? 'doublePrecision'
                : c.type === 'BOOLEAN'
                  ? 'boolean'
                  : 'text';
          return `  ${c.name}: ${tName}('${c.name}')${c.isPrimaryKey ? '.primaryKey()' : ''}${c.isNullable || c.allowNull ? '' : '.notNull()'}`;
        })
        .join(',\n');

      return `export const ${t.name.toLowerCase()}Table = pgTable('${t.name.toLowerCase()}', {\n${cols}\n});`;
    })
    .join('\n\n');

  files['src/db/schema.ts'] = `import { pgTable, text, integer, numeric, doublePrecision, boolean } from 'drizzle-orm/pg-core';\n\n${drizzleTables}`;

  // Express Scaffold Entrypoint with Zod Validation — fail-closed HTTP 501 until DB persistence is wired
  files['src/index.ts'] = `// Experimental Express + Drizzle schema scaffold.
// Persistence is intentionally NOT implemented here; all CRUD endpoints fail closed with HTTP 501.
import express from 'express';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    mode: 'scaffold',
    persistenceImplemented: false,
    timestamp: new Date().toISOString(),
  });
});

${tables
  .map((t) => {
    const route = t.name.toLowerCase();
    const zodFields = (t.fields || [])
      .map((c) => {
        const isNum =
          c.type === 'INTEGER' ||
          c.type === 'INT' ||
          c.type === 'BIGINT' ||
          c.type === 'DOUBLE' ||
          c.type === 'FLOAT' ||
          c.type === 'DECIMAL' ||
          c.type === 'NUMERIC' ||
          c.type === 'CURRENCY' ||
          c.type === 'MONEY' ||
          c.type === 'SMALLMONEY';
        const zType = isNum ? 'number()' : c.type === 'BOOLEAN' ? 'boolean()' : 'string()';
        return `${c.name}: z.${zType}${c.isNullable || c.allowNull ? '.optional()' : ''}`;
      })
      .join(',\n    ');

    return `// Scaffold CRUD endpoints for ${t.name} (fail-closed HTTP 501 — no fake persistence)
app.get('/api/${route}s', async (_req, res) => {
  return res.status(501).json({
    error: 'Not Implemented',
    code: 'PERSISTENCE_NOT_IMPLEMENTED',
    message: 'Read persistence for ${t.name} is not implemented in this Express/Drizzle scaffold.',
  });
});

app.post('/api/${route}s', async (req, res) => {
  const bodySchema = z.object({
    ${zodFields}
  });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: parsed.error.format() });
  }

  return res.status(501).json({
    error: 'Not Implemented',
    code: 'PERSISTENCE_NOT_IMPLEMENTED',
    message: 'Write persistence for ${t.name} is not implemented in this Express/Drizzle scaffold.',
  });
});

app.put('/api/${route}s/:id', async (_req, res) => {
  return res.status(501).json({
    error: 'Not Implemented',
    code: 'PERSISTENCE_NOT_IMPLEMENTED',
    message: 'Update persistence for ${t.name} is not implemented in this Express/Drizzle scaffold.',
  });
});

app.delete('/api/${route}s/:id', async (_req, res) => {
  return res.status(501).json({
    error: 'Not Implemented',
    code: 'PERSISTENCE_NOT_IMPLEMENTED',
    message: 'Delete persistence for ${t.name} is not implemented in this Express/Drizzle scaffold.',
  });
});`;
  })
  .join('\n\n')}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(\`Scaffold server running on port \${PORT}\`);
});`;

  // Swagger OpenAPI Setup
  files['src/swagger.ts'] = `export const swaggerSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Node Express Scaffold API (Experimental)',
    version: '1.0.0',
    description: 'Experimental Express + Drizzle schema scaffold. CRUD endpoints return HTTP 501 until persistence is implemented.',
  },
  paths: {},
};`;

  return files;
};
