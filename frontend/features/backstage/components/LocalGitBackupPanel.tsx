import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listen } from '@tauri-apps/api/event';
import { Archive, GitBranch, GitCommit, DownloadCloud, UploadCloud, RefreshCw, Container, Hammer, Activity, Square, Database, Share2, Image } from 'lucide-react';
import {
  BackupEntry,
  buildLocalTauriApp,
  createLocalBackup,
  DockerComposePreset,
  generateDockerCompose,
  listLocalBackups,
  restoreLocalBackup,
  listRunningProcesses,
  localGitCommit,
  localGitInit,
  localGitPull,
  localGitPush,
  localGitClone,
  localGitSetRemote,
  localGitStatus,
  runDockerCompose,
  RunningProcessInfo,
  stopLocalRunner,
  syncTauriIconsToProject,
} from '../../../services/localOpsService';
import { sqliteSyncProjectTables } from '../../../services/nativeDbService';
import { getLanServerStatus, LanServerStatus, startLanTeamServer, stopLanTeamServer } from '../../../services/lanServerService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';

export const LocalGitBackupPanel: React.FC<{ onRestored: () => Promise<void> }> = ({ onRestored }) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();
  const deployDir = store.backendConfig?.localDeployDir || '';

  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [processes, setProcesses] = useState<RunningProcessInfo[]>([]);
  const [lanStatus, setLanStatus] = useState<LanServerStatus>({ running: false, port: 3030, httpsPort: 3443 });
  const [lanHttpPort, setLanHttpPort] = useState(3030);
  const [lanEnableHttps, setLanEnableHttps] = useState(true);
  const [lanHttpsPort, setLanHttpsPort] = useState(3443);
  const [lanCertPath, setLanCertPath] = useState('');
  const [lanKeyPath, setLanKeyPath] = useState('');
  const [gitOutput, setGitOutput] = useState<string>('');
  const [isGitRepo, setIsGitRepo] = useState<boolean | null>(null);
  const [commitMsg, setCommitMsg] = useState('DB Studio Pro Update');
  const [cloneUrl, setCloneUrl] = useState('');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [dockerPreset, setDockerPreset] = useState<DockerComposePreset>('sqlite-fullstack');
  const [busy, setBusy] = useState<string | null>(null);

  const refreshBackups = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      setBackups([]);
      if (!store.projectId) return;
      const list = await listLocalBackups(store.projectId);
      if (useProjectStore.getState().projectId === store.projectId) setBackups(list);
    } catch (error) {
      useUIStore.getState().addToast(String(error), 'error');
    }
  }, [store.projectId]);

  const refreshGit = useCallback(async () => {
    if (!isTauriRuntime() || !deployDir) return;
    try {
      const res = await localGitStatus(deployDir);
      setIsGitRepo(Boolean(res.isRepo));
      setGitOutput(res.stdout || res.stderr || '');
    } catch (e: any) {
      setGitOutput(e?.message || String(e));
    }
  }, [deployDir]);

  const refreshProcesses = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      const list = await listRunningProcesses();
      setProcesses(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshLan = useCallback(async () => {
    if (!isTauriRuntime()) return;
    try {
      setLanStatus(await getLanServerStatus());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshBackups();
    void refreshGit();
    void refreshProcesses();
    void refreshLan();
  }, [refreshBackups, refreshGit, refreshProcesses, refreshLan]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;
    void listen<{ stream: string; line: string; done: boolean }>('build-log', (ev) => {
      if (!ev.payload?.line) return;
      setGitOutput((prev) => {
        const lines = prev ? prev.split('\n') : [];
        return [...lines.slice(-60), ev.payload.line].join('\n');
      });
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  if (!isTauriRuntime()) return null;

  const handleBackupNow = async () => {
    if (!store.projectId) {
      ui.addToast(t('local_git_backup.open_project_first'), 'info');
      return;
    }
    setBusy('backup');
    try {
      const payload = JSON.stringify(
        {
          id: store.projectId,
          name: store.projectName,
          lastModified: Date.now(),
          data: {
            tables: store.tables,
            queries: store.queries,
            forms: store.forms,
            reports: store.reports,
            charts: store.charts,
            workflows: store.workflows,
            relationships: store.relationships,
            layout: store.layout,
            tableGroups: store.tableGroups,
            backendConfig: store.backendConfig,
            lastSnapshot: store.lastSnapshot,
            pages: store.pages,
            customComponents: store.customComponents,
            tickets: store.tickets,
            chats: store.chats,
          },
        },
        null,
        2
      );
      const res = await createLocalBackup(store.projectId, payload);
      ui.addToast(t('local_git_backup.backup_saved', { count: res.totalBackups }), 'success');
      await refreshBackups();
    } catch (e: any) {
      ui.addToast(t('local_git_backup.backup_error', { msg: e?.message || e }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const runGitAction = async (name: string, fn: () => Promise<{ success: boolean; stdout: string; stderr: string }>) => {
    if (!deployDir) {
      ui.addToast(t('local_git_backup.select_deploy_dir'), 'warning');
      return;
    }
    setBusy(name);
    try {
      const res = await fn();
      setGitOutput([res.stdout, res.stderr].filter(Boolean).join('\n') || (res.success ? 'OK' : 'Error'));
      ui.addToast(res.success ? t('local_git_backup.git_ok', { name }) : t('local_git_backup.git_fail', { name }), res.success ? 'success' : 'error');
      await refreshGit();
    } catch (e: any) {
      ui.addToast(t('local_git_backup.git_error', { msg: e?.message || e }), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
      {/* Lokale Backups */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Archive size={16} className="text-amber-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('local_git_backup.backups_title')}
            </h2>
          </div>
          <button
            onClick={() => void handleBackupNow()}
            disabled={busy === 'backup'}
            className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busy === 'backup' ? t('local_git_backup.backing_up') : t('local_git_backup.backup_now')}
          </button>
        </div>
        {backups.length > 0 ? (
          <div className="space-y-1 max-h-60 overflow-auto">
            {backups.map((b) => (
              <div key={b.filePath} className="flex items-center justify-between text-[11px] bg-[#2a2a2a] px-2.5 py-1.5 rounded border border-[#3e3e3e]">
                <span title={b.filePath} className="text-neutral-200 truncate">{new Date(b.modifiedMs).toLocaleString()} {b.legacy && b.fileName}</span>
                {b.error ? <span className="text-rose-300">{b.error}</span> :
                <button className="text-blue-300 hover:underline" disabled={!!busy} onClick={async () => {
                  if (!store.projectId) return;
                  setBusy('restore');
                  try {
                    const name = await restoreLocalBackup(store.projectId, b);
                    await onRestored();
                    ui.addToast(`Lokale Projektkopie erstellt: ${name}`, 'success');
                  } catch (error) {
                    ui.addToast(String(error), 'error');
                  } finally {
                    setBusy(null);
                  }
                }}>{t('sharedBtns.restoreAsACopy')}</button>}
                <span className="text-neutral-400 shrink-0">{b.sizeKb} KB</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-neutral-400">{t('local_git_backup.no_backups')}</p>
        )}
      </div>

      {/* Lokales Git & Docker/Packaging */}
      <div className="pt-3 border-t border-[#444444] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch size={16} className="text-indigo-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('local_git_backup.git_title')}
            </h2>
          </div>
          <button
            onClick={() => void refreshGit()}
            className="px-2 py-1 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-300 text-[11px] flex items-center gap-1"
          >
            <RefreshCw size={11} /> {t('local_git_backup.status_btn')}
          </button>
        </div>

        <p className="text-[11px] font-mono text-neutral-400 truncate">
          {t('local_git_backup.target_dir')} {deployDir || t('local_git_backup.no_target_dir')}
        </p>

        {deployDir && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {!isGitRepo ? (
                <div className="flex flex-wrap items-center gap-2 w-full">
                  <button
                    onClick={() => void runGitAction('init', () => localGitInit(deployDir))}
                    disabled={busy !== null}
                    className="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    git init
                  </button>
                  <input
                    type="text"
                    value={cloneUrl}
                    onChange={(e) => setCloneUrl(e.target.value)}
                    placeholder="https://github.com/user/repo.git"
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
                  />
                  <button
                    onClick={() => void runGitAction('clone', () => localGitClone(cloneUrl, deployDir))}
                    disabled={busy !== null || !cloneUrl.trim()}
                    className="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    git clone
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                    placeholder={t('local_git_backup.commit_ph')}
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
                  />
                  <button
                    onClick={() => void runGitAction('commit', () => localGitCommit(deployDir, commitMsg))}
                    disabled={busy !== null}
                    className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <GitCommit size={12} /> Commit
                  </button>
                  <button
                    onClick={() => void runGitAction('pull', () => localGitPull(deployDir))}
                    disabled={busy !== null}
                    className="px-2.5 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-100 text-xs flex items-center gap-1"
                  >
                    <DownloadCloud size={12} /> Pull
                  </button>
                  <button
                    onClick={() => void runGitAction('push', () => localGitPush(deployDir))}
                    disabled={busy !== null}
                    className="px-2.5 py-1.5 rounded bg-[#3a3a3a] hover:bg-[#4a4a4a] text-neutral-100 text-xs flex items-center gap-1"
                  >
                    <UploadCloud size={12} /> Push
                  </button>
                  <div className="flex flex-wrap items-center gap-2 w-full pt-1">
                    <input
                      type="text"
                      value={remoteUrl}
                      onChange={(e) => setRemoteUrl(e.target.value)}
                      placeholder={t('local_git_backup.remote_ph')}
                      className="flex-1 min-w-[220px] px-2.5 py-1 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
                    />
                    <button
                      onClick={() => void runGitAction('remote', () => localGitSetRemote(deployDir, remoteUrl))}
                      disabled={busy !== null || !remoteUrl.trim()}
                      className="px-2.5 py-1 rounded bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      {t('local_git_backup.set_remote')}
                    </button>
                  </div>
                </>
              )}
              <select
                value={dockerPreset}
                onChange={(e) => setDockerPreset(e.target.value as DockerComposePreset)}
                className="px-2 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
              >
                <option value="sqlite-fullstack">Docker: SQLite Fullstack</option>
                <option value="postgres-fullstack">Docker: PostgreSQL + API + UI</option>
                <option value="mysql-fullstack">Docker: MySQL + API + UI</option>
                <option value="api-only">Docker: Nur API</option>
              </select>
              <button
                onClick={() =>
                  void runGitAction('docker compose yml', async () => {
                    const p = await generateDockerCompose(
                      deployDir,
                      dockerPreset,
                      store.projectName || 'dbstudio-app',
                      store.backendConfig?.port || 3001,
                      store.backendConfig?.frontendPort || 5173
                    );
                    return { success: true, stdout: t('local_git_backup.compose_created', { path: p }), stderr: '' };
                  })
                }
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-cyan-800 hover:bg-cyan-700 text-white text-xs flex items-center gap-1"
              >
                <Container size={12} /> {t('local_git_backup.compose_create')}
              </button>
              <button
                onClick={() => void runGitAction('docker up', () => runDockerCompose(deployDir, 'up'))}
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-cyan-700 hover:bg-cyan-600 text-white text-xs flex items-center gap-1"
              >
                <Container size={12} /> Docker Up
              </button>
              <button
                onClick={() =>
                  void runGitAction('icon sync', async () => {
                    const count = await syncTauriIconsToProject(deployDir);
                    return {
                      success: true,
                      stdout: t('local_git_backup.icons_synced', { count }),
                      stderr: '',
                    };
                  })
                }
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-xs flex items-center gap-1"
              >
                <Image size={12} /> {t('local_git_backup.icons_sync')}
              </button>
              <button
                onClick={() => void runGitAction('tauri build', () => buildLocalTauriApp(deployDir))}
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-purple-700 hover:bg-purple-600 text-white text-xs flex items-center gap-1"
              >
                <Hammer size={12} /> {busy === 'tauri build' ? t('local_git_backup.building') : 'Tauri Build'}
              </button>
              {busy === 'tauri build' && (
                <button
                  onClick={() => void stopLocalRunner('tauri_build')}
                  className="px-2.5 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Square size={12} /> {t('local_git_backup.cancel_build')}
                </button>
              )}
            </div>
            {gitOutput && (
              <pre className="p-2.5 rounded bg-[#1f1f1f] border border-[#3d3d3d] text-[10px] font-mono text-neutral-300 overflow-x-auto max-h-28">
                {gitOutput}
              </pre>
            )}
          </>
        )}
      </div>

      {/* Laufende lokale Runner-Prozesse (PID-Verwaltung) */}
      <div className="pt-3 border-t border-[#444444] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-emerald-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('local_git_backup.runners_title')}
            </h2>
          </div>
          <button
            onClick={() => void refreshProcesses()}
            className="px-2 py-1 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-300 text-[11px] flex items-center gap-1"
          >
            <RefreshCw size={11} /> {t('local_git_backup.refresh')}
          </button>
        </div>
        {processes.length > 0 ? (
          <div className="space-y-1.5">
            {processes.map((proc) => (
              <div key={proc.id} className="flex items-center justify-between gap-2 bg-[#2a2a2a] px-2.5 py-2 rounded border border-[#3e3e3e] text-[11px]">
                <div className="min-w-0">
                  <span className="font-semibold text-white">{proc.projectName}</span>
                  <span className="ml-2 font-mono text-emerald-400">Port {proc.port}</span>
                  <span className="ml-2 font-mono text-neutral-400">PID {proc.pid}</span>
                </div>
                <button
                  onClick={async () => {
                    await stopLocalRunner(proc.id);
                    ui.addToast(t('local_git_backup.runner_stopped', { name: proc.projectName, pid: proc.pid }), 'info');
                    await refreshProcesses();
                  }}
                  className="px-2 py-1 rounded bg-red-700/80 hover:bg-red-600 text-white text-[11px] flex items-center gap-1 shrink-0"
                >
                  <Square size={10} /> {t('local_git_backup.stop_btn')}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-neutral-400">{t('local_git_backup.no_runners')}</p>
        )}
      </div>

      {/* SQLite-Live-Persistenz & Eingebetteter LAN-Team-Server */}
      <div className="pt-3 border-t border-[#444444] grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg bg-[#2a2a2a] border border-[#3e3e3e] space-y-2">
          <div className="flex items-center gap-2">
            <Database size={14} className="text-sky-400" />
            <span className="text-xs font-semibold text-white">{t('local_git_backup.sqlite_title')}</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            {t('local_git_backup.sqlite_desc')}
          </p>
          <button
            onClick={async () => {
              if (!store.projectId) {
                ui.addToast(t('local_git_backup.open_project_first'), 'info');
                return;
              }
              setBusy('sqlite');
              try {
                const path = await sqliteSyncProjectTables(store.projectId, store.projectName || 'Datenbank', store.tables);
                if (!path) return;
                ui.addToast(t('local_git_backup.sqlite_synced', { path }), 'success');
              } catch (e: any) {
                ui.addToast(t('local_git_backup.sqlite_error', { msg: e?.message || e }), 'error');
              } finally {
                setBusy(null);
              }
            }}
            disabled={busy !== null}
            className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busy === 'sqlite' ? t('local_git_backup.sqlite_busy') : t('local_git_backup.sqlite_btn')}
          </button>
        </div>

        <div className="p-3 rounded-lg bg-[#2a2a2a] border border-[#3e3e3e] space-y-2">
          <div className="flex items-center gap-2">
            <Share2 size={14} className="text-purple-400" />
            <span className="text-xs font-semibold text-white">{t('local_git_backup.lan_title')}</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            {lanStatus.running && lanStatus.lanUrl
              ? t('local_git_backup.lan_active', { url: lanStatus.lanUrl })
              : t('local_git_backup.lan_desc')}
          </p>
          {lanStatus.running && lanStatus.httpsUrl && (
            <div className="text-[11px] font-mono text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
              <span>HTTPS: {lanStatus.httpsUrl}</span>
              <span className="text-[10px] text-emerald-400 uppercase">
                TLS: {lanStatus.tlsMode || 'self-signed'}
              </span>
            </div>
          )}
          {!lanStatus.running && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-neutral-400 shrink-0">HTTP Port:</label>
                <input
                  type="number"
                  value={lanHttpPort}
                  onChange={(e) => setLanHttpPort(Number(e.target.value) || 3030)}
                  className="w-20 px-2 py-1 rounded bg-[#222] border border-[#444] text-xs font-mono text-neutral-100"
                />
                <label className="flex items-center gap-1 text-[11px] text-neutral-300 cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={lanEnableHttps}
                    onChange={(e) => setLanEnableHttps(e.target.checked)}
                  />
                  <span>HTTPS</span>
                </label>
                {lanEnableHttps && (
                  <input
                    type="number"
                    value={lanHttpsPort}
                    onChange={(e) => setLanHttpsPort(Number(e.target.value) || 3443)}
                    className="w-20 px-2 py-1 rounded bg-[#222] border border-[#444] text-xs font-mono text-neutral-100"
                    title="HTTPS-Port"
                  />
                )}
              </div>
              {lanEnableHttps && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={lanCertPath}
                    onChange={(e) => setLanCertPath(e.target.value)}
                    placeholder="Optional: cert.pem (leer = Auto-Zertifikat)"
                    className="flex-1 px-2 py-1 rounded bg-[#222] border border-[#444] text-[11px] text-neutral-200"
                  />
                  <input
                    type="text"
                    value={lanKeyPath}
                    onChange={(e) => setLanKeyPath(e.target.value)}
                    placeholder="Optional: key.pem"
                    className="w-32 px-2 py-1 rounded bg-[#222] border border-[#444] text-[11px] text-neutral-200"
                  />
                </div>
              )}
            </div>
          )}
          {!lanStatus.running ? (
            <button
              onClick={async () => {
                if (!store.projectId) {
                  ui.addToast(t('local_git_backup.open_project_first'), 'info');
                  return;
                }
                setBusy('lan');
                try {
                  const st = await startLanTeamServer(lanHttpPort, store.projectId, {
                    enableHttps: lanEnableHttps,
                    httpsPort: lanHttpsPort,
                    certPath: lanCertPath.trim() || undefined,
                    keyPath: lanKeyPath.trim() || undefined,
                  });
                  setLanStatus(st);
                  ui.addToast(
                    st.httpsUrl
                      ? `${t('local_git_backup.lan_started', { url: st.lanUrl })} | HTTPS: ${st.httpsUrl}`
                      : t('local_git_backup.lan_started', { url: st.lanUrl }),
                    'success'
                  );
                } catch (e: any) {
                  ui.addToast(t('local_git_backup.lan_error', { msg: e?.message || e }), 'error');
                } finally {
                  setBusy(null);
                }
              }}
              disabled={busy !== null}
              className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {t('local_git_backup.lan_start')}
            </button>
          ) : (
            <button
              onClick={async () => {
                setLanStatus(await stopLanTeamServer());
                ui.addToast(t('local_git_backup.lan_stopped'), 'info');
              }}
              className="px-3 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-xs font-semibold"
            >
              {t('local_git_backup.lan_stop')}
            </button>
          )}
        </div>
      </div>

      {/* Standalone Access-Runtime-Modus & Startformular */}
      {store.projectId && (
        <div className="pt-3 border-t border-[#444444] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white">{t('local_git_backup.runtime_title')}</div>
            <div className="text-[11px] text-neutral-400">
              {t('local_git_backup.runtime_desc')}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={store.backendConfig?.startFormId || ''}
              onChange={(e) => {
                store.setBackendConfig({
                  ...store.backendConfig,
                  startFormId: e.target.value || undefined,
                });
              }}
              className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
            >
              <option value="">{t('local_git_backup.start_form_auto')}</option>
              {store.forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {t('local_git_backup.start_form_prefix', { name: f.name })}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-neutral-200 bg-[#2a2a2a] px-3 py-1.5 rounded border border-[#3e3e3e] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(store.backendConfig?.runtimeMode)}
                onChange={async (e) => {
                  store.setBackendConfig({
                    ...store.backendConfig,
                    runtimeMode: e.target.checked,
                  });
                  try {
                    await store.saveProject();
                  } catch (error) {
                    ui.addToast(String(error), 'error');
                    return;
                  }
                  ui.addToast(
                    e.target.checked ? t('local_git_backup.runtime_on') : t('local_git_backup.runtime_off'),
                    'success'
                  );
                }}
              />
              <span>{t('local_git_backup.runtime_active')}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
