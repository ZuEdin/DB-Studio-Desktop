// Run from the repository root after installing npm dependencies and fetching Cargo packages.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const read = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const json = file => JSON.parse(read(file));
const cargo = JSON.parse(execFileSync('cargo', [
  'metadata', '--format-version', '1', '--manifest-path', 'src-tauri/Cargo.toml',
  '--locked', '--offline', '--filter-platform', 'x86_64-pc-windows-msvc',
], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
const root = cargo.resolve.root;
const direct = new Set(cargo.resolve.nodes.find(n => n.id === root).dependencies);
const packages = [];
for (const p of cargo.packages) {
  if (p.id === root) continue;
  packages.push({ group: 'Cargo', name: p.name, version: p.version, license: p.license,
    direct: direct.has(p.id), dir: dirname(p.manifest_path), url: 'https://crates.io/crates/' + p.name + '/' + p.version });
}
for (const base of ['frontend', '.']) {
  const { packages: lock } = json(join(base, 'package-lock.json'));
  const top = { ...lock[''].dependencies, ...lock[''].devDependencies };
  for (const [path, p] of Object.entries(lock)) {
    if (!path) continue;
    const name = p.name || path.split('node_modules/').pop();
    const dir = join(base, path);
    const group = base === '.' ? 'npm CLI' : p.dev || lock[''].devDependencies?.[name] ? 'npm dev' : 'npm frontend';
    const url = p.resolved?.startsWith('https://cdn.sheetjs.com/')
      ? p.resolved : 'https://www.npmjs.com/package/' + name + '/v/' + p.version;
    packages.push({ group, name, version: p.version, license: p.license, dir, url,
      direct: path.startsWith('node_modules/') && Object.hasOwn(top, path.slice('node_modules/'.length)) });
  }
}

const notices = new Map();
const index = [];
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const label = p => p.group + ' / ' + p.name + '@' + p.version;
packages.sort((a, b) => order(label(a), label(b)));
for (const p of packages) {
  if (!p.license) throw Error('Missing license for ' + label(p));
  const installed = existsSync(p.dir);
  if (installed && p.group.startsWith('npm') && json(join(p.dir, 'package.json')).version !== p.version) {
    throw Error('Installed version differs from lockfile for ' + label(p));
  }
  const files = installed ? readdirSync(p.dir, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && /^(?:(?:mit|apache|bsd|isc)[-_])?(licen[cs]es?|copying|notices?|copyright|third[-_ ]?party[-_ ]?notices|authors|feel-free)(?:[._ -].*)?$/i.test(f.name))
    .filter(f => !/\.(?:[cm]?js|tsx?|rs|go|py|html?|json|png|map)$/i.test(f.name))
    .map(f => join(f.parentPath, f.name).slice(join(p.dir).length + 1).replaceAll('\\', '/'))
    .filter(file => !file.startsWith('node_modules/')).sort() : [];
  const refs = new Set();
  const addNotice = (file, body) => {
    if (!body) return;
    if (!notices.has(body)) notices.set(body, { id: notices.size + 1, sources: new Set() });
    const notice = notices.get(body);
    notice.sources.add(label(p) + ' / ' + file);
    refs.add(notice.id);
  };
  for (const file of files) addNotice(file, read(join(p.dir, file)).trim());
  if (!refs.size && existsSync(join(p.dir, 'README.md'))) {
    const body = read(join(p.dir, 'README.md')).split(/^#+ License\s*$/im)[1]?.split(/^#/m)[0].trim();
    if (body && /permission is hereby granted|redistribution and use/i.test(body)) addNotice('README.md', body);
  }
  const reference = refs.size ? [...refs].join(', ') : installed ? 'metadata only' : 'lockfile only';
  index.push([label(p), p.license, reference, p.url].join(' | '));
}
const header = [
  'DB Studio Pro — Third-party notices / Hinweise zu Drittsoftware',
  'Windows x64 · Cargo metadata (locked) + npm lockfiles (including optional platforms and build tools)',
  'Windows x64 · Cargo-Metadaten und npm-Lockdateien (inklusive optionaler Plattformen und Build-Werkzeuge)',
  'https://www.sqlite.org/copyright.html — SQLite core / SQLite-Kern: Public Domain',
  '', 'Package / Paket | License / Lizenz | Source texts / Originaltexte | URL',
];
const output = [...header, ...new Set(index)];
for (const [body, { id, sources }] of notices) {
  output.push('', '========== ' + id + ' ==========', ...sources, '', body.replace(/[ \t]+$/gm, ''));
}
writeFileSync('THIRD-PARTY-NOTICES.txt', output.join('\n') + '\n');

for (const [file, de] of [['docs/PROJECT.de.md', true], ['docs/PROJECT.en.md', false]]) {
  const marker = de ? '### 5.1 Direkte Abhängigkeiten' : '### 5.1 Direct dependencies';
  const source = read(file);
  if (!source.includes(marker)) throw Error('Missing inventory marker in ' + file);
  const lines = [source.split(marker)[0].trimEnd(), '', marker, ''];
  for (const group of ['npm frontend', 'Cargo', 'npm dev', 'npm CLI']) {
    lines.push('**' + group + '**', '');
    for (const p of packages.filter(p => p.direct && p.group === group)) {
      lines.push('- `' + p.name + '@' + p.version + '` — ' + p.license);
    }
    lines.push('');
  }
  lines.push(de ? '### 5.2 Lizenzangaben einschließlich indirekter Abhängigkeiten' :
    '### 5.2 License declarations including transitive dependencies', '');
  for (const license of [...new Set(packages.map(p => p.license))].sort()) {
    lines.push('- `' + license + '`');
  }
  writeFileSync(file, lines.join('\n') + '\n');
}
console.log(packages.length + ' dependency entries, ' + notices.size + ' distinct texts.');
