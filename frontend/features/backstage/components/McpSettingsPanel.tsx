import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Copy, Check, Shield, Terminal, Lock } from 'lucide-react';
import { useConfigStore, DEFAULT_MCP_CONFIG } from '../../../stores/useConfigStore';
import { useUIStore } from '../../../stores/useUIStore';
import type { McpConfig } from '../../../types/config';

export const MCP_TOOLS_CATALOG = [
  { name: 'dbstudio_validate', mutates: false, descDe: 'Prüft .dbsp-Schema, Formatversion & SHA-256-Prüfsumme', descEn: 'Validate .dbsp schema, formatVersion & SHA-256 checksum' },
  { name: 'dbstudio_diff', mutates: false, descDe: 'ID-basierter semantischer Schema-Diff (v1 → v2)', descEn: 'ID-based semantic schema diff (v1 → v2)' },
  { name: 'dbstudio_migrate_dry_run', mutates: false, descDe: 'Erzeugt dialektspezifisches Migrations- & Rollback-SQL', descEn: 'Generate dialect-specific migration & rollback SQL' },
  { name: 'dbstudio_quality_check', mutates: false, descDe: 'Level-1 Structural + Level-2 Static Analysis Quality Gate', descEn: 'Level 1 Structural + Level 2 Static Analysis Quality Gate' },
  { name: 'dbstudio_generate_incremental', mutates: true, descDe: 'Verlustfreie Generierung (Generated/ vs. Custom/)', descEn: 'Lossless incremental generation (Generated/ vs. Custom/)' },
  { name: 'dbstudio_refresh_context', mutates: true, descDe: 'Aktualisiert .dbstudio/custom-inventory.json & AGENTS.md', descEn: 'Refresh .dbstudio/custom-inventory.json & AGENTS.md' },
] as const;

export function buildMcpConfigJson(mcp: McpConfig): string {
  const env: Record<string, string> = {
    DBSTUDIO_MCP_READ_ONLY: mcp.readOnly ? 'true' : 'false',
    DBSTUDIO_MCP_TIMEOUT_MS: String(Math.max(1000, Number(mcp.timeoutMs) || 60000)),
  };
  if (mcp.allowedRoots.trim()) {
    env.DBSTUDIO_MCP_ALLOWED_ROOTS = mcp.allowedRoots.trim();
  }
  if (mcp.cliPath.trim()) {
    env.DBSTUDIO_CLI_PATH = mcp.cliPath.trim();
  }

  return JSON.stringify(
    {
      mcpServers: {
        'db-studio-pro': {
          command: 'node',
          args: ['scripts/dbstudio-mcp-server.mjs'],
          env,
        },
      },
    },
    null,
    2
  );
}

