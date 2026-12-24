import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { History, RefreshCw, GitPullRequest, GitBranch, GitCommit, DownloadCloud, UploadCloud } from 'lucide-react';
import { invokeIpc, isTauriRuntime } from '../../services/tauriIpc';
import { useProjectStore } from '../../stores/useProjectStore';
import { useUIStore } from '../../stores/useUIStore';
import {
  CicdProvider,
  CicdStack,
  createRemoteGitRepo,
  generateCicdPipeline,
  localGitClone,
  localGitCommit,
  localGitInit,
  localGitPull,
  localGitPush,
  localGitSetRemote,
  localGitStatus,
} from '../../services/localOpsService';
import { SchemaCommit } from './version-control/types';
import { useVersionControl } from './version-control/useVersionControl';
import { VersionControlForm } from './version-control/VersionControlForm';
import { VersionControlList } from './version-control/VersionControlList';
import { VersionControlDetails } from './version-control/VersionControlDetails';
import { VersionControlJsonModal } from './version-control/VersionControlJsonModal';
import { VersionControlBranchSelector } from './version-control/VersionControlBranchSelector';
import { VersionControlRemoteSettings } from './version-control/VersionControlRemoteSettings';
import { VersionControlMergeRequestModal } from './version-control/VersionControlMergeRequestModal';

function computeSchemaDiff(selectedCommit: SchemaCommit | null, previousCommit: SchemaCommit | null) {
  if (!selectedCommit) return { added: [], removed: [], modified: [] };
  const current = selectedCommit.tables;
  const base = previousCommit ? previousCommit.tables : [];
  const added: string[] = [];
  const removed: string[] = [];
  const modified: { tableName: string; fieldDiffs: string[] }[] = [];

  current.forEach((t) => {
    const baseTable = base.find((bt) => bt.id === t.id);
    if (!baseTable) {
      added.push(t.name);
      return;
    }
    const fieldDiffs: string[] = [];
    if (baseTable.name !== t.name) fieldDiffs.push(`Umbenannt von '${baseTable.name}' in '${t.name}'`);
    t.fields.forEach((f) => {
      const bf = baseTable.fields.find((x) => x.id === f.id);
      if (!bf) fieldDiffs.push(`Spalte hinzugefügt: '${f.name}' (${f.type})`);
      else if (bf.name !== f.name || bf.type !== f.type) {
        fieldDiffs.push(`Spalte geändert: '${bf.name}' (${bf.type}) -> '${f.name}' (${f.type})`);
      }
    });
    baseTable.fields.forEach((bf) => {
      if (!t.fields.some((f) => f.id === bf.id)) fieldDiffs.push(`Spalte entfernt: '${bf.name}'`);
    });
    if (fieldDiffs.length > 0) modified.push({ tableName: t.name, fieldDiffs });
  });

  base.forEach((bt) => {
    if (!current.some((t) => t.id === bt.id)) removed.push(bt.name);
  });

  return { added, removed, modified };
}

