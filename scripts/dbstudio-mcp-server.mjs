#!/usr/bin/env node
/**
 * DB Studio Pro MCP Server (stdio JSON-RPC 2.0) – Hardened (Block 4 / B2)
 * Exposes dbstudio-cli capabilities to external coding agents with workspace path containment,
 * runtime argument validation, optional read-only mode, CLI timeouts, and serialized write locking.
 *
 * Env:
 *   DBSTUDIO_CLI_PATH          - Optional path to dbstudio-cli executable
 *   DBSTUDIO_MCP_ALLOWED_ROOTS - Comma-separated list of allowed workspace roots (defaults to process.cwd())
 *   DBSTUDIO_MCP_READ_ONLY     - Set to "true" to block mutating tool calls (generate without dryRun, refresh-context)
 *   DBSTUDIO_MCP_TIMEOUT_MS    - CLI execution timeout in milliseconds (default: 60000)
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import readline from 'node:readline';

const ALLOWED_STACKS = new Set(['python-react', 'laravel-react', 'dotnet-react', 'node-angular', 'node-vue']);
const ALLOWED_DIALECTS = new Set(['sqlite', 'postgres', 'mysql', 'mssql']);

const ALLOWED_ROOTS = (process.env.DBSTUDIO_MCP_ALLOWED_ROOTS || process.cwd())
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((p) => resolve(p));

const READ_ONLY = String(process.env.DBSTUDIO_MCP_READ_ONLY || '').toLowerCase() === 'true';
const CLI_TIMEOUT_MS = Math.max(1000, Number(process.env.DBSTUDIO_MCP_TIMEOUT_MS) || 60000);

// Serialized write lock so concurrent agent tool calls cannot corrupt the same target directory
let writeQueue = Promise.resolve();
function withWriteLock(fn) {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

function assertPathInsideAllowedRoots(rawPath, fieldName) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error(`E_MCP_INVALID_ARG: Missing or empty string argument '${fieldName}'.`);
  }
  const abs = resolve(rawPath);
  const inside = ALLOWED_ROOTS.some((root) => {
    const rel = relative(root, abs);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
  if (!inside) {
    throw new Error(
      `E_MCP_PATH_OUTSIDE_WORKSPACE: Argument '${fieldName}' (${abs}) is outside allowed workspace roots.`
    );
  }
  return abs;
}

function assertValidStack(stack) {
  if (typeof stack !== 'string' || !ALLOWED_STACKS.has(stack)) {
    throw new Error(`E_MCP_INVALID_ARG: Invalid stack '${stack}'. Allowed: ${Array.from(ALLOWED_STACKS).join(', ')}`);
  }
  return stack;
}

function assertValidDialect(dialect) {
  if (dialect === undefined) return undefined;
  if (typeof dialect !== 'string' || !ALLOWED_DIALECTS.has(dialect)) {
    throw new Error(`E_MCP_INVALID_ARG: Invalid dialect '${dialect}'. Allowed: ${Array.from(ALLOWED_DIALECTS).join(', ')}`);
  }
  return dialect;
}

function findCliBinary() {
  if (process.env.DBSTUDIO_CLI_PATH && existsSync(process.env.DBSTUDIO_CLI_PATH)) {
    return process.env.DBSTUDIO_CLI_PATH;
  }
  const candidates = [
    resolve('C:/_DEV/.cargo-target/release/dbstudio-cli.exe'),
    resolve('C:/_DEV/.cargo-target/debug/dbstudio-cli.exe'),
    resolve('src-tauri/target/release/dbstudio-cli.exe'),
    resolve('src-tauri/target/debug/dbstudio-cli.exe'),
    resolve('src-tauri/target/release/dbstudio-cli'),
    resolve('src-tauri/target/debug/dbstudio-cli'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return 'dbstudio-cli';
}

function runCli(args) {
  const bin = findCliBinary();
  return new Promise((resolvePromise) => {
    execFile(bin, args, { maxBuffer: 10 * 1024 * 1024, timeout: CLI_TIMEOUT_MS }, (error, stdout, stderr) => {
      resolvePromise({
        ok: !error,
        exitCode: error ? error.code ?? 1 : 0,
        stdout: stdout || '',
        stderr: stderr || (error ? String(error.message) : ''),
      });
    });
  });
}

const TOOLS = [
  {
    name: 'dbstudio_validate',
    description: 'Validate a .dbsp project file (schema, formatVersion, SHA-256 checksum).',
    inputSchema: {
      type: 'object',
      required: ['dbspPath'],
      properties: { dbspPath: { type: 'string' } },
    },
  },
  {
    name: 'dbstudio_diff',
    description: 'Compute a semantic, ID-based schema diff between two .dbsp project versions.',
    inputSchema: {
      type: 'object',
      required: ['v1Path', 'v2Path'],
      properties: {
        v1Path: { type: 'string' },
        v2Path: { type: 'string' },
      },
    },
  },
  {
    name: 'dbstudio_migrate_dry_run',
    description: 'Generate dialect-specific SQL migration & rollback plan (dry-run) between two .dbsp versions.',
    inputSchema: {
      type: 'object',
      required: ['v1Path', 'v2Path'],
      properties: {
        v1Path: { type: 'string' },
        v2Path: { type: 'string' },
        dialect: { type: 'string', enum: ['sqlite', 'postgres', 'mysql', 'mssql'] },
        allowDestructive: { type: 'boolean' },
      },
    },
  },
  {
    name: 'dbstudio_generate_incremental',
    description: 'Run lossless incremental code generation (Generated/ vs Custom/) with optional AI context & quality report.',
    inputSchema: {
      type: 'object',
      required: ['dbspPath', 'stack', 'outDir'],
      properties: {
        dbspPath: { type: 'string' },
        stack: { type: 'string', enum: ['python-react', 'laravel-react', 'dotnet-react', 'node-angular', 'node-vue'] },
        outDir: { type: 'string' },
        dryRun: { type: 'boolean' },
        aiContext: { type: 'boolean' },
        qualityReport: { type: 'boolean' },
      },
    },
  },
  {
    name: 'dbstudio_quality_check',
    description: 'Evaluate a .dbsp project against Level 1 Structural + optional Level 2 Static Analysis Quality Gate.',
    inputSchema: {
      type: 'object',
      required: ['dbspPath', 'stack'],
      properties: {
        dbspPath: { type: 'string' },
        stack: { type: 'string', enum: ['python-react', 'laravel-react', 'dotnet-react', 'node-angular', 'node-vue'] },
        runAnalyzers: { type: 'boolean' },
      },
    },
  },
  {
    name: 'dbstudio_refresh_context',
    description: 'Scan Custom/ directories in an existing generated app and refresh .dbstudio/custom-inventory.json & AGENTS.md.',
    inputSchema: {
      type: 'object',
      required: ['appDir'],
      properties: { appDir: { type: 'string' } },
    },
  },
];

async function handleToolCall(name, args = {}) {
  try {
    switch (name) {
      case 'dbstudio_validate': {
        const dbspPath = assertPathInsideAllowedRoots(args.dbspPath, 'dbspPath');
        return await runCli(['validate', dbspPath]);
      }
      case 'dbstudio_diff': {
        const v1Path = assertPathInsideAllowedRoots(args.v1Path, 'v1Path');
        const v2Path = assertPathInsideAllowedRoots(args.v2Path, 'v2Path');
        return await runCli(['diff', v1Path, v2Path]);
      }
      case 'dbstudio_migrate_dry_run': {
        const v1Path = assertPathInsideAllowedRoots(args.v1Path, 'v1Path');
        const v2Path = assertPathInsideAllowedRoots(args.v2Path, 'v2Path');
        const dialect = assertValidDialect(args.dialect);
        const cliArgs = ['migrate', v1Path, v2Path, '--dry-run'];
        if (dialect) cliArgs.push('--dialect', dialect);
        if (args.allowDestructive === true) cliArgs.push('--allow-destructive');
        return await runCli(cliArgs);
      }
      case 'dbstudio_generate_incremental': {
        const dbspPath = assertPathInsideAllowedRoots(args.dbspPath, 'dbspPath');
        const stack = assertValidStack(args.stack);
        const outDir = assertPathInsideAllowedRoots(args.outDir, 'outDir');
        const isDryRun = args.dryRun === true;
        if (READ_ONLY && !isDryRun) {
          throw new Error('E_MCP_READ_ONLY: Write operations are disabled (DBSTUDIO_MCP_READ_ONLY=true). Pass dryRun: true.');
        }
        const cliArgs = ['generate', dbspPath, '--stack', stack, '--out', outDir, '--incremental'];
        if (isDryRun) cliArgs.push('--dry-run');
        if (args.aiContext === true) cliArgs.push('--ai-context');
        if (args.qualityReport === true) cliArgs.push('--quality-report');
        return isDryRun ? await runCli(cliArgs) : await withWriteLock(() => runCli(cliArgs));
      }
      case 'dbstudio_quality_check': {
        const dbspPath = assertPathInsideAllowedRoots(args.dbspPath, 'dbspPath');
        const stack = assertValidStack(args.stack);
        const cliArgs = ['quality-check', dbspPath, '--stack', stack];
        if (args.runAnalyzers === true) cliArgs.push('--run-analyzers');
        return await runCli(cliArgs);
      }
      case 'dbstudio_refresh_context': {
        if (READ_ONLY) {
          throw new Error('E_MCP_READ_ONLY: refresh-context is disabled in read-only mode.');
        }
        const appDir = assertPathInsideAllowedRoots(args.appDir, 'appDir');
        return await withWriteLock(() => runCli(['refresh-context', appDir]));
      }
      default:
        return { ok: false, exitCode: 1, stdout: '', stderr: `E_MCP_UNKNOWN_TOOL: Unknown tool '${name}'` };
    }
  } catch (err) {
    return { ok: false, exitCode: 1, stdout: '', stderr: String(err?.message || err) };
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'db-studio-pro-mcp', version: '2.6.0' },
      },
    });
  } else if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  } else if (method === 'tools/call') {
    const res = await handleToolCall(params?.name, params?.arguments);
    send({
      jsonrpc: '2.0',
      id,
      result: {
        isError: !res.ok,
        content: [{ type: 'text', text: res.stdout || res.stderr || 'OK' }],
      },
    });
  } else if (id !== undefined) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
