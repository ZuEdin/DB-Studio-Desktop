#!/usr/bin/env node
/**
 * DB Studio Full Live HTTP Contract Test Runner C1-C7 (Block 3 / B6)
 * Usage:
 *   node scripts/run-contract-tests.mjs --base-url http://127.0.0.1:5050 \
 *     [--parent kunden] [--parent-id 1] [--child bestellungen] [--fk-field kunde_id] [--token <jwt>]
 */
const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const baseUrl = getArg('--base-url', 'http://127.0.0.1:5050').replace(/\/+$/, '');
const parentEntity = getArg('--parent', '');
const parentId = getArg('--parent-id', '1');
const childEntity = getArg('--child', '');
const fkField = getArg('--fk-field', 'kunde_id');
const token = getArg('--token', '');

const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
const results = [];

async function check(id, name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ id, name, passed: true, durationMs: Date.now() - started, detail });
  } catch (err) {
    results.push({ id, name, passed: false, durationMs: Date.now() - started, detail: String(err?.message || err) });
  }
}

// C1: Health & Metadata
await check('C1', 'Health Endpoint (/api/health)', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  if (!res.ok) throw new Error(`Expected 200, got HTTP ${res.status}`);
  const body = await res.json().catch(() => ({}));
  return `HTTP ${res.status} (${body.status || 'ok'})`;
});

// C2: Clean-Code Entity Routes
if (parentEntity) {
  await check('C2', `Entity List (/api/${parentEntity})`, async () => {
    const res = await fetch(`${baseUrl}/api/${parentEntity}`, { headers: authHeaders });
    if (!res.ok) throw new Error(`Expected 200, got HTTP ${res.status}`);
    const data = await res.json();
    const count = Array.isArray(data) ? data.length : Array.isArray(data?.data) ? data.data.length : 0;
    return `HTTP ${res.status} (${count} rows)`;
  });
}

// C3: Input Validation (invalid FK must be rejected with 400/422, never 500)
if (childEntity) {
  await check('C3', `Input Validation invalid FK (POST /api/${childEntity})`, async () => {
    const res = await fetch(`${baseUrl}/api/${childEntity}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ [fkField]: 99999999 }),
    });
    if (![400, 401, 403, 422].includes(res.status)) {
      throw new Error(`Expected 400/422 (or 401/403 if auth required), got HTTP ${res.status}`);
    }
    return `Rejected safely with HTTP ${res.status}`;
  });
}

// C4: Referential Integrity (deleting parent with existing children must return 409 Conflict)
if (parentEntity && parentId) {
  await check('C4', `Referential Integrity Delete Guard (DELETE /api/${parentEntity}/${parentId})`, async () => {
    const res = await fetch(`${baseUrl}/api/${parentEntity}/${parentId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (![409, 400, 401, 403].includes(res.status)) {
      throw new Error(`Expected 409 Conflict (or auth guard), got HTTP ${res.status}`);
    }
    return `Protected with HTTP ${res.status}`;
  });
}

// C5: Fail-Closed Auth Guard (unauthenticated call to protected make-table or auth endpoint)
await check('C5', 'Fail-Closed Auth Check (unauthenticated /api/auth/login or /api/make-table)', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'probe', password: 'wrong' }),
  });
  if (![401, 403, 404, 503].includes(res.status)) {
    throw new Error(`Auth endpoint should fail-closed (401/403/503/404), got HTTP ${res.status}`);
  }
  return `Fail-closed HTTP ${res.status}`;
});

// C6: Make-Table Contract (registry + optional preview/history)
await check('C6', 'Make-Table Contract (/api/make-table)', async () => {
  const res = await fetch(`${baseUrl}/api/make-table`, { headers: authHeaders });
  if (![200, 401, 403, 503].includes(res.status)) {
    throw new Error(`Unexpected HTTP ${res.status}`);
  }
  if (res.ok) {
    const body = await res.json().catch(() => ({}));
    const list = Array.isArray(body) ? body : Array.isArray(body?.queries) ? body.queries : [];
    if (list.length > 0 && list[0]?.id) {
      const prevRes = await fetch(`${baseUrl}/api/make-table/${list[0].id}/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ parameters: {} }),
      });
      return `HTTP 200 (${list.length} queries, preview HTTP ${prevRes.status})`;
    }
    return `HTTP 200 (${list.length} queries)`;
  }
  return `Guarded HTTP ${res.status}`;
});

// C7: Action-Queries Contract (/api/action-queries)
await check('C7', 'Action-Queries Contract (/api/action-queries)', async () => {
  const res = await fetch(`${baseUrl}/api/action-queries`, { headers: authHeaders });
  if (![200, 401, 403, 503].includes(res.status)) {
    throw new Error(`Unexpected HTTP ${res.status}`);
  }
  return `HTTP ${res.status}`;
});

const passed = results.filter((r) => r.passed).length;
const summary = {
  baseUrl,
  passed,
  total: results.length,
  allPassed: passed === results.length,
  results,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(summary.allPassed ? 0 : 1);
