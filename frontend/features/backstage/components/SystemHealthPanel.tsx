import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileText,
  FolderOpen,
  Power,
  RefreshCw,
  Skull,
  Terminal,
  XCircle,
} from 'lucide-react';
import { openUrl } from '@tauri-apps/plugin-opener';
import {
  checkLatestToolVersions,
  EnvironmentHealth,
  getAppLogsDir,
  getEnvironmentHealth,
  getWindowsAutostart,
  killPortProcess,
  LatestToolVersions,
  launchToolUpdate,
  readRecentAppLogs,
  revealInExplorer,
  setWindowsAutostart,
} from '../../../services/localOpsService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useUIStore } from '../../../stores/useUIStore';

function extractSemverParts(raw?: string | null): [number, number, number] | null {
  if (!raw) return null;
  const match = raw.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
}

function compareSemver(
  installedRaw?: string | null,
  latestRaw?: string | null
): 'up_to_date' | 'update_available' | 'unknown' {
  const inst = extractSemverParts(installedRaw);
  const lat = extractSemverParts(latestRaw);
  if (!inst || !lat) return 'unknown';
  for (let i = 0; i < 3; i++) {
    if (inst[i] < lat[i]) return 'update_available';
    if (inst[i] > lat[i]) return 'up_to_date';
  }
  return 'up_to_date';
}

