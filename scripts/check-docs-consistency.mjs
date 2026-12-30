#!/usr/bin/env node
/**
 * Automated Documentation Consistency Checker (Block 5 / B12)
 * Verifies:
 *  1. Every local Markdown file link in README.md, README.de.md and docs/*.md resolves to an existing file.
 *  2. Every documented `dbstudio-cli <subcommand>` in those files is actually implemented in dbstudio_cli.rs.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = process.cwd();
const cliSource = readFileSync(resolve(root, 'src-tauri/src/bin/dbstudio_cli/commands.rs'), 'utf8');
const cliSubcommands = new Set(
  Array.from(cliSource.matchAll(/^\s*"([a-z0-9-]+)"\s*=>\s*\{/gm)).map((m) => m[1])
);

const docFiles = [
  resolve(root, 'README.md'),
  resolve(root, 'README.de.md'),
  resolve(root, 'CONTRIBUTING.md'),
  resolve(root, 'CONTRIBUTING.de.md'),
  ...readdirSync(resolve(root, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => resolve(root, 'docs', f)),
];

const brokenLinks = [];
const unknownCliCommands = [];

for (const file of docFiles) {
  if (!existsSync(file)) continue;
  const content = readFileSync(file, 'utf8');
  const dir = dirname(file);

  // 1. Check local Markdown links [text](target)
  for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const rawTarget = match[1].trim();
    if (
      !rawTarget ||
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('mailto:') ||
      rawTarget.startsWith('#')
    ) {
      continue;
    }
    const cleanPath = rawTarget.split('#')[0].split('?')[0];
    if (!cleanPath) continue;
    const resolvedPath = resolve(dir, cleanPath);
    if (!existsSync(resolvedPath)) {
      brokenLinks.push({ file: file.replace(root, ''), link: rawTarget });
    }
  }

  // 2. Check documented `dbstudio-cli <subcommand>`
  for (const match of content.matchAll(/\bdbstudio-cli\s+([a-z][a-z0-9-]*)/g)) {
    const sub = match[1];
    if (!cliSubcommands.has(sub)) {
      unknownCliCommands.push({ file: file.replace(root, ''), subcommand: sub });
    }
  }
}

const summary = {
  checkedFiles: docFiles.length,
  knownCliSubcommands: Array.from(cliSubcommands).sort(),
  brokenLinks,
  unknownCliCommands,
  ok: brokenLinks.length === 0 && unknownCliCommands.length === 0,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(summary.ok ? 0 : 1);
