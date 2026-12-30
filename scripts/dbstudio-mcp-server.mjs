#!/usr/bin/env node
/**
 * DB Studio Pro MCP Server (stdio JSON-RPC 2.0) – Etappe 5.2
 * Exposes dbstudio-cli capabilities to external coding agents (Codex, Claude, Antigravity).
 *
 * Env:
 *   DBSTUDIO_CLI_PATH - Optional path to dbstudio-cli executable (defaults to cargo target or PATH)
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import readline from 'node:readline';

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
    execFile(bin, args, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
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
    description: 'Evaluate a .dbsp project against all 15 Clean Code 2.0 Quality Gate criteria.',
    inputSchema: {
      type: 'object',
      required: ['dbspPath', 'stack'],
      properties: {
        dbspPath: { type: 'string' },
        stack: { type: 'string', enum: ['python-react', 'laravel-react', 'dotnet-react', 'node-angular', 'node-vue'] },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'dbstudio_validate':
      return runCli(['validate', args.dbspPath]);
    case 'dbstudio_diff':
      return runCli(['diff', args.v1Path, args.v2Path]);
    case 'dbstudio_migrate_dry_run': {
      const cliArgs = ['migrate', args.v1Path, args.v2Path, '--dry-run'];
      if (args.dialect) cliArgs.push('--dialect', args.dialect);
      if (args.allowDestructive) cliArgs.push('--allow-destructive');
      return runCli(cliArgs);
    }
    case 'dbstudio_generate_incremental': {
      const cliArgs = ['generate', args.dbspPath, '--stack', args.stack, '--out', args.outDir, '--incremental'];
      if (args.dryRun) cliArgs.push('--dry-run');
      if (args.aiContext) cliArgs.push('--ai-context');
      if (args.qualityReport) cliArgs.push('--quality-report');
      return runCli(cliArgs);
    }
    case 'dbstudio_quality_check':
      return runCli(['quality-check', args.dbspPath, '--stack', args.stack]);
    default:
      return { ok: false, exitCode: 1, stdout: '', stderr: `Unknown tool: ${name}` };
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
