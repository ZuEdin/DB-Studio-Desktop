#!/usr/bin/env node
// Run only against a disposable, freshly seeded export. C3 and C4 attempt writes.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

export async function contracts(baseUrl, options = {}) {
  const { parent = 'kunden', child = 'bestellungen', token, stack } = options;
  const id = Number(options['parent-id'] ?? 1);
  const fk = options['fk-field'] ?? (['node', 'dotnet'].includes(stack) ? 'kundeId' : 'kunde_id');
  const results = [];
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  const authorized = { ...headers, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  if (stack) authorized['X-User-Role'] = 'Admin';
  async function check(id, name, test) {
    const start = Date.now();
    const calls = [];
    async function request(path, method = 'GET', body, statuses = [200], auth = authorized) {
      const response = await fetch(baseUrl + '/api/' + path, {
        method, headers: auth, body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
      });
      calls.push(method + ' ' + path + ' ' + response.status);
      const text = await response.text();
      assert.ok(statuses.includes(response.status), calls.at(-1) + ', expected ' + statuses.join('/'));
      return text ? JSON.parse(text) : null;
    }
    try {
      await test(request);
      results.push({ id, name, passed: true, calls, durationMs: Date.now() - start });
    } catch (e) {
      results.push({ id, name, passed: false, calls, durationMs: Date.now() - start, detail: e.message.slice(0, 350) });
    }
  }
  function list(data) {
    const rows = Array.isArray(data) ? data : data?.data ?? data?.items ?? data?.queries;
    assert.ok(Array.isArray(rows), 'Expected a JSON list');
    return rows;
  }
  const key = row => Number(row.id ?? row.Id);
  const parentKey = row => Number(row[fk] ?? row.kunde_id ?? row.kundeId);
  await check('C1', 'Health', async get => assert.equal((await get('health')).status, 'ok'));
  await check('C2', 'Seeded entity routes', async get => {
    assert.ok(list(await get(parent)).some(row => key(row) === id), 'Missing parent');
    assert.ok(list(await get(child)).some(row => parentKey(row) === id), 'Missing child');
  });
  await check('C3', 'Invalid foreign key', async get => {
    const before = list(await get(child));
    const payload = stack ? { id: 98765, [fk === 'kundeId' ? 'betragEur' : 'betrag_eur']: 10 } : {};
    await get(child, 'POST', { ...payload, [fk]: 99999999 }, [400, 422]);
    assert.deepEqual(list(await get(child)), before);
  });
  await check('C4', 'Delete guard', async get => {
    const parents = list(await get(parent));
    const children = list(await get(child));
    assert.ok(parents.some(row => key(row) === id) && children.some(row => parentKey(row) === id),
      'No referenced parent. Refusing DELETE.');
    await get(parent + '/' + id, 'DELETE', undefined, [409]);
    assert.deepEqual(list(await get(parent)), parents);
    assert.deepEqual(list(await get(child)), children);
  });
  await check('C5', 'Disabled demo login and protected action', async get => {
    await get('auth/login', 'POST', { username: 'probe', password: 'wrong' }, [503], headers);
    const action = list(await get('action-queries'))[0];
    assert.ok(action?.id);
    await get('action-queries/' + encodeURIComponent(action.id) + '/preview', 'POST', {}, [401, 403], headers);
  });
  await check('C6', 'Make-table registry and populated preview', async get => {
    const query = list(await get('make-table'))[0];
    assert.ok(query?.id, 'Missing make-table query');
    const preview = await get('make-table/' + encodeURIComponent(query.id) + '/preview', 'POST', { parameters: {} });
    assert.ok(preview.incoming > 0 && preview.rows?.length > 0, 'Empty preview');
    if (stack) {
      assert.equal(preview.incoming, 1);
      assert.equal(key(preview.rows[0]), 10);
      assert.equal(Number(preview.rows[0].betrag_eur), 149.9);
    }
  });
  await check('C7', 'Action preview and mandatory dry run', async get => {
    const query = list(await get('action-queries'))[0];
    assert.ok(query?.id, 'Missing action');
    const path = 'action-queries/' + encodeURIComponent(query.id);
    const before = list(await get(child));
    if (stack) {
      const denial = await get(path + '/execute', 'POST', { dryRunVerified: false }, [422]);
      assert.equal(denial.reason_code ?? denial.detail?.reason_code, 'preview_required');
    }
    const preview = await get(path + '/preview', 'POST', { parameters: {} });
    assert.equal(preview.dryRunOk, true);
    assert.equal(preview.id, query.id);
    assert.equal(preview.type, query.type);
    assert.deepEqual(list(await get(child)), before);
  });
  const passed = results.filter(r => r.passed).length;
  return { baseUrl, stack, passed, total: results.length, allPassed: passed === 7, results };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: Object.fromEntries(
    ['base-url', 'parent', 'child', 'parent-id', 'fk-field', 'token'].map(k => [k, { type: 'string' }])) });
  if (!values.parent || !values.child) throw new Error('Specify --parent and --child for a disposable database.');
  const result = await contracts((values['base-url'] ?? 'http://127.0.0.1:5050').replace(/\/+$/, ''), values);
  console.log(JSON.stringify(result, null, 2));
  if (!result.allPassed) process.exitCode = 1;
}
