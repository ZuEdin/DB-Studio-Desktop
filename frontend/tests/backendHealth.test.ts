import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it } from 'vitest';
import { checkBackendHealth } from '../features/backend/dbstudio/utils/backendHealth';
import { navigationBadgeCount } from '../features/navigation/utils/navigationBadge';

it('requires a live endpoint, HTTP 200 and a healthy JSON response', async () => {
  const paths: string[] = [];
  let status = 200;
  let body = '{"status":"ok"}';
  const server = createServer((req, res) => {
    paths.push(req.method + ' ' + req.url);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No local port');
  const probe = () => checkBackendHealth(`http://127.0.0.1:${address.port}/app/`, new AbortController().signal);
  try {
    const initial = await probe();
    expect(initial.ok, initial.message).toBe(true);
    expect(paths).toEqual(['GET /app/api/health']);
    for (status of [201, 401, 503]) {
      expect(await probe()).toMatchObject({ ok: false, message: `HTTP ${status}` });
    }
    status = 200;
    for (body of ['{"status":"error"}', '{}', 'null', '<html>SPA</html>']) {
      expect((await probe()).ok).toBe(false);
    }
  } finally {
    await new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); });
  }
  expect((await probe()).ok).toBe(false);
});

const orders = {
  id: 'orders', name: 'Orders', fields: [{ id: 's', name: 'Status', type: 'VARCHAR' as const }],
  data: [{ Status: 'open' }, { Status: 'closed' }, { Status: null }],
};

it('counts loaded rows and distinguishes an empty result from unavailable data', () => {
  const query = 'SELECT COUNT(*) FROM orders';
  expect(navigationBadgeCount(query, [orders])).toBe(3);
  expect(navigationBadgeCount(query + " WHERE status='open'", [orders])).toBe(1);
  expect(navigationBadgeCount(query + " WHERE status='pending'", [orders])).toBe(0);
  expect(navigationBadgeCount(query, [{ ...orders, data: [] }])).toBe(0);
  expect(navigationBadgeCount(query, [{ ...orders, data: undefined }])).toBeNull();
  expect(navigationBadgeCount(query, [])).toBeNull();
  expect(navigationBadgeCount(query + ' WHERE missing=1', [orders])).toBeNull();
  expect(navigationBadgeCount(query + '; DELETE FROM orders', [orders])).toBeNull();
});
