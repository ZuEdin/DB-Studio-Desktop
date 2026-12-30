#!/usr/bin/env node
// Measures only local generation latency and input text size, never model usage.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

const { encode } = createRequire(import.meta.url)('gpt-tokenizer/encoding/o200k_base');
const dbspPath = resolve(process.argv[2] || 'docs/education-projects/02_werkzeugvermietung.dbsp');
const dir = mkdtempSync(resolve('p1-tools.local/context-'));
const samples = [];
const compact = ['AGENTS.md', 'API_CONTRACT.json', '.dbstudio/project-context.json', '.dbstudio/entity-map.json'];
for (let run = 0; run < 5; run++) {
  const outDir = join(dir, String(run));
  const args = { dbspPath, outDir, stack: 'python-react', aiContext: true };
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'dbstudio_generate_incremental', arguments: args } };
  const start = performance.now();
  const response = JSON.parse(execFileSync(process.execPath, ['scripts/dbstudio-mcp-server.mjs'],
    { input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 65000 }));
  const ms = performance.now() - start;
  assert.equal(response.result.isError, false, response.result.content[0].text);
  assert.equal(JSON.parse(response.result.content[0].text).success, true);
  const tokens = paths => paths.reduce((n, file) => n + encode(readFileSync(join(outDir, file), 'utf8')).length, 0);
  const source = ['backend', 'frontend', 'database'].flatMap(folder =>
    readdirSync(join(outDir, folder), { recursive: true, withFileTypes: true })
      .filter(f => f.isFile()).map(f => resolve(f.parentPath, f.name).slice(outDir.length + 1)));
  samples.push({ ms: Math.round(ms), sourceFiles: source.length, sourceTokens: tokens(source), contextTokens: tokens(compact) });
}
console.log(JSON.stringify({ dbspPath, dir, encoding: 'o200k_base', samples,
  medianMs: samples.map(s => s.ms).sort((a,b) => a-b)[2] }, null, 2));
