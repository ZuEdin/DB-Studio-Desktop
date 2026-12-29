import React, { useCallback, useEffect, useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import {
  Archive,
  CheckCircle2,
  Database,
  ExternalLink,
  FolderGit2,
  GitBranch,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import {
  buildGitPublishFiles,
  connectGitAccount,
  createGitRepoWithAccount,
  disconnectGitAccount,
  getGitAccount,
  gitPublishProjectFiles,
  GitAccountPublic,
  GitProviderKind,
  GitRemoteRepoInfo,
  listGitRemoteRepos,
} from '../../../services/gitAccountService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';

const GITHUB_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=repo&description=DB+Studio+Pro+Desktop';

export const GitAccountConnectPanel: React.FC = () => {
  const store = useProjectStore();
  const ui = useUIStore();

  const [account, setAccount] = useState<GitAccountPublic | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [repos, setRepos] = useState<GitRemoteRepoInfo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  // Login form state
  const [provider, setProvider] = useState<GitProviderKind>('github');
  const [token, setToken] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [customUsername, setCustomUsername] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [connecting, setConnecting] = useState(false);

  // Publish state
  const [selectedRepoUrl, setSelectedRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [commitMessage, setCommitMessage] = useState('DB Studio Pro Sync: .dbsp, Schema, Frontend & Backend');
  const [includeDbsp, setIncludeDbsp] = useState(true);
  const [includeSchema, setIncludeSchema] = useState(true);
  const [includeFrontend, setIncludeFrontend] = useState(true);
  const [includeBackend, setIncludeBackend] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [lastPublishInfo, setLastPublishInfo] = useState<{
    success: boolean;
    message: string;
    repoWebUrl?: string;
    targetDir?: string;
  } | null>(null);

  // New repo mini-form
  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [creatingRepo, setCreatingRepo] = useState(false);

  const loadRepos = useCallback(async () => {
    if (!isTauriRuntime()) return;
    setLoadingRepos(true);
    try {
      const list = await listGitRemoteRepos();
      setRepos(list);
    } catch {
      // Custom provider or offline: keep list empty without blocking UI
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  const loadAccount = useCallback(async () => {
    if (!isTauriRuntime()) {
      setLoadingAccount(false);
      return;
    }
    setLoadingAccount(true);
    try {
      const acc = await getGitAccount();
      setAccount(acc);
      if (acc) {
        setSelectedRepoUrl((prev) => prev || acc.defaultRepoUrl || '');
        setBranch(acc.defaultBranch || 'main');
        void loadRepos();
      }
    } catch (err: any) {
      ui.addToast(`Git-Konto konnte nicht geladen werden: ${err?.message || err}`, 'error');
    } finally {
      setLoadingAccount(false);
    }
  }, [loadRepos, ui]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    if (!newRepoName && store.projectName) {
      const slug = store.projectName
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '');
      setNewRepoName(slug || 'db-studio-project');
    }
  }, [store.projectName, newRepoName]);

  if (!isTauriRuntime()) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      ui.addToast('Bitte ein Personal Access Token (PAT) eingeben.', 'warning');
      return;
    }
    setConnecting(true);
    try {
      const acc = await connectGitAccount({
        provider,
        token: token.trim(),
        baseUrl: provider === 'github' ? undefined : baseUrl.trim() || undefined,
        usernameOverride: provider === 'custom' ? customUsername.trim() : undefined,
        emailOverride: customEmail.trim() || undefined,
      });
      setAccount(acc);
      setToken('');
      setSelectedRepoUrl(acc.defaultRepoUrl || '');
      setBranch(acc.defaultBranch || 'main');
      ui.addToast(`Dauerhaft verbunden mit ${acc.provider.toUpperCase()} als @${acc.username}`, 'success');
      void loadRepos();
    } catch (err: any) {
      ui.addToast(String(err?.message || err), 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnectGitAccount();
      setAccount(null);
      setRepos([]);
      setSelectedRepoUrl('');
      setLastPublishInfo(null);
      ui.addToast('Git-Konto wurde getrennt.', 'info');
    } catch (err: any) {
      ui.addToast(String(err?.message || err), 'error');
    }
  };

  const handleCreateRepo = async () => {
    if (!newRepoName.trim()) {
      ui.addToast('Bitte einen Repository-Namen eingeben.', 'warning');
      return;
    }
    setCreatingRepo(true);
    try {
      const created = await createGitRepoWithAccount(newRepoName.trim(), newRepoPrivate);
      setRepos((prev) => [created, ...prev.filter((r) => r.cloneUrl !== created.cloneUrl)]);
      setSelectedRepoUrl(created.cloneUrl);
      if (created.defaultBranch) setBranch(created.defaultBranch);
      setShowCreateRepo(false);
      ui.addToast(`Repository '${created.fullName}' wurde erstellt und ausgewählt.`, 'success');
    } catch (err: any) {
      ui.addToast(String(err?.message || err), 'error');
    } finally {
      setCreatingRepo(false);
    }
  };

  const handlePublish = async () => {
    if (!account) {
      ui.addToast('Bitte zuerst mit einem Git-Konto anmelden.', 'warning');
      return;
    }
    if (!selectedRepoUrl.trim()) {
      ui.addToast('Bitte ein Repository auswählen oder eine Repository-URL eingeben.', 'warning');
      return;
    }
    if (!includeDbsp && !includeSchema && !includeFrontend && !includeBackend) {
      ui.addToast('Bitte mindestens einen Bereich (.dbsp, Schema, Frontend oder Backend) auswählen.', 'warning');
      return;
    }

    setPublishing(true);
    setLastPublishInfo(null);
    try {
      const { files, counts } = await buildGitPublishFiles(
        {
          projectId: store.projectId,
          projectName: store.projectName || 'DBStudioProject',
          tables: store.tables,
          relationships: store.relationships,
          queries: store.queries,
          forms: store.forms,
          reports: store.reports,
          pages: store.pages,
          customComponents: store.customComponents,
          workflows: store.workflows,
          charts: store.charts,
          layout: store.layout,
          tableGroups: store.tableGroups,
          lastSnapshot: store.lastSnapshot,
          tickets: store.tickets,
          chats: store.chats,
          backendConfig: store.backendConfig,
        },
        { includeDbsp, includeSchema, includeFrontend, includeBackend }
      );

      if (files.length === 0) {
        ui.addToast('Keine Dateien für die gewählte Auswahl erzeugt.', 'warning');
        setPublishing(false);
        return;
      }

      const res = await gitPublishProjectFiles({
        projectName: store.projectName || 'DBStudioProject',
        targetDir: store.backendConfig?.localDeployDir || undefined,
        remoteUrl: selectedRepoUrl.trim(),
        branch: branch.trim() || 'main',
        commitMessage: commitMessage.trim() || 'DB Studio Pro Sync',
        files,
      });

      const matchedRepo = repos.find((r) => r.cloneUrl === selectedRepoUrl.trim());
      const summary = `${res.message} (.dbsp: ${counts.dbsp}, Schema: ${counts.schema}, Frontend: ${counts.frontend}, Backend: ${counts.backend})`;

      setLastPublishInfo({
        success: res.success,
        message: summary,
        repoWebUrl: matchedRepo?.htmlUrl || selectedRepoUrl.trim().replace(/\.git$/i, ''),
        targetDir: res.targetDir,
      });
      ui.addToast(summary, res.success ? 'success' : 'error');
    } catch (err: any) {
      const msg = String(err?.message || err);
      setLastPublishInfo({ success: false, message: msg });
      ui.addToast(msg, 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <FolderGit2 size={18} className="text-indigo-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Dauerhafte Git-Verbindung &amp; Fullstack-Upload</h3>
            <p className="text-xs text-neutral-400">
              Einmalig anmelden (DPAPI-verschlüsselt gespeichert) und Datenbank-Schema, Frontend &amp; Backend direkt ins Repository pushen.
            </p>
          </div>
        </div>
        {account && (
          <span className="px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5 shrink-0">
            <CheckCircle2 size={12} />
            Verbunden
          </span>
        )}
      </div>

      {loadingAccount ? (
        <div className="flex items-center gap-2 text-xs text-neutral-400 py-3">
          <Loader2 size={14} className="animate-spin text-indigo-400" />
          <span>Prüfe gespeichertes Git-Konto…</span>
        </div>
      ) : !account ? (
        /* Anmeldung */
        <form onSubmit={handleConnect} className="space-y-4 pt-2 border-t border-[#444444]">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'github', label: 'GitHub', sub: 'github.com' },
                { id: 'gitlab', label: 'GitLab', sub: 'gitlab.com / Self-Hosted' },
                { id: 'custom', label: 'Eigener Server', sub: 'Gitea / Forgejo / HTTPS' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setProvider(item.id)}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  provider === item.id
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-[#2a2a2a] border-[#424242] text-neutral-300 hover:bg-[#303030]'
                }`}
              >
                <div className="text-xs font-semibold">{item.label}</div>
                <div className="text-[10.5px] text-neutral-400 mt-0.5">{item.sub}</div>
              </button>
            ))}
          </div>

          {provider !== 'github' && (
            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                Git-Server URL
              </label>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={provider === 'gitlab' ? 'https://gitlab.com' : 'https://git.firma.de'}
                className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {provider === 'custom' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                  Benutzername
                </label>
                <input
                  type="text"
                  value={customUsername}
                  onChange={(e) => setCustomUsername(e.target.value)}
                  placeholder="max.mustermann"
                  className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
                  Commit E-Mail (optional)
                </label>
                <input
                  type="email"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="max@firma.de"
                  className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
                <KeyRound size={12} className="text-amber-400" />
                Personal Access Token (PAT)
              </label>
              {provider === 'github' && (
                <button
                  type="button"
                  onClick={() => void openUrl(GITHUB_TOKEN_URL)}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <span>Token auf GitHub erstellen (Scope: repo)</span>
                  <ExternalLink size={11} />
                </button>
              )}
            </div>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={provider === 'github' ? 'ghp_... oder github_pat_...' : 'glpat-... / Access Token'}
              className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
            />
            <p className="text-[10.5px] text-neutral-400 mt-1 flex items-center gap-1">
              <ShieldCheck size={12} className="text-emerald-400 shrink-0" />
              Wird lokal verschlüsselt gespeichert und niemals im Klartext in <code className="text-neutral-300">.git/config</code> abgelegt.
            </p>
          </div>

          <button
            type="submit"
            disabled={connecting || !token.trim()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
          >
            {connecting ? <Loader2 size={14} className="animate-spin" /> : <GitBranch size={14} />}
            <span>{connecting ? 'Prüfe Anmeldung…' : 'Dauerhaft mit Git verbinden'}</span>
          </button>
        </form>
      ) : (
        /* Verbundenes Konto + Upload-Steuerung */
        <div className="space-y-4 pt-2 border-t border-[#444444]">
          {/* Konto-Karte */}
          <div className="p-3.5 rounded-lg bg-[#282828] border border-[#3e3e3e] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                {(account.displayName || account.username || 'G').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {account.displayName}{' '}
                  <span className="text-neutral-400 font-normal">(@{account.username})</span>
                </div>
                <div className="text-[11px] text-neutral-400 truncate">
                  {account.email} · {account.provider.toUpperCase()} · Token: <span className="font-mono">{account.tokenPreview}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadRepos()}
                disabled={loadingRepos}
                className="px-2.5 py-1.5 rounded bg-[#343434] hover:bg-[#3f3f3f] text-neutral-200 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={11} className={loadingRepos ? 'animate-spin' : ''} />
                <span>Repos laden</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="px-2.5 py-1.5 rounded bg-red-950/50 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <LogOut size={11} />
                <span>Trennen</span>
              </button>
            </div>
          </div>

          {/* Ziel-Repository wählen oder neu anlegen */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-neutral-300">
                Ziel-Repository
              </label>
              {(account.provider === 'github' || account.provider === 'gitlab') && (
                <button
                  type="button"
                  onClick={() => setShowCreateRepo((v) => !v)}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} />
                  <span>Neues Repository anlegen</span>
                </button>
              )}
            </div>

            {showCreateRepo && (
              <div className="p-3 rounded-lg bg-[#262626] border border-indigo-500/40 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newRepoName}
                    onChange={(e) => setNewRepoName(e.target.value)}
                    placeholder="mein-db-studio-projekt"
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded bg-[#1f1f1f] border border-[#444] text-xs text-white"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRepoPrivate}
                      onChange={(e) => setNewRepoPrivate(e.target.checked)}
                      className="rounded"
                    />
                    Privat
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleCreateRepo()}
                    disabled={creatingRepo || !newRepoName.trim()}
                    className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {creatingRepo ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                    <span>Erstellen</span>
                  </button>
                </div>
              </div>
            )}

            {repos.length > 0 && (
              <select
                value={repos.some((r) => r.cloneUrl === selectedRepoUrl) ? selectedRepoUrl : ''}
                onChange={(e) => {
                  const url = e.target.value;
                  if (url) {
                    setSelectedRepoUrl(url);
                    const found = repos.find((r) => r.cloneUrl === url);
                    if (found?.defaultBranch) setBranch(found.defaultBranch);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="">— Vorhandenes Repository auswählen ({repos.length}) —</option>
                {repos.map((r) => (
                  <option key={r.cloneUrl} value={r.cloneUrl}>
                    {r.fullName} {r.isPrivate ? '(Privat)' : '(Öffentlich)'}
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={selectedRepoUrl}
                  onChange={(e) => setSelectedRepoUrl(e.target.value)}
                  placeholder="https://github.com/benutzer/mein-projekt.git"
                  className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="main"
                  title="Ziel-Branch"
                  className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Was soll hochgeladen werden? */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-neutral-300">
              Was soll ins Git-Repository hochgeladen werden?
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label
                className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                  includeDbsp
                    ? 'bg-indigo-600/15 border-indigo-500/50 text-white'
                    : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={includeDbsp}
                  onChange={(e) => setIncludeDbsp(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Archive size={13} className="text-indigo-400 shrink-0" />
                    <span>Projektdatei (.dbsp Backup)</span>
                  </div>
                  <div className="text-[10.5px] text-neutral-400 mt-0.5">
                    Komplettes Projekt (<code className="text-neutral-300">.dbsp</code>) inkl. Tabellen, Formulare &amp; Berichte – direkt wieder öffenbar
                  </div>
                </div>
              </label>

              <label
                className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                  includeSchema
                    ? 'bg-indigo-600/15 border-indigo-500/50 text-white'
                    : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={includeSchema}
                  onChange={(e) => setIncludeSchema(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Database size={13} className="text-amber-400 shrink-0" />
                    <span>Datenbank-Schema</span>
                  </div>
                  <div className="text-[10.5px] text-neutral-400 mt-0.5">
                    SQL-Skripte &amp; <code className="text-neutral-300">schema/SCHEMA_README.md</code>
                  </div>
                </div>
              </label>

              <label
                className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                  includeFrontend
                    ? 'bg-indigo-600/15 border-indigo-500/50 text-white'
                    : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={includeFrontend}
                  onChange={(e) => setIncludeFrontend(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Layers size={13} className="text-sky-400 shrink-0" />
                    <span>Frontend</span>
                  </div>
                  <div className="text-[10.5px] text-neutral-400 mt-0.5">
                    Generierter Client ({store.backendConfig?.frontendFramework || 'Web/Desktop'})
                  </div>
                </div>
              </label>

              <label
                className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer transition-colors ${
                  includeBackend
                    ? 'bg-indigo-600/15 border-indigo-500/50 text-white'
                    : 'bg-[#282828] border-[#3f3f3f] text-neutral-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={includeBackend}
                  onChange={(e) => setIncludeBackend(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Server size={13} className="text-emerald-400 shrink-0" />
                    <span>Backend</span>
                  </div>
                  <div className="text-[10.5px] text-neutral-400 mt-0.5">
                    Generierte API ({store.backendConfig?.language || 'Backend'})
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Commit-Nachricht & Push-Button */}
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              placeholder="Commit-Nachricht…"
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={publishing || !selectedRepoUrl.trim() || (!includeDbsp && !includeSchema && !includeFrontend && !includeBackend)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors shrink-0"
            >
              {publishing ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
              <span>{publishing ? 'Generiere & pushe…' : 'Auf Git hochladen (Commit & Push)'}</span>
            </button>
          </div>

          {lastPublishInfo && (
            <div
              className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                lastPublishInfo.success
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
              }`}
            >
              <span className="break-words">{lastPublishInfo.message}</span>
              {lastPublishInfo.success && lastPublishInfo.repoWebUrl && (
                <button
                  type="button"
                  onClick={() => void openUrl(lastPublishInfo.repoWebUrl!)}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>Repository öffnen</span>
                  <ExternalLink size={11} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