export const McpSettingsPanel: React.FC = () => {
  const { i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');
  const mcp = useConfigStore((s) => s.config.mcp || DEFAULT_MCP_CONFIG);
  const updateConfig = useConfigStore((s) => s.updateConfig);
  const addToast = useUIStore((s) => s.addToast);
  const [copied, setCopied] = useState(false);

  const configSnippet = useMemo(() => buildMcpConfigJson(mcp), [mcp]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(configSnippet);
      setCopied(true);
      addToast(
        isGerman ? 'mcp_config.json in die Zwischenablage kopiert.' : 'mcp_config.json copied to clipboard.',
        'success'
      );
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast(
        isGerman ? 'Kopieren fehlgeschlagen – bitte Text manuell markieren.' : 'Copy failed – please select text manually.',
        'error'
      );
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-5 mt-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot size={16} className="text-indigo-400" />
            <h3 className="text-xs font-semibold text-neutral-200 uppercase tracking-wider">
              {isGerman ? 'MCP-Server für KI-Agenten (Antigravity / Codex / Claude)' : 'MCP Server for AI Agents (Antigravity / Codex / Claude)'}
            </h3>
          </div>
          <p className="text-[11px] text-neutral-400 mt-1">
            {isGerman
              ? 'Konfiguriere Workspace-Grenzen, Read-Only-Schutz und Timeouts für scripts/dbstudio-mcp-server.mjs und kopiere die fertige mcp_config.json.'
              : 'Configure workspace boundaries, read-only guard, and timeouts for scripts/dbstudio-mcp-server.mjs and copy the ready-to-use mcp_config.json.'}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-950/70 text-indigo-300 border border-indigo-500/40 shrink-0">
          JSON-RPC 2.0
        </span>
      </div>

      {/* Sicherheits- & Pfad-Einstellungen */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
            {isGerman ? 'Freigegebene Workspace-Ordner (DBSTUDIO_MCP_ALLOWED_ROOTS)' : 'Allowed Workspace Roots (DBSTUDIO_MCP_ALLOWED_ROOTS)'}
          </label>
          <input
            type="text"
            value={mcp.allowedRoots}
            onChange={(e) => updateConfig({ mcp: { ...mcp, allowedRoots: e.target.value } })}
            placeholder={isGerman ? 'z. B. C:\\Projekte\\MeinAppOrdner (leer = aktuelles Verzeichnis)' : 'e.g. C:\\Projects\\MyApp (empty = current working dir)'}
            className="w-full px-3 py-2 rounded-lg bg-[#262626] border border-[#444444] text-neutral-100 placeholder:text-neutral-500 font-mono text-[11px]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
            {isGerman ? 'CLI-Timeout in ms (DBSTUDIO_MCP_TIMEOUT_MS)' : 'CLI Timeout in ms (DBSTUDIO_MCP_TIMEOUT_MS)'}
          </label>
          <input
            type="number"
            min={1000}
            step={5000}
            value={mcp.timeoutMs}
            onChange={(e) =>
              updateConfig({ mcp: { ...mcp, timeoutMs: Math.max(1000, Number(e.target.value) || 60000) } })
            }
            className="w-full px-3 py-2 rounded-lg bg-[#262626] border border-[#444444] text-neutral-100 font-mono text-[11px]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
            {isGerman ? 'Optionaler dbstudio-cli-Pfad (DBSTUDIO_CLI_PATH)' : 'Optional dbstudio-cli Path (DBSTUDIO_CLI_PATH)'}
          </label>
          <input
            type="text"
            value={mcp.cliPath}
            onChange={(e) => updateConfig({ mcp: { ...mcp, cliPath: e.target.value } })}
            placeholder={isGerman ? 'leer = automatische Erkennung' : 'empty = auto-detect'}
            className="w-full px-3 py-2 rounded-lg bg-[#262626] border border-[#444444] text-neutral-100 placeholder:text-neutral-500 font-mono text-[11px]"
          />
        </div>
      </div>

      {/* Read-Only Guard */}
      <label className="flex items-start justify-between gap-3 p-3 rounded-lg bg-[#2a2a2a] border border-[#404040] text-xs cursor-pointer">
        <div className="flex items-start gap-2">
          <Shield size={15} className="text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white">
              {isGerman ? 'Read-Only-Modus aktivieren (empfohlen)' : 'Enable Read-Only Mode (recommended)'}
            </span>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              {isGerman
                ? 'Erlaubt Analyse-, Diff-, Dry-Run- und Quality-Checks, blockiert aber schreibende Tool-Aufrufe (generate ohne dryRun, refresh-context).'
                : 'Allows validation, diff, dry-run, and quality checks while blocking mutating tool calls (generate without dryRun, refresh-context).'}
            </p>
          </div>
        </div>
        <input
          type="checkbox"
          checked={mcp.readOnly}
          onChange={(e) => updateConfig({ mcp: { ...mcp, readOnly: e.target.checked } })}
          className="mt-1 h-4 w-4 accent-indigo-500 cursor-pointer shrink-0"
        />
      </label>

      {/* Live mcp_config.json Vorschau */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
            <Terminal size={13} className="text-sky-400" />
            mcp_config.json
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-200 border border-indigo-500/40 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>{copied ? (isGerman ? 'Kopiert!' : 'Copied!') : (isGerman ? 'Konfiguration kopieren' : 'Copy Configuration')}</span>
          </button>
        </div>
        <pre className="p-3 rounded-lg bg-[#1e1e1e] border border-[#3d3d3d] text-[11px] font-mono text-sky-200 overflow-x-auto select-text">
          {configSnippet}
        </pre>
      </div>

      {/* 6 MCP Tools Übersicht */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-neutral-300">
          {isGerman ? 'Verfügbare MCP-Tools (6)' : 'Available MCP Tools (6)'}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {MCP_TOOLS_CATALOG.map((tool) => {
            const blocked = mcp.readOnly && tool.mutates;
            return (
              <div
                key={tool.name}
                className={`p-2.5 rounded-lg border text-[11px] ${
                  blocked
                    ? 'bg-[#262626] border-amber-500/20 text-neutral-400'
                    : 'bg-[#2a2a2a] border-[#3d3d3d] text-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-indigo-300 truncate">{tool.name}</span>
                  {blocked ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 shrink-0">
                      <Lock size={10} /> Read-Only
                    </span>
                  ) : (
                    <span className="text-[10px] text-emerald-400 shrink-0">
                      {tool.mutates ? (isGerman ? 'Schreibend' : 'Write') : 'Read'}
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] text-neutral-400 mt-1">{isGerman ? tool.descDe : tool.descEn}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
