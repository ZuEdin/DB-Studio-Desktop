import React, { useCallback, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Archive, GitBranch, GitCommit, DownloadCloud, UploadCloud, RefreshCw, Container, Hammer, Activity, Square, Database, Share2, Image } from 'lucide-react';
import {
  BackupEntry,
  buildLocalTauriApp,
  createLocalBackup,
  DockerComposePreset,
  generateDockerCompose,
  listLocalBackups,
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

export const LocalGitBackupPanel: React.FC = () => {
  const store = useProjectStore();
  const ui = useUIStore();
  const deployDir = store.backendConfig?.localDeployDir || '';

  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [processes, setProcesses] = useState<RunningProcessInfo[]>([]);
  const [lanStatus, setLanStatus] = useState<LanServerStatus>({ running: false, port: 3030 });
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
      const list = await listLocalBackups();
      setBackups(list.slice(0, 5));
    } catch {
      // ignore
    }
  }, []);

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
      ui.addToast('Bitte zuerst ein Projekt öffnen.', 'info');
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
            pages: store.pages,
          },
        },
        null,
        2
      );
      const res = await createLocalBackup(store.projectName || 'Datenbank', payload);
      ui.addToast(`Backup gespeichert (${res.totalBackups} Stände aktiv).`, 'success');
      await refreshBackups();
    } catch (e: any) {
      ui.addToast(`Backup fehlgeschlagen: ${e?.message || e}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const runGitAction = async (name: string, fn: () => Promise<{ success: boolean; stdout: string; stderr: string }>) => {
    if (!deployDir) {
      ui.addToast('Bitte zuerst einen Zielordner unter Bereitstellung wählen.', 'warning');
      return;
    }
    setBusy(name);
    try {
      const res = await fn();
      setGitOutput([res.stdout, res.stderr].filter(Boolean).join('\n') || (res.success ? 'OK' : 'Fehler'));
      ui.addToast(res.success ? `Git ${name} erfolgreich.` : `Git ${name} fehlgeschlagen.`, res.success ? 'success' : 'error');
      await refreshGit();
    } catch (e: any) {
      ui.addToast(`Git-Fehler: ${e?.message || e}`, 'error');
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
              Lokale Backups &amp; Rotation (.dbsp)
            </h2>
          </div>
          <button
            onClick={() => void handleBackupNow()}
            disabled={busy === 'backup'}
            className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busy === 'backup' ? 'Sichert...' : 'Backup jetzt erstellen'}
          </button>
        </div>
        {backups.length > 0 ? (
          <div className="space-y-1">
            {backups.map((b) => (
              <div key={b.filePath} className="flex items-center justify-between text-[11px] bg-[#2a2a2a] px-2.5 py-1.5 rounded border border-[#3e3e3e]">
                <span className="font-mono text-neutral-200 truncate">{b.fileName}</span>
                <span className="text-neutral-400 shrink-0">{b.sizeKb} KB</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-neutral-400">Noch keine lokalen Backups in Dokumente\DB Studio Pro\Backups.</p>
        )}
      </div>

      {/* Lokales Git & Docker/Packaging */}
      <div className="pt-3 border-t border-[#444444] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch size={16} className="text-indigo-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              Lokales Git &amp; Packaging (Zielordner)
            </h2>
          </div>
          <button
            onClick={() => void refreshGit()}
            className="px-2 py-1 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-300 text-[11px] flex items-center gap-1"
          >
            <RefreshCw size={11} /> Status
          </button>
        </div>

        <p className="text-[11px] font-mono text-neutral-400 truncate">
          Zielordner: {deployDir || 'Noch kein Zielordner für dieses Projekt gewählt'}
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
                    placeholder="Commit-Nachricht..."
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
                      placeholder="Remote-URL (origin) setzen, z. B. https://github.com/user/repo.git"
                      className="flex-1 min-w-[220px] px-2.5 py-1 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
                    />
                    <button
                      onClick={() => void runGitAction('remote', () => localGitSetRemote(deployDir, remoteUrl))}
                      disabled={busy !== null || !remoteUrl.trim()}
                      className="px-2.5 py-1 rounded bg-indigo-700 hover:bg-indigo-600 disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      Remote (origin) setzen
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
                    return { success: true, stdout: `docker-compose.yml erstellt: ${p}`, stderr: '' };
                  })
                }
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-cyan-800 hover:bg-cyan-700 text-white text-xs flex items-center gap-1"
              >
                <Container size={12} /> Compose erzeugen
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
                      stdout: `${count} Tauri-Icon(s) nach src-tauri/icons synchronisiert.`,
                      stderr: '',
                    };
                  })
                }
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-xs flex items-center gap-1"
              >
                <Image size={12} /> Icons sync
              </button>
              <button
                onClick={() => void runGitAction('tauri build', () => buildLocalTauriApp(deployDir))}
                disabled={busy !== null}
                className="px-2.5 py-1.5 rounded bg-purple-700 hover:bg-purple-600 text-white text-xs flex items-center gap-1"
              >
                <Hammer size={12} /> {busy === 'tauri build' ? 'Baue...' : 'Tauri Build'}
              </button>
              {busy === 'tauri build' && (
                <button
                  onClick={() => void stopLocalRunner('tauri_build')}
                  className="px-2.5 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Square size={12} /> Build abbrechen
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
              Laufende lokale Runner (PID-Verwaltung)
            </h2>
          </div>
          <button
            onClick={() => void refreshProcesses()}
            className="px-2 py-1 rounded bg-[#2a2a2a] hover:bg-[#3a3a3a] text-neutral-300 text-[11px] flex items-center gap-1"
          >
            <RefreshCw size={11} /> Aktualisieren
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
                    ui.addToast(`Runner ${proc.projectName} (PID ${proc.pid}) gestoppt.`, 'info');
                    await refreshProcesses();
                  }}
                  className="px-2 py-1 rounded bg-red-700/80 hover:bg-red-600 text-white text-[11px] flex items-center gap-1 shrink-0"
                >
                  <Square size={10} /> Stoppen
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-neutral-400">Aktuell läuft kein lokaler Runner-Prozess.</p>
        )}
      </div>

      {/* SQLite-Live-Persistenz & Eingebetteter LAN-Team-Server */}
      <div className="pt-3 border-t border-[#444444] grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3 rounded-lg bg-[#2a2a2a] border border-[#3e3e3e] space-y-2">
          <div className="flex items-center gap-2">
            <Database size={14} className="text-sky-400" />
            <span className="text-xs font-semibold text-white">Lokale .sqlite-Persistenz</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            Synchronisiert alle Tabellen &amp; Datensätze in eine begleitende <code className="text-neutral-300">.sqlite</code>-Datei auf der Festplatte.
          </p>
          <button
            onClick={async () => {
              if (!store.projectId) {
                ui.addToast('Bitte zuerst ein Projekt öffnen.', 'info');
                return;
              }
              setBusy('sqlite');
              try {
                const path = await sqliteSyncProjectTables(store.projectName || 'Datenbank', store.tables as any);
                ui.addToast(`SQLite synchronisiert: ${path}`, 'success');
              } catch (e: any) {
                ui.addToast(`SQLite-Sync Fehler: ${e?.message || e}`, 'error');
              } finally {
                setBusy(null);
              }
            }}
            disabled={busy !== null}
            className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busy === 'sqlite' ? 'Synchronisiert...' : 'Jetzt in .sqlite sichern'}
          </button>
        </div>

        <div className="p-3 rounded-lg bg-[#2a2a2a] border border-[#3e3e3e] space-y-2">
          <div className="flex items-center gap-2">
            <Share2 size={14} className="text-purple-400" />
            <span className="text-xs font-semibold text-white">LAN-Team-Server (Rust)</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            {lanStatus.running && lanStatus.lanUrl
              ? `Aktiv im Büro-LAN unter ${lanStatus.lanUrl}/api/project`
              : 'Teilt das aktuelle .dbsp-Projekt im lokalen Netzwerk ohne Node.js.'}
          </p>
          {!lanStatus.running ? (
            <button
              onClick={async () => {
                if (!store.projectId) {
                  ui.addToast('Bitte zuerst ein Projekt öffnen.', 'info');
                  return;
                }
                setBusy('lan');
                try {
                  const st = await startLanTeamServer(3030, store.projectId);
                  setLanStatus(st);
                  ui.addToast(`LAN-Server aktiv: ${st.lanUrl}`, 'success');
                } catch (e: any) {
                  ui.addToast(`LAN-Server Fehler: ${e?.message || e}`, 'error');
                } finally {
                  setBusy(null);
                }
              }}
              disabled={busy !== null}
              className="px-3 py-1.5 rounded bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-semibold"
            >
              LAN-Server starten (Port 3030)
            </button>
          ) : (
            <button
              onClick={async () => {
                setLanStatus(await stopLanTeamServer());
                ui.addToast('LAN-Team-Server gestoppt.', 'info');
              }}
              className="px-3 py-1.5 rounded bg-red-700 hover:bg-red-600 text-white text-xs font-semibold"
            >
              LAN-Server stoppen
            </button>
          )}
        </div>
      </div>

      {/* Standalone Access-Runtime-Modus & Startformular */}
      {store.projectId && (
        <div className="pt-3 border-t border-[#444444] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-white">Standalone „Access-Runtime-Modus“</div>
            <div className="text-[11px] text-neutral-400">
              Öffnet diese .dbsp-Datei direkt im Endanwender-Modus ohne Designer-Ribbon (auch per <code className="text-neutral-300">--runtime</code>).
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
              <option value="">Startformular: Automatisch</option>
              {store.forms.map((f) => (
                <option key={f.id} value={f.id}>
                  Formular: {f.name}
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
                  await store.saveProject();
                  ui.addToast(
                    e.target.checked ? 'Runtime-Modus in .dbsp aktiviert.' : 'Runtime-Modus deaktiviert.',
                    'success'
                  );
                }}
              />
              <span>Runtime-Modus aktiv</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
