import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { openSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { contracts } from './run-contract-tests.mjs';

if (!process.argv[2]) throw Error('Specify the isolated CONTRACT_EXPORT directory.');
const root = resolve(process.argv[2]);
const stacksArg = process.argv.find(arg => arg.startsWith('--stacks='));
const allStacks = ['python', 'laravel', 'dotnet', 'node'];
const selectedStacks = stacksArg
  ? stacksArg.slice('--stacks='.length).split(',').map(s => s.trim()).filter(Boolean)
  : allStacks;
for (const stack of selectedStacks) {
  if (!allStacks.includes(stack)) throw Error(`Unknown stack "${stack}". Allowed: ${allStacks.join(', ')}`);
}
const jwtSecret = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
  ? process.env.JWT_SECRET
  : randomBytes(32).toString('hex');
const reports = [];
for (const stack of selectedStacks) {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = String(probe.address().port);
  const host = '127.0.0.1:' + port;
  const url = 'http://' + host;
  probe.close();
  await once(probe, 'close');
  const [cmd, ...args] = {
    python: [process.env.CONTRACT_PYTHON || 'python', '-m', 'uvicorn', 'main:app', '--port', port],
    laravel: ['php', '-d', 'extension=fileinfo', '-d', 'extension=pdo_sqlite', '-S', host, '-t', 'public', 'public/index.php'],
    dotnet: ['dotnet', 'bin/Debug/net10.0/ContractParityApp.dll', '--urls', url],
    node: [process.execPath, 'server.js'],
  }[stack];
  const log = openSync(resolve(root, stack + '-server.log'), 'w');
  const server = spawn(cmd, args, {
    cwd: resolve(root, stack, 'Backend/ContractParityApp'), windowsHide: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, HOST: '127.0.0.1', PORT: port, ALLOW_DEMO_AUTH: 'false', JWT_SECRET: jwtSecret,
      DATABASE_URL: 'sqlite+aiosqlite:///./app.db', APP_DEBUG: 'false', DB_CONNECTION: 'sqlite',
      DB_DATABASE: resolve(root, stack, 'Backend/ContractParityApp/database/database.sqlite') },
  });
  closeSync(log);
  const closed = new Promise(resolve => server.once('close', resolve));
  let error;
  server.on('error', e => { error = e; });
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (error || server.exitCode !== null) throw error ?? Error(stack + ' failed to start, see log');
      try {
        const res = await fetch(url + '/api/health', { signal: AbortSignal.timeout(1000) });
        await res.text();
        ready = true;
        break;
      } catch { await sleep(150); }
    }
    if (!ready || server.exitCode !== null) throw Error(stack + ' did not become ready');
    const report = await contracts(url, { stack, jwtSecret });
    reports.push(report);
    if (!report.allPassed) process.exitCode = 1;
  } catch (e) {
    reports.push({ stack, error: e.message });
    process.exitCode = 1;
  } finally {
    server.kill();
    await closed;
  }
}
console.log(JSON.stringify(reports, null, 2));
