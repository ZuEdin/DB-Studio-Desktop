#!/usr/bin/env node
/**
 * CycloneDX 1.6 SBOM Generator for DB Studio Pro (Audit T9 / AUD-008)
 * Reads package-lock.json, frontend/package-lock.json and src-tauri/Cargo.lock.
 * Fails closed (exit code 1) if any required lockfile or specified --artifact is missing.
 *
 * Usage:
 *   node scripts/generate-sbom.mjs [--out sbom.cdx.json] [--artifact <path>] [--platform <target>]
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const args = process.argv.slice(2);
function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

const outFile = getArg('--out', 'sbom.cdx.json');
const artifactPath = getArg('--artifact', null);
const targetPlatform = getArg('--platform', `${process.platform}-${process.arch}`);

const rootPkgPath = resolve('package.json');
if (!existsSync(rootPkgPath)) {
  console.error('ERROR: Missing root package.json');
  process.exit(1);
}
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8'));
const appVersion = String(rootPkg.version || '0.0.0');

const requiredLockfiles = [
  { path: 'package-lock.json', kind: 'npm', group: 'npm-cli' },
  { path: 'frontend/package-lock.json', kind: 'npm', group: 'npm-frontend' },
  { path: 'src-tauri/Cargo.lock', kind: 'cargo', group: 'cargo' },
];

for (const lf of requiredLockfiles) {
  if (!existsSync(lf.path)) {
    console.error(`ERROR: Required lockfile missing: ${lf.path}`);
    process.exit(1);
  }
}

let artifactMeta = null;
if (artifactPath) {
  const absArtifact = resolve(artifactPath);
  if (!existsSync(absArtifact)) {
    console.error(`ERROR: Specified --artifact does not exist: ${artifactPath}`);
    process.exit(1);
  }
  const bytes = readFileSync(absArtifact);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  artifactMeta = {
    fileName: basename(absArtifact),
    sizeBytes: statSync(absArtifact).size,
    sha256,
  };
}

const components = [];
const seen = new Set();

function addComponent({ type, name, version, purl, license, group, isDev }) {
  if (!name || !version || seen.has(purl)) return;
  seen.add(purl);
  const entry = {
    type,
    name,
    version,
    purl,
    scope: isDev ? 'optional' : 'required',
    properties: [
      { name: 'dbstudio:dependency-group', value: group },
      { name: 'dbstudio:build-only', value: String(Boolean(isDev)) },
    ],
  };
  if (license && typeof license === 'string') {
    entry.licenses = [{ expression: license }];
  }
  components.push(entry);
}

function collectNpmLock(lockPath, defaultGroup) {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const pkgs = lock.packages || {};
  for (const [pkgPath, meta] of Object.entries(pkgs)) {
    if (!pkgPath || !meta?.version) continue;
    const match = pkgPath.match(/node_modules\/(.+)$/);
    if (!match) continue;
    const name = match[1].split('node_modules/').pop();
    const isDev = Boolean(meta.dev);
    const group = defaultGroup === 'npm-frontend' && isDev ? 'npm-dev' : defaultGroup;
    addComponent({
      type: 'library',
      name,
      version: meta.version,
      purl: `pkg:npm/${name.replace('@', '%40')}@${meta.version}`,
      license: meta.license || null,
      group,
      isDev,
    });
  }
}

function collectCargoLock(lockPath) {
  const raw = readFileSync(lockPath, 'utf8');
  const blocks = raw.split('[[package]]').slice(1);
  for (const block of blocks) {
    const name = block.match(/^name\s*=\s*"([^"]+)"/m)?.[1];
    const version = block.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
    if (name && version) {
      addComponent({
        type: 'library',
        name,
        version,
        purl: `pkg:cargo/${name}@${version}`,
        license: null,
        group: 'cargo',
        isDev: false,
      });
    }
  }
}

for (const lf of requiredLockfiles) {
  if (lf.kind === 'npm') collectNpmLock(lf.path, lf.group);
  else collectCargoLock(lf.path);
}

const mainComponent = {
  type: 'application',
  name: 'DB Studio Pro',
  version: appVersion,
  licenses: [{ license: { id: 'Apache-2.0' } }],
  properties: [
    { name: 'dbstudio:target-platform', value: targetPlatform },
    { name: 'dbstudio:sbom-source', value: artifactMeta ? 'lockfiles+artifact-digest' : 'lockfiles-only' },
  ],
};

if (artifactMeta) {
  mainComponent.hashes = [{ alg: 'SHA-256', content: artifactMeta.sha256 }];
  mainComponent.properties.push(
    { name: 'dbstudio:artifact-filename', value: artifactMeta.fileName },
    { name: 'dbstudio:artifact-size-bytes', value: String(artifactMeta.sizeBytes) }
  );
}

const sbom = {
  $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
  bomFormat: 'CycloneDX',
  specVersion: '1.6',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: mainComponent,
  },
  components,
};

writeFileSync(outFile, JSON.stringify(sbom, null, 2), 'utf8');
console.log(
  JSON.stringify(
    {
      outFile,
      totalComponents: components.length,
      bomFormat: sbom.bomFormat,
      specVersion: sbom.specVersion,
      appVersion,
      targetPlatform,
      artifact: artifactMeta,
    },
    null,
    2
  )
);
