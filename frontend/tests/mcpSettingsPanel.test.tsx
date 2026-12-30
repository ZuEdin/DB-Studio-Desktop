import { describe, expect, it } from 'vitest';
import { buildMcpConfigJson, MCP_TOOLS_CATALOG } from '../features/backstage/components/McpSettingsPanel';
import { DEFAULT_MCP_CONFIG } from '../stores/useConfigStore';

describe('Block 6 / Schritt 13 (U1) – MCP Settings Panel & Config Builder', () => {
  it('erzeugt standardmäßig eine sichere Read-Only mcp_config.json mit allen 6 dokumentierten MCP-Tools', () => {
    expect(MCP_TOOLS_CATALOG).toHaveLength(6);
    const parsed = JSON.parse(buildMcpConfigJson(DEFAULT_MCP_CONFIG));
    const srv = parsed.mcpServers['db-studio-pro'];
    expect(srv.command).toBe('node');
    expect(srv.args).toEqual(['scripts/dbstudio-mcp-server.mjs']);
    expect(srv.env.DBSTUDIO_MCP_READ_ONLY).toBe('true');
    expect(srv.env.DBSTUDIO_MCP_TIMEOUT_MS).toBe('60000');
    expect(srv.env.DBSTUDIO_MCP_ALLOWED_ROOTS).toBeUndefined();
  });

  it('übernimmt Workspace-Roots, Schreibmodus und expliziten CLI-Pfad sauber in mcp_config.json', () => {
    const parsed = JSON.parse(
      buildMcpConfigJson({
        allowedRoots: 'C:\\Projekte\\AppA, C:\\Projekte\\AppB',
        readOnly: false,
        timeoutMs: 90000,
        cliPath: 'C:\\tools\\dbstudio-cli.exe',
      })
    );
    const env = parsed.mcpServers['db-studio-pro'].env;
    expect(env.DBSTUDIO_MCP_READ_ONLY).toBe('false');
    expect(env.DBSTUDIO_MCP_TIMEOUT_MS).toBe('90000');
    expect(env.DBSTUDIO_MCP_ALLOWED_ROOTS).toBe('C:\\Projekte\\AppA, C:\\Projekte\\AppB');
    expect(env.DBSTUDIO_CLI_PATH).toBe('C:\\tools\\dbstudio-cli.exe');
  });
});