export const VersionControlView: React.FC = () => {
  const { t } = useTranslation();
  const vc = useVersionControl();
  const projectStore = useProjectStore();
  const ui = useUIStore();
  const deployDir = projectStore.backendConfig?.localDeployDir || '';
  const [showMRModal, setShowMRModal] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [commitAuthor, setCommitAuthor] = useState('Me');
  const [showJsonModal, setShowJsonModal] = useState<string | null>(null);

  const [localRepoActive, setLocalRepoActive] = useState(false);
  const [localGitOutput, setLocalGitOutput] = useState('');
  const [localCommitText, setLocalCommitText] = useState('DB Studio Pro Update');
  const [localCloneUrl, setLocalCloneUrl] = useState('');
  const [localRemoteUrl, setLocalRemoteUrl] = useState('');
  const [repoProvider, setRepoProvider] = useState<CicdProvider>('github');
  const [repoToken, setRepoToken] = useState('');
  const [repoName, setRepoName] = useState('');
  const [repoPrivate, setRepoPrivate] = useState(true);
  const [cicdStack, setCicdStack] = useState<CicdStack>('node-react');
  const [localGitBusy, setLocalGitBusy] = useState(false);

  const refreshLocalGit = async () => {
    if (!isTauriRuntime() || !deployDir) return;
    try {
      const res = await localGitStatus(deployDir);
      setLocalRepoActive(Boolean(res.isRepo));
      setLocalGitOutput(res.stdout || res.stderr || '');
    } catch (e: any) {
      setLocalGitOutput(e?.message || String(e));
    }
  };

  useEffect(() => {
    void refreshLocalGit();
  }, [deployDir]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void invokeIpc<string | null>('load_secure_secret', { key: `git_pat_${repoProvider}` })
      .then((val) => {
        if (val) setRepoToken(val);
      })
      .catch(() => {});
  }, [repoProvider]);

  const runLocalGit = async (label: string, fn: () => Promise<{ success: boolean; stdout: string; stderr: string }>) => {
    if (!deployDir) {
      ui.addToast('Bitte zuerst unter Bereitstellung → Zielordner wählen einen Ordner festlegen.', 'warning');
      return;
    }
    setLocalGitBusy(true);
    try {
      const res = await fn();
      setLocalGitOutput([res.stdout, res.stderr].filter(Boolean).join('\n') || (res.success ? 'OK' : 'Fehler'));
      ui.addToast(res.success ? `Git ${label} erfolgreich.` : `Git ${label} fehlgeschlagen.`, res.success ? 'success' : 'error');
      await refreshLocalGit();
    } catch (e: any) {
      ui.addToast(`Git-Fehler: ${e?.message || e}`, 'error');
    } finally {
      setLocalGitBusy(false);
    }
  };

  const selectedCommit = vc.commits.find((c) => c.id === vc.selectedCommitId) || null;
  const selIdx = selectedCommit ? vc.commits.findIndex((c) => c.id === selectedCommit.id) : -1;
  const previousCommit = selIdx !== -1 && selIdx < vc.commits.length - 1 ? vc.commits[selIdx + 1] : null;
  const diff = computeSchemaDiff(selectedCommit, previousCommit);

  const handleCreateCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim()) return;
    vc.createLocalCommit(commitMessage, commitAuthor);
    setCommitMessage('');
  };

  return (
    <div className="flex-1 bg-slate-50 dark:bg-slate-950 flex flex-col h-full overflow-hidden">
      <div className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <History className="text-amber-500" size={24} />
            <span>Git-Schema-Versionierung</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Echte GitHub &amp; GitLab REST-API-Synchronisation für Schema-Commits, Branches und Pull/Merge Requests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {vc.remote.connected && (
            <button
              type="button"
              onClick={() => setShowMRModal(true)}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded shadow transition-all"
            >
              <GitPullRequest size={14} />
              <span>
                {vc.remote.provider === 'gitlab' ? 'Merge Requests' : 'Pull Requests'} (
                {vc.mergeRequests.filter((m) => m.status === 'open').length})
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={vc.generateDefaultCommits}
            className="flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition text-slate-600 dark:text-slate-300"
            title={t('toolButtons.createInitialSchemaSnapshot')}
          >
            <RefreshCw size={12} />
            <span>{t('ribbonButtons.reset')}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        <div className="w-1/2 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full bg-white dark:bg-slate-900 overflow-y-auto">
          <div className="p-4 space-y-4">
            {isTauriRuntime() && (
              <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <GitBranch size={14} className="text-emerald-500" />
                    Lokales PC-Git (CLI)
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshLocalGit()}
                    className="text-[11px] px-2 py-0.5 rounded bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200"
                  >
                    {t('ribbonButtons.status')}
                  </button>
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  Ordner: {deployDir || 'Noch kein Zielordner unter Bereitstellung gewählt'}
                </div>
                {deployDir && (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!localRepoActive ? (
                        <>
                          <button
                            type="button"
                            disabled={localGitBusy}
                            onClick={() => void runLocalGit('init', () => localGitInit(deployDir))}
                            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                          >
                            git init
                          </button>
                          <input
                            type="text"
                            value={localCloneUrl}
                            onChange={(e) => setLocalCloneUrl(e.target.value)}
                            placeholder="https://github.com/user/repo.git"
                            className="flex-1 min-w-[160px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                          />
                          <button
                            type="button"
                            disabled={localGitBusy || !localCloneUrl.trim()}
                            onClick={() => void runLocalGit('clone', () => localGitClone(localCloneUrl, deployDir))}
                            className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold"
                          >
                            git clone
                          </button>
                        </>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={localCommitText}
                            onChange={(e) => setLocalCommitText(e.target.value)}
                            placeholder="Commit-Nachricht..."
                            className="flex-1 min-w-[140px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                          />
                          <button
                            type="button"
                            disabled={localGitBusy}
                            onClick={() => void runLocalGit('commit', () => localGitCommit(deployDir, localCommitText))}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <GitCommit size={12} /> Commit
                          </button>
                          <button
                            type="button"
                            disabled={localGitBusy}
                            onClick={() => void runLocalGit('pull', () => localGitPull(deployDir))}
                            className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs flex items-center gap-1"
                          >
                            <DownloadCloud size={12} /> Pull
                          </button>
                          <button
                            type="button"
                            disabled={localGitBusy}
                            onClick={() => void runLocalGit('push', () => localGitPush(deployDir))}
                            className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs flex items-center gap-1"
                          >
                            <UploadCloud size={12} /> Push
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 w-full pt-1">
                            <input
                              type="text"
                              value={localRemoteUrl}
                              onChange={(e) => setLocalRemoteUrl(e.target.value)}
                              placeholder="Remote-URL (origin) setzen, z. B. https://github.com/user/repo.git"
                              className="flex-1 min-w-[200px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                            />
                            <button
                              type="button"
                              disabled={localGitBusy || !localRemoteUrl.trim()}
                              onClick={() => void runLocalGit('remote', () => localGitSetRemote(deployDir, localRemoteUrl))}
                              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold"
                            >
                              {t('local_git_backup.set_remote')}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {localGitOutput && (
                      <pre className="p-2 rounded bg-slate-900 text-slate-200 text-[10px] font-mono overflow-x-auto max-h-24">
                        {localGitOutput}
                      </pre>
                    )}

                    {/* Remote Repo erstellen & CI/CD Pipeline generieren */}
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Remote-Repository erstellen &amp; CI/CD-Pipeline generieren
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={repoProvider}
                          onChange={(e) => setRepoProvider(e.target.value as CicdProvider)}
                          className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                        >
                          <option value="github">GitHub</option>
                          <option value="gitlab">GitLab</option>
                        </select>
                        <input
                          type="text"
                          value={repoName}
                          onChange={(e) => setRepoName(e.target.value)}
                          placeholder="Repo-Name (z. B. mein-db-projekt)"
                          className="flex-1 min-w-[140px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                        />
                        <input
                          type="password"
                          value={repoToken}
                          onChange={(e) => setRepoToken(e.target.value)}
                          placeholder="Personal Access Token (PAT)"
                          className="flex-1 min-w-[150px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                        />
                        <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={repoPrivate}
                            onChange={(e) => setRepoPrivate(e.target.checked)}
                          />
                          Privat
                        </label>
                        <button
                          type="button"
                          disabled={localGitBusy || !repoName.trim() || !repoToken.trim()}
                          onClick={() =>
                            void runLocalGit('create-repo', async () => {
                              await invokeIpc('save_secure_secret', {
                                key: `git_pat_${repoProvider}`,
                                value: repoToken,
                              }).catch(() => {});
                              const res = await createRemoteGitRepo({
                                provider: repoProvider,
                                token: repoToken,
                                repoName,
                                isPrivate: repoPrivate,
                                targetDir: deployDir,
                              });
                              if (res.cloneUrl) setLocalRemoteUrl(res.cloneUrl);
                              return { success: res.success, stdout: res.message, stderr: '' };
                            })
                          }
                          className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          {t('toolButtons.createRepository')}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={cicdStack}
                          onChange={(e) => setCicdStack(e.target.value as CicdStack)}
                          className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-xs"
                        >
                          <option value="node-react">Stack: Node.js / React</option>
                          <option value="dotnet">Stack: .NET / C#</option>
                          <option value="tauri">Stack: Tauri Desktop</option>
                        </select>
                        <button
                          type="button"
                          disabled={localGitBusy}
                          onClick={() =>
                            void runLocalGit('cicd', async () => {
                              const p = await generateCicdPipeline(deployDir, repoProvider, cicdStack);
                              return { success: true, stdout: `Pipeline erstellt: ${p}`, stderr: '' };
                            })
                          }
                          className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          {t('toolButtons.generateCiCdPipeline')}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <VersionControlBranchSelector
              branches={vc.branches}
              activeBranch={vc.activeBranch}
              onSelectBranch={vc.handleSelectBranch}
              onCreateBranch={(name) => void vc.handleCreateBranch(name)}
              onDeleteBranch={vc.handleDeleteBranch}
            />
            <VersionControlRemoteSettings
              remote={vc.remote}
              onUpdateRemote={vc.handleUpdateRemote}
              onPush={() => void vc.handlePush()}
              onPull={() => void vc.handlePull()}
              isSyncing={vc.isSyncing}
            />
          </div>

          <VersionControlForm
            commitMessage={commitMessage}
            setCommitMessage={setCommitMessage}
            commitAuthor={commitAuthor}
            setCommitAuthor={setCommitAuthor}
            tablesCount={vc.store.tables?.length || 0}
            relationshipsCount={vc.store.relationships?.length || 0}
            handleCreateCommit={handleCreateCommit}
          />
          <VersionControlList
            commits={vc.filteredCommits}
            selectedCommitId={vc.selectedCommitId}
            setSelectedCommitId={vc.setSelectedCommitId}
            generateDefaultCommits={vc.generateDefaultCommits}
          />
        </div>

        <div className="w-1/2 flex flex-col h-full bg-white dark:bg-slate-900">
          <VersionControlDetails
            selectedCommit={selectedCommit}
            previousCommit={previousCommit}
            diff={diff}
            setShowJsonModal={setShowJsonModal}
            handleCheckoutCommit={vc.handleCheckoutCommit}
            handleDeleteCommit={vc.handleDeleteCommit}
          />
        </div>
      </div>

      {showJsonModal && <VersionControlJsonModal showJsonModal={showJsonModal} onClose={() => setShowJsonModal(null)} />}

      {showMRModal && (
        <VersionControlMergeRequestModal
          onClose={() => setShowMRModal(false)}
          mergeRequests={vc.mergeRequests}
          branches={vc.branches}
          commits={vc.commits}
          onCreateMR={(...args) => void vc.handleCreateMR(...args)}
          onMergeMR={vc.handleMergeMR}
          onDeleteMR={vc.handleDeleteMR}
          provider={vc.remote.provider || 'github'}
        />
      )}
    </div>
  );
};
