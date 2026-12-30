#!/usr/bin/env node
/**
 * DB Studio Live HTTP Contract Test Runner (Etappe 4.1)
 * Usage: node scripts/run-contract-tests.mjs --base-url http://127.0.0.1:5050 [--entity kunden]
 */
const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const baseUrl = getArg('--base-url', 'http://127.0.0.1:5050').replace(/\/+$/, '');
const entity = getArg('--entity', '');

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

await check('C1', 'Health Endpoint (/api/health)', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  if (!res.ok) throw new Error(`Expected 200, got HTTP ${res.status}`);
  return `HTTP ${res.status}`;
});

await check('C6', 'Make-Table Registry (/api/make-table)', async () => {
  const res = await fetch(`${baseUrl}/api/make-table`);
  if (![200, 401, 403, 503].includes(res.status)) {
    throw new Error(`Unexpected HTTP ${res.status}`);
  }
  return `HTTP ${res.status}`;
});

await check('C7', 'Action-Queries Registry (/api/action-queries)', async () => {
  const res = await fetch(`${baseUrl}/api/action-queries`);
  if (![200, 401, 403, 503].includes(res.status)) {
    throw new Error(`Unexpected HTTP ${res.status}`);
  }
  return `HTTP ${res.status}`;
});

if (entity) {
  await check('C2', `Entity List (/api/${entity})`, async () => {
    const res = await fetch(`${baseUrl}/api/${entity}`);
    if (![200, 401, 403].includes(res.status)) {
      throw new Error(`Unexpected HTTP ${res.status}`);
    }
    return `HTTP ${res.status}`;
  });
}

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
