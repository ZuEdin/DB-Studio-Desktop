#!/usr/bin/env node
/**
 * Measures compact AI context token footprint vs full source tree scanning (Etappe 5.3).
 * Usage: node scripts/measure-ai-context-tokens.mjs <generated-app-dir>
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const targetDir = process.argv[2];
if (!targetDir) {
  console.error('Usage: node scripts/measure-ai-context-tokens.mjs <generated-app-dir>');
  process.exit(1);
}

function walk(dir, list = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, list);
    else list.push(full);
  }
  return list;
}

const allFiles = walk(targetDir);
const estimateTokens = (text) => Math.ceil(text.length / 4);

const compactAllow = new Set([
  'AGENTS.md',
  'API_CONTRACT.json',
  '.dbstudio/project-context.json',
  '.dbstudio/entity-map.json',
]);

let fullChars = 0;
let compactChars = 0;
let sourceFileCount = 0;
let compactFileCount = 0;

for (const file of allFiles) {
  const rel = relative(targetDir, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  if (compactAllow.has(rel)) {
    compactChars += content.length;
    compactFileCount += 1;
  } else if (!rel.startsWith('.dbstudio/') && !rel.endsWith('.md')) {
    fullChars += content.length;
    sourceFileCount += 1;
  }
}

const report = {
  targetDir,
  sourceFiles: sourceFileCount,
  sourceEstimatedTokens: estimateTokens(' '.repeat(fullChars)),
  compactContextFiles: compactFileCount,
  compactContextEstimatedTokens: estimateTokens(' '.repeat(compactChars)),
  note: 'Compact AI context lets coding agents understand schema, endpoints, and editable Custom/ files in 4 files without scanning the entire repository.',
};
console.log(JSON.stringify(report, null, 2));