export const SystemHealthPanel: React.FC = () => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const [health, setHealth] = useState<EnvironmentHealth | null>(null);
  const [latestVersions, setLatestVersions] = useState<LatestToolVersions | null>(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [autostart, setAutostart] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [portInput, setPortInput] = useState('5173');
  const [portBusy, setPortBusy] = useState(false);
  const [portMessage, setPortMessage] = useState<string | null>(null);
  const [appLogsPreview, setAppLogsPreview] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!isTauriRuntime()) return;
    setLoadingHealth(true);
    setLoadingLatest(true);
    try {
      const [h, auto] = await Promise.all([
        getEnvironmentHealth(),
        getWindowsAutostart().catch(() => false),
      ]);
      setHealth(h);
      setAutostart(auto);
    } catch (err: any) {
      ui.addToast(t('system_health.check_error', { msg: err?.message || err }), 'error');
    } finally {
      setLoadingHealth(false);
    }

    try {
      const latest = await checkLatestToolVersions();
      setLatestVersions(latest);
    } catch {
      // Offline / Timeout still keeps local status intact
    } finally {
      setLoadingLatest(false);
    }
  }, [ui]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleToggleAutostart = async () => {
    if (!isTauriRuntime() || autostartBusy) return;
    setAutostartBusy(true);
    try {
      const next = await setWindowsAutostart(!autostart);
      setAutostart(next);
      ui.addToast(
        next ? t('system_health.autostart_on') : t('system_health.autostart_off'),
        'success'
      );
    } catch (err: any) {
      ui.addToast(t('system_health.autostart_error', { msg: err?.message || err }), 'error');
    } finally {
      setAutostartBusy(false);
    }
  };

  const handleKillPort = async () => {
    const portNum = Number(portInput);
    if (!Number.isInteger(portNum) || portNum <= 0 || portNum > 65535) {
      ui.addToast(t('system_health.invalid_port'), 'warning');
      return;
    }
    setPortBusy(true);
    setPortMessage(null);
    try {
      const res = await killPortProcess(portNum);
      setPortMessage(res.message);
      ui.addToast(res.message, res.killedCount > 0 ? 'success' : 'info');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setPortMessage(msg);
      ui.addToast(t('system_health.port_error', { msg }), 'error');
    } finally {
      setPortBusy(false);
    }
  };

  const handleLaunchUpdate = async (toolId: string, label: string, downloadUrl?: string) => {
    try {
      const cmd = await launchToolUpdate(toolId);
      ui.addToast(`Terminal für ${label} gestartet (${cmd}).`, 'info');
    } catch (err: any) {
      if (downloadUrl) {
        try {
          await openUrl(downloadUrl);
          ui.addToast(`Download-Seite für ${label} im Browser geöffnet.`, 'info');
          return;
        } catch {
          // fall through to error toast
        }
      }
      ui.addToast(err?.message || String(err), 'error');
    }
  };

  const handleOpenDownloadUrl = async (label: string, downloadUrl: string) => {
    try {
      await openUrl(downloadUrl);
    } catch (err: any) {
      ui.addToast(`Link für ${label} konnte nicht geöffnet werden: ${err?.message || err}`, 'error');
    }
  };

  if (!isTauriRuntime()) {
    return null;
  }

  const tools = health
    ? [
        {
          id: 'rust',
          label: 'Rust (rustc)',
          installed: health.rust.installed,
          version: health.rust.version,
          latest: latestVersions?.rust,
          downloadUrl: 'https://www.rust-lang.org/tools/install',
        },
        {
          id: 'cargo',
          label: 'Cargo',
          installed: health.cargo.installed,
          version: health.cargo.version,
          latest: latestVersions?.rust,
          downloadUrl: 'https://www.rust-lang.org/tools/install',
        },
        {
          id: 'tauriCli',
          label: 'Tauri CLI',
          installed: health.tauriCli.installed,
          version: health.tauriCli.version,
          latest: latestVersions?.tauriCli,
          downloadUrl: 'https://v2.tauri.app/start/prerequisites/',
        },
        {
          id: 'dotnetSdk',
          label: '.NET SDK',
          installed: health.dotnetSdk.installed,
          version: health.dotnetSdk.version
            ? `${health.dotnetSdk.version}${health.dotnetSdk.sdks.length > 1 ? ` (+${health.dotnetSdk.sdks.length - 1})` : ''}`
            : null,
          latest: latestVersions?.dotnetSdk,
          downloadUrl: 'https://dotnet.microsoft.com/download',
        },
        {
          id: 'nodejs',
          label: 'Node.js',
          installed: health.nodejs.installed,
          version: health.nodejs.version,
          latest: latestVersions?.nodejs,
          downloadUrl: 'https://nodejs.org/en/download',
        },
        {
          id: 'npm',
          label: 'npm',
          installed: health.npm.installed,
          version: health.npm.version,
          latest: latestVersions?.npm,
          downloadUrl: 'https://www.npmjs.com/package/npm',
        },
        {
          id: 'php',
          label: 'PHP',
          installed: health.php.installed,
          version: health.php.version,
          latest: latestVersions?.php,
          downloadUrl: 'https://windows.php.net/download/',
        },
        {
          id: 'docker',
          label: 'Docker',
          installed: health.docker.installed,
          version: health.docker.version,
          latest: null,
          downloadUrl: 'https://www.docker.com/products/docker-desktop/',
        },
        {
          id: 'git',
          label: 'Git',
          installed: health.git.installed,
          version: health.git.version,
          latest: latestVersions?.git,
          downloadUrl: 'https://git-scm.com/downloads',
        },
      ]
    : [];

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Cpu size={16} className="text-emerald-400" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">
            {t('system_health.title')}
          </h3>
          {health?.osPlatform && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#252525] border border-[#444444] text-neutral-300">
              {health.osPlatform}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void getAppLogsDir()
                .then((dir) => revealInExplorer(dir))
                .catch((err) => ui.addToast(t('system_health.logs_dir_error', { msg: err?.message || err }), 'error'));
            }}
            className="px-2.5 py-1 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-200 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen size={12} />
            <span>{t('system_health.open_logs_dir')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (appLogsPreview !== null) {
                setAppLogsPreview(null);
              } else {
                void readRecentAppLogs(80)
                  .then((txt) => setAppLogsPreview(txt || t('system_health.no_logs')))
                  .catch((err) => ui.addToast(t('system_health.logs_error', { msg: err?.message || err }), 'error'));
              }
            }}
            className="px-2.5 py-1 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-200 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <FileText size={12} />
            <span>{appLogsPreview !== null ? t('system_health.hide_log') : t('system_health.show_log')}</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loadingHealth}
            className="px-2.5 py-1 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-200 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={12} className={loadingHealth ? 'animate-spin' : ''} />
            <span>{loadingHealth ? t('system_health.checking') : t('system_health.recheck')}</span>
          </button>
        </div>
      </div>

      {appLogsPreview !== null && (
        <pre className="p-3 rounded-lg bg-[#1d1d1d] border border-[#3d3d3d] text-[10px] font-mono text-neutral-300 overflow-x-auto max-h-40 whitespace-pre-wrap">
          {appLogsPreview}
        </pre>
      )}

      {/* SDK & Tool Status Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {tools.map((tool) => {
          const updateState = tool.installed
            ? compareSemver(tool.version, tool.latest)
            : 'unknown';
          return (
            <div
              key={tool.label}
              className="p-3 rounded-lg bg-[#2a2a2a] border border-[#404040] flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {tool.installed ? (
                    <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle size={14} className="text-neutral-500 shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-neutral-100 truncate">
                    {tool.label}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-mono truncate ${
                    tool.installed ? 'text-emerald-300' : 'text-neutral-500'
                  }`}
                  title={tool.version || t('system_health.not_installed')}
                >
                  {tool.installed
                    ? tool.version || t('system_health.installed')
                    : t('system_health.missing')}
                </span>
              </div>

              {(tool.latest || loadingLatest) && (
                <div className="flex items-center justify-between gap-2 text-[10px] pt-1 border-t border-[#363636]">
                  <span className="text-neutral-400 truncate">
                    {tool.latest ? `Aktuell: ${tool.latest}` : 'Prüfe Online-Version...'}
                  </span>
                  {tool.latest && tool.installed && updateState === 'update_available' && (
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleLaunchUpdate(tool.id, tool.label, tool.downloadUrl)}
                        title={`Update-Befehl im Terminal öffnen (${tool.label})`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-500/40 font-semibold cursor-pointer transition-colors"
                      >
                        <Terminal size={10} />
                        Update
                      </button>
                      {tool.downloadUrl && (
                        <button
                          type="button"
                          onClick={() => void handleOpenDownloadUrl(tool.label, tool.downloadUrl)}
                          title={`Download-Seite im Browser öffnen (${tool.downloadUrl})`}
                          className="p-0.5 rounded bg-[#363636] hover:bg-[#4a4a4a] text-neutral-300 hover:text-white border border-[#4a4a4a] cursor-pointer transition-colors"
                        >
                          <ExternalLink size={10} />
                        </button>
                      )}
                    </div>
                  )}
                  {tool.latest && tool.installed && updateState === 'up_to_date' && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-500/30 font-semibold shrink-0">
                      Aktuell
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Port-Blocker freigeben + Windows-Autostart */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="p-3.5 rounded-lg bg-[#2a2a2a] border border-[#404040] space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Activity size={14} className="text-amber-400" />
            <span>{t('system_health.port_killer_title')}</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={65535}
              value={portInput}
              onChange={(e) => setPortInput(e.target.value)}
              placeholder="5173"
              className="w-28 px-2.5 py-1.5 rounded bg-[#222222] border border-[#4a4a4a] text-xs font-mono text-neutral-100"
            />
            <button
              type="button"
              onClick={() => void handleKillPort()}
              disabled={portBusy}
              className="px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Skull size={13} />
              <span>{portBusy ? t('system_health.stopping') : t('system_health.free_port')}</span>
            </button>
          </div>
          {portMessage && <p className="text-[11px] text-neutral-300">{portMessage}</p>}
        </div>

        <div className="p-3.5 rounded-lg bg-[#2a2a2a] border border-[#404040] flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Power size={14} className="text-indigo-400" />
              <span>{t('system_health.autostart_title')}</span>
            </div>
            <p className="text-[11px] text-neutral-400">
              {t('system_health.autostart_desc')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleAutostart()}
            disabled={autostartBusy}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
              autostart
                ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30'
                : 'bg-[#383838] border-[#4e4e4e] text-neutral-300 hover:bg-[#444444]'
            }`}
          >
            {autostart ? t('system_health.enabled') : t('system_health.disabled')}
          </button>
        </div>
      </div>
    </div>
  );
};
