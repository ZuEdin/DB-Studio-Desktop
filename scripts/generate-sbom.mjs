#!/usr/bin/env node
/**
 * CycloneDX 1.5 SBOM Generator for DB Studio Pro (Etappe 7.4)
 * Reads package-lock.json, frontend/package-lock.json and src-tauri/Cargo.lock.
 * Usage: node scripts/generate-sbom.mjs [--out sbom.cdx.json]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outFile = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : 'sbom.cdx.json';

const components = [];
const seen = new Set();

function addComponent(type, name, version, purl) {
  const key = `${purl}`;
  if (!name || !version || seen.has(key)) return;
  seen.add(key);
  components.push({ type, name, version, purl });
}

function collectNpmLock(lockPath) {
  if (!existsSync(lockPath)) return;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const pkgs = lock.packages || {};
  for (const [pkgPath, meta] of Object.entries(pkgs)) {
    if (!pkgPath || !meta?.version) continue;
    const match = pkgPath.match(/node_modules\/(.+)$/);
    if (!match) continue;
    const name = match[1].split('node_modules/').pop();
    addComponent('library', name, meta.version, `pkg:npm/${name.replace('@', '%40')}@${meta.version}`);
  }
}

function collectCargoLock(lockPath) {
  if (!existsSync(lockPath)) return;
  const raw = readFileSync(lockPath, 'utf8');
  const blocks = raw.split('[[package]]').slice(1);
  for (const block of blocks) {
    const name = block.match(/^name\s*=\s*"([^"]+)"/m)?.[1];
    const version = block.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
    if (name && version) {
      addComponent('library', name, version, `pkg:cargo/${name}@${version}`);
    }
  }
}

collectNpmLock('package-lock.json');
collectNpmLock('frontend/package-lock.json');
collectCargoLock('src-tauri/Cargo.lock');

const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: 'application',
      name: 'DB Studio Pro',
      version: '2.6.0',
      licenses: [{ license: { id: 'Apache-2.0' } }],
    },
  },
  components,
};

writeFileSync(outFile, JSON.stringify(sbom, null, 2), 'utf8');
console.log(JSON.stringify({ outFile, totalComponents: components.length, bomFormat: sbom.bomFormat, specVersion: sbom.specVersion }, null, 2));
