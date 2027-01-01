#!/usr/bin/env node
/**
 * Desktop Binary Smoke Test (Audit T12 / AUD-006)
 * Launches the actually built Tauri desktop binary in an isolated fresh user profile,
 * verifies it stays alive without immediate crash/exit, then terminates it cleanly.
 *
 * Usage: node scripts/verify-desktop-binary.mjs <path-to-binary> [--hold-ms 4000]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const binArg = args.find((a) => !a.startsWith('--'));
if (!binArg) {
  console.error('Usage: node scripts/verify-desktop-binary.mjs <path-to-binary> [--hold-ms 4000]');
  process.exit(1);
}

const holdIdx = args.indexOf('--hold-ms');
const holdMs = holdIdx >= 0 && args[holdIdx + 1] ? Number(args[holdIdx + 1]) : 4000;
const binPath = resolve(binArg);

if (!existsSync(binPath)) {
  console.error(`ERROR: Desktop binary not found at ${binPath}`);
  process.exit(1);
}

const profileRoot = mkdtempSync(join(tmpdir(), 'dbstudio-fresh-profile-'));
const appData = join(profileRoot, 'AppData', 'Roaming');
const localAppData = join(profileRoot, 'AppData', 'Local');
const xdgConfig = join(profileRoot, 'config');
const xdgData = join(profileRoot, 'data');

let exitedEarly = false;
let earlyCode = null;
let spawnError = null;
let stderrBuf = '';

const child = spawn(binPath, [], {
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
  env: {
    ...process.env,
    APPDATA: appData,
    LOCALAPPDATA: localAppData,
    XDG_CONFIG_HOME: xdgConfig,
    XDG_DATA_HOME: xdgData,
    HOME: profileRoot,
  },
});

child.stderr?.on('data', (chunk) => {
  stderrBuf += chunk.toString('utf8').slice(0, 2000);
});
child.on('error', (err) => {
  spawnError = err;
});
child.on('exit', (code) => {
  exitedEarly = true;
  earlyCode = code;
});

try {
  const startedAt = Date.now();
  while (Date.now() - startedAt < holdMs) {
    if (spawnError) throw spawnError;
    if (exitedEarly) {
      throw new Error(`Desktop binary exited prematurely after ${Date.now() - startedAt}ms with code ${earlyCode}. stderr: ${stderrBuf}`);
    }
    await sleep(150);
  }
  const aliveMs = Date.now() - startedAt;
  child.kill();
  await sleep(300);
  console.log(
    JSON.stringify(
      {
        ok: true,
        binary: binPath,
        sizeBytes: statSync(binPath).size,
        freshProfile: profileRoot,
        aliveMs,
      },
      null,
      2
    )
  );
} finally {
  if (child.exitCode === null) {
    try { child.kill('SIGKILL'); } catch {}
  }
  try { rmSync(profileRoot, { recursive: true, force: true }); } catch {}
}
