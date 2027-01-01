#!/usr/bin/env node
/**
 * Local Security Canary & Policy Validator (Audit T15/T16)
 * 1. Verifies its own secret/eval regexes against planted in-memory canaries (fail-closed if canary missed).
 * 2. Validates docs/security/threat-model.stride.json and docs/security/db-studio-pro.vex.json structure.
 * 3. Scans tracked source directories for high-confidence leaked private keys / tokens (never prints plaintext).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SECRET_PATTERNS = [
  { id: 'private-key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { id: 'github-pat', regex: /\bghp_[A-Za-z0-9]{36}\b/ },
  { id: 'aws-access-key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
];

// 1. Planted Canary Gate (must trigger every pattern!)
const canaries = [
  { id: 'private-key', sample: '-----BEGIN OPENSSH ' + 'PRIVATE KEY-----' },
  { id: 'github-pat', sample: 'ghp_' + 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8' },
  { id: 'aws-access-key', sample: 'AKIA' + 'IOSFODNN7EXAMPLE' },
];

for (const c of canaries) {
  const rule = SECRET_PATTERNS.find((r) => r.id === c.id);
  if (!rule || !rule.regex.test(c.sample)) {
    console.error(`CANARY FAILED for rule "${c.id}" — scanner invalid!`);
    process.exit(1);
  }
}

// 2. Validate STRIDE Threat Model & VEX JSON
const stridePath = resolve('docs/security/threat-model.stride.json');
const vexPath = resolve('docs/security/db-studio-pro.vex.json');
if (!existsSync(stridePath) || !existsSync(vexPath)) {
  console.error('Missing required security artifacts (threat-model.stride.json or db-studio-pro.vex.json)');
  process.exit(1);
}

const stride = JSON.parse(readFileSync(stridePath, 'utf8'));
const vex = JSON.parse(readFileSync(vexPath, 'utf8'));
const requiredStrideCategories = new Set(['Spoofing', 'Tampering', 'Repudiation', 'Information Disclosure', 'Denial of Service', 'Elevation of Privilege']);
const presentCategories = new Set((stride.threats || []).map((t) => t.category));
for (const cat of requiredStrideCategories) {
  if (!presentCategories.has(cat)) {
    console.error(`STRIDE threat model missing category: ${cat}`);
    process.exit(1);
  }
}
if (vex.bomFormat !== 'CycloneDX' || vex.specVersion !== '1.6') {
  console.error('VEX document must be CycloneDX 1.6');
  process.exit(1);
}

// 3. Scan source directories (excluding node_modules, target, dist, _Privat)
const scanRoots = ['frontend', 'src-tauri/src', 'scripts'];
const skipDirs = new Set(['node_modules', 'dist', 'target', '.git', '_Privat']);
const findings = [];

function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(ts|tsx|js|mjs|cjs|rs|json|yml|yaml|toml|py|php|cs)$/.test(entry.name)) {
      if (full.endsWith('security-canary-check.mjs')) continue;
      const content = readFileSync(full, 'utf8');
      for (const rule of SECRET_PATTERNS) {
        const match = content.match(rule.regex);
        if (match) {
          findings.push({
            file: full,
            rule: rule.id,
            preview: match[0].slice(0, 4) + '***',
          });
        }
      }
    }
  }
}

for (const root of scanRoots) walk(root);

console.log(
  JSON.stringify(
    {
      ok: findings.length === 0,
      canariesPassed: canaries.length,
      strideThreats: stride.threats.length,
      vexSpecVersion: vex.specVersion,
      secretFindings: findings,
    },
    null,
    2
  )
);

if (findings.length > 0) process.exit(1);
