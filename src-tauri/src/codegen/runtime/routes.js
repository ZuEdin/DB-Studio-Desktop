import { DatabaseSync } from 'node:sqlite';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const plans = JSON.parse(readFileSync(new URL('../api.json', import.meta.url), 'utf8'));
const database = fileURLToPath(new URL('../database.sqlite', import.meta.url));

export function registerGeneratedRoutes(app) {
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.post('/api/auth/login', (_req, res) => res.status(503).json({ error: 'Demo login disabled' }));
  for (const [key, plan] of Object.entries(plans)) {
    const [method, path] = key.split(' ');
    app[method.toLowerCase()](path, (req, res) => {
      const secret = process.env.DBSTUDIO_API_TOKEN?.trim();
      if (!secret) return res.status(503).json({ error: 'API token not configured' });
      const expected = Buffer.from('Bearer ' + secret);
      const actual = Buffer.from(req.headers.authorization || '');
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
        return res.status(401).json({ error: 'Invalid bearer token' });
      const input = JSON.stringify({ id: req.params.id, data: req.body ?? {}, search: String(req.query.search ?? '') });
      const db = new DatabaseSync(database);
      const run = sql => {
        const statement = db.prepare(sql);
        const row = sql.includes(':input') ? statement.get({ ':input': input }) : statement.get();
        return row && Object.values(row)[0];
      };
      try {
        db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
        db.exec(method === 'GET' ? 'BEGIN' : 'BEGIN IMMEDIATE');
        const reason = plan.guard && run(plan.guard);
        if (reason) return res.status(422).json({ reason_code: reason });
        let result;
        for (const sql of plan.steps) result = run(sql);
        if (result === undefined) return res.status(404).json({ error: 'Record not found' });
        db.exec('COMMIT');
        return res.status(plan.status).type('json').send(plan.status === 204 ? undefined : result);
      } catch (e) {
        const status = (e.errcode & 255) === 19 ? (method === 'DELETE' ? 409 : 400) : 500;
        return res.status(status).json({ error: 'Database operation failed' });
      } finally {
        db.close();
      }
    });
  }
}
