import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

function callMcpSession(requests: Record<string, unknown>[], env: Record<string, string> = {}): Promise<any[]> {
  return new Promise((resolvePromise, reject) => {
    const serverPath = resolve(__dirname, '../../scripts/dbstudio-mcp-server.mjs');
    const child = spawn(process.execPath, [serverPath], {
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', () => {
      const lines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      resolvePromise(lines);
    });
    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();
  });
}

describe('Block 4 (B2) – MCP-Server Protokoll-, Workspace- & Read-Only-Sicherheit', () => {
  it('meldet alle 6 Tools und blockiert Pfadausbrüche außerhalb DBSTUDIO_MCP_ALLOWED_ROOTS', async () => {
    const allowedRoot = resolve(__dirname, '../../docs/education-projects');
    const responses = await callMcpSession(
      [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'dbstudio_validate',
            arguments: { dbspPath: resolve(allowedRoot, '../../README.md') },
          },
        },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'dbstudio_quality_check',
            arguments: { dbspPath: resolve(allowedRoot, '01_bibliothek.dbsp'), stack: 'invalid-stack' },
          },
        },
      ],
      { DBSTUDIO_MCP_ALLOWED_ROOTS: allowedRoot }
    );

    expect(responses[0].result.serverInfo.name).toBe('db-studio-pro-mcp');
    expect(responses[1].result.tools).toHaveLength(6);
    expect(responses[2].result.isError).toBe(true);
    expect(responses[2].result.content[0].text).toContain('E_MCP_PATH_OUTSIDE_WORKSPACE');
    expect(responses[3].result.isError).toBe(true);
    expect(responses[3].result.content[0].text).toContain('E_MCP_INVALID_ARG');
  });

  it('blockiert schreibende Tools im Read-Only-Modus (DBSTUDIO_MCP_READ_ONLY=true)', async () => {
    const allowedRoot = resolve(__dirname, '../../docs/education-projects');
    const responses = await callMcpSession(
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'dbstudio_generate_incremental',
            arguments: {
              dbspPath: resolve(allowedRoot, '01_bibliothek.dbsp'),
              stack: 'dotnet-react',
              outDir: resolve(allowedRoot, 'out'),
              dryRun: false,
            },
          },
        },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: {
            name: 'dbstudio_refresh_context',
            arguments: { appDir: allowedRoot },
          },
        },
      ],
      { DBSTUDIO_MCP_ALLOWED_ROOTS: allowedRoot, DBSTUDIO_MCP_READ_ONLY: 'true' }
    );

    expect(responses[0].result.isError).toBe(true);
    expect(responses[0].result.content[0].text).toContain('E_MCP_READ_ONLY');
    expect(responses[1].result.isError).toBe(true);
    expect(responses[1].result.content[0].text).toContain('E_MCP_READ_ONLY');
  });
});
