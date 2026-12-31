// Run against freshly generated ContractParityApp exports in a disposable directory.
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { openSync, closeSync, readFileSync, unlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

if (!process.argv[2]) throw Error('Specify test export root.');
const root = resolve(process.argv[2]);
const token = randomBytes(32).toString('hex');

async function run(stack) {
  const cwd = join(root, stack, 'backend');
  const dbPath = join(cwd, 'database.sqlite');
  // Never reuse an existing project database, including on a failed setup.
  closeSync(openSync(dbPath, 'wx'));
  const db = new DatabaseSync(dbPath);
  try { db.exec(readFileSync(join(cwd, '../database/schema.sql'), 'utf8')); }
  finally { db.close(); }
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
    dotnet: ['dotnet', 'bin/Debug/net10.0/App.dll', '--urls', url],
    node: [process.execPath, 'server.js'],
  }[stack.split('-')[0]];
  const log = openSync(join(root, stack + '.log'), 'w');
  const server = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, HOST: '127.0.0.1', PORT: port, DBSTUDIO_API_TOKEN: token,
      APP_DEBUG: 'false', APP_KEY: 'base64:' + randomBytes(32).toString('base64') } });
  closeSync(log);
  const closed = new Promise(done => server.once('close', done));
  let error;
  server.on('error', e => { error = e; });
  let calls = 0;
  async function check(method, path, status, data, bearer = token) {
    const res = await fetch(url + '/api/' + path, { method, signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json', 'Content-Type': 'application/json',
        Authorization: 'Bearer ' + bearer }, body: JSON.stringify(data) });
    const text = await res.text();
    assert.equal(res.status, status, [method, path, res.status, text.slice(0,180)].join(' '));
    calls++;
    return text ? JSON.parse(text) : null;
  }
  try {
    let ready = false;
    for (let i=0; i<100; i++) {
      if (error || server.exitCode !== null) throw error ?? Error('Startup failed');
      try {
        const res = await fetch(url + '/api/health', { signal: AbortSignal.timeout(2000) });
        assert.equal((await res.json()).status, 'ok');
        ready = true;
        break;
      } catch { await sleep(100); }
    }
    assert.ok(ready, 'Health endpoint unavailable');
    await check('POST', 'auth/login', 503, {});
    await check('GET', 'kunden', 401, undefined, 'invalid');
    await check('POST', 'kunden', 201, {id: 1, nachname: "O'Neil"});
    await check('POST', 'bestellungen', 400, {kunde_id: 999, betrag_eur: '12.30'});
    await check('POST', 'bestellungen', 400, {kunde_id: 1, betrag_eur: '0.00001'});
    await check('POST', 'bestellungen', 400, {kunde_id: 1, betrag_eur: '922337203685477.5808'});
    const created = await check('POST', 'bestellungen', 201, {id: 10, kunde_id: 1, betrag_eur: '149.90'});
    assert.equal(created.betrag_eur, '149.9000');
    await check('DELETE', 'kunden/1', 409);
    assert.deepEqual(await check('GET','bestellungen',200), [created]);
    assert.deepEqual(await check('GET','bestellungen/10',200), created);
    const make = (await check('GET','make-table',200)).items[0];
    const preview = await check('POST','make-table/' + make.id + '/preview',200,{});
    assert.equal(preview.incoming,1);
    assert.deepEqual(preview.rows,[{id:10,betrag_eur:'149.9000'}]);
    const updated = await check('PUT','bestellungen/10',200,{betrag_eur:'-0.0001'});
    assert.equal(updated.betrag_eur,'-0.0001');
    await check('PUT','bestellungen/10',400,{kunde_id:999});
    await check('PUT','bestellungen/10',422,{id:20});
    await check('PUT','bestellungen/10',200,{betrag_eur:'0'});
    const action = (await check('GET','action-queries',200)).items[0];
    const path = 'action-queries/' + action.id;
    await check('POST',path + '/execute',422,{dryRunVerified:true});
    const dry = await check('POST',path + '/preview',200,{});
    assert.equal(dry.affectedRows,1);
    assert.equal(dry.dryRunOk,true);
    assert.ok(dry.dryRunId);
    assert.equal((await check('GET','bestellungen',200)).length,1);
    const body = {dryRunId:dry.dryRunId};
    assert.equal((await check('POST',path+'/execute',200,body)).affectedRows,1);
    assert.deepEqual(await check('GET','bestellungen',200),[]);
    await check('POST',path+'/execute',422,body);
    await check('DELETE','kunden/1',204);
    await check('GET','kunden/1',404);
    console.log(stack, calls, 'checks plus health passed');
  } finally {
    server.kill();
    await closed;
    unlinkSync(dbPath);
  }
}
const allStacks = ['python-react', 'node-angular', 'node-vue', 'dotnet-react', 'laravel-react'];
const stacksArg = process.argv.find(arg => arg.startsWith('--stacks='));
const selectedStacks = stacksArg
  ? stacksArg.slice('--stacks='.length).split(',').map(s => s.trim()).filter(Boolean)
  : allStacks;
for (const stack of selectedStacks) {
  if (!allStacks.includes(stack)) throw Error(`Unknown stack "${stack}". Allowed: ${allStacks.join(', ')}`);
}
for (const stack of selectedStacks) {
  try { await run(stack); }
  catch (e) { console.error(stack, e.message); process.exitCode = 1; }
}
