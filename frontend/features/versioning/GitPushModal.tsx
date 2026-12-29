import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, GitBranch, UploadCloud, Lock, CheckCircle2, Archive, Database, Layers, Server } from 'lucide-react';
import {
  buildGitPublishFiles,
  connectGitAccount,
  getGitAccount,
  gitPublishProjectFiles,
  GitAccountPublic,
} from '../../services/gitAccountService';
import { useProjectStore } from '../../stores/useProjectStore';
import { useUIStore } from '../../stores/useUIStore';

interface GitPushModalProps {
  onClose: () => void;
  onSuccess: () => void;
  files: any[];
}

export const GitPushModal: React.FC<GitPushModalProps> = ({ onClose, onSuccess, files }) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();

  const [account, setAccount] = useState<GitAccountPublic | null>(null);
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState(t('small_mod.versioning.default_msg'));
  const [includeDbsp, setIncludeDbsp] = useState(true);
  const [includeSchema, setIncludeSchema] = useState(true);
  const [includeFrontend, setIncludeFrontend] = useState(true);
  const [includeBackend, setIncludeBackend] = useState(true);
  const [isPushing, setIsPushing] = useState(false);

  useEffect(() => {
    void getGitAccount()
      .then((acc) => {
        if (acc) {
          setAccount(acc);
          if (acc.defaultRepoUrl) setRepoUrl(acc.defaultRepoUrl);
          if (acc.defaultBranch) setBranch(acc.defaultBranch);
        }
      })
      .catch(() => {});
  }, []);

  const handlePush = async () => {
    if (!repoUrl.trim()) return;
    if (!includeDbsp && !includeSchema && !includeFrontend && !includeBackend) {
      ui.addToast('Bitte mindestens einen Bereich (.dbsp, Schema, Frontend oder Backend) auswählen.', 'warning');
      return;
    }

    setIsPushing(true);
    try {
      let activeAccount = account;
      if (!activeAccount) {
        if (!token.trim()) {
          ui.addToast('Bitte ein Git-Token eingeben oder unter Datei → Konten → Git dauerhaft anmelden.', 'warning');
          setIsPushing(false);
          return;
        }
        const provider = repoUrl.toLowerCase().includes('gitlab') ? 'gitlab' : 'github';
        activeAccount = await connectGitAccount({ provider, token: token.trim() });
        setAccount(activeAccount);
      }

      const built = await buildGitPublishFiles(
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

      const payloadFiles =
        built.files.length > 0
          ? built.files
          : files.map((f: any) => ({ path: String(f.path || f.name), content: String(f.content || '') }));

      const res = await gitPublishProjectFiles({
        projectName: store.projectName || 'DBStudioProject',
        targetDir: store.backendConfig?.localDeployDir || undefined,
        remoteUrl: repoUrl.trim(),
        branch: branch.trim() || 'main',
        commitMessage: message.trim() || 'DB Studio Pro Sync',
        files: payloadFiles,
      });

      if (res.success) {
        ui.addToast(res.message, 'success');
        onSuccess();
        onClose();
      } else {
        ui.addToast(res.message, 'error');
      }
    } catch (e: any) {
      ui.addToast(String(e?.message || t('small_mod.versioning.push_failed')), 'error');
    } finally {
      setIsPushing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25 backdrop-blur-sm">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-lg border border-slate-300 overflow-hidden">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
          <h3 className="font-bold flex items-center gap-2">
            <GitBranch size={18} className="text-orange-400" /> {t('small_mod.versioning.title')}
          </h3>
          <button type="button" title={t('tables.common.close')} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {account ? (
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded text-xs text-emerald-800 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 size={14} className="text-emerald-600" />
                Dauerhaft verbunden als @{account.username} ({account.provider.toUpperCase()})
              </span>
              <span className="font-mono text-[11px] text-emerald-700">{account.tokenPreview}</span>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 p-3 rounded text-xs text-slate-600">
              {t('small_mod.versioning.info_prefix')} <strong>{t('small_mod.versioning.info_count', { count: files.length })}</strong> {t('small_mod.versioning.info_suffix')}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.repo_url')}</label>
            <input
              type="text"
              className="w-full border border-slate-300 rounded p-2 text-sm font-mono"
              placeholder="https://github.com/user/project.git"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.branch')}</label>
              <input
                type="text"
                className="w-full border border-slate-300 rounded p-2 text-sm font-mono"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
              />
            </div>
            {!account && (
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.auth_token')}</label>
                <div className="relative">
                  <Lock size={14} className="absolute left-2 top-2.5 text-slate-400" />
                  <input
                    type="password"
                    className="w-full border border-slate-300 rounded p-2 pl-8 text-sm font-mono"
                    placeholder="ghp_..."
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="p-2 rounded border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={includeDbsp} onChange={(e) => setIncludeDbsp(e.target.checked)} />
              <Archive size={13} className="text-indigo-600" />
              <span>.dbsp</span>
            </label>
            <label className="p-2 rounded border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={includeSchema} onChange={(e) => setIncludeSchema(e.target.checked)} />
              <Database size={13} className="text-amber-600" />
              <span>Schema</span>
            </label>
            <label className="p-2 rounded border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={includeFrontend} onChange={(e) => setIncludeFrontend(e.target.checked)} />
              <Layers size={13} className="text-sky-600" />
              <span>Frontend</span>
            </label>
            <label className="p-2 rounded border border-slate-200 bg-slate-50 flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={includeBackend} onChange={(e) => setIncludeBackend(e.target.checked)} />
              <Server size={13} className="text-emerald-600" />
              <span>Backend</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{t('small_mod.versioning.commit_msg')}</label>
            <textarea
              className="w-full border border-slate-300 rounded p-2 text-sm h-20"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded">
            {t('small_mod.common.cancel')}
          </button>
          <button
            type="button"
            onClick={() => void handlePush()}
            disabled={isPushing || !repoUrl.trim()}
            className="px-4 py-2 text-sm bg-slate-900 text-white hover:bg-black rounded flex items-center gap-2 disabled:opacity-50"
          >
            {isPushing ? t('small_mod.versioning.pushing') : <><UploadCloud size={16} /> {t('small_mod.versioning.push_commit')}</>}
          </button>
        </div>
      </div>
    </div>
  );
};
