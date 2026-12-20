import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Boxes, CheckCircle2, Download, FolderOpen, RefreshCw, Trash2, Link2 } from 'lucide-react';
import {
  cleanSharedRuntime,
  getSharedRuntimesStatus,
  prepareSharedRuntime,
  setSharedRuntimesDir,
  SharedRuntimesOverview,
  updateSharedRuntime,
} from '../../../services/sharedRuntimeService';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { useUIStore } from '../../../stores/useUIStore';

export const SharedRuntimesPanel: React.FC = () => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const [overview, setOverview] = useState<SharedRuntimesOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyStack, setBusyStack] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!isTauriRuntime()) return;
    setLoading(true);
    try {
      const data = await getSharedRuntimesStatus();
      setOverview(data);
    } catch (e: any) {
      ui.addToast(t('shared_runtimes.load_error', { msg: e?.message || e }), 'error');
    } finally {
      setLoading(false);
    }
  }, [ui]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  if (!isTauriRuntime()) {
    return (
      <div className="p-5 rounded-xl bg-[#333333] border border-[#444444]">
        <div className="flex items-center gap-2 mb-2">
          <Boxes size={16} className="text-emerald-400" />
          <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
            {t('shared_runtimes.desktop_title')}
          </h2>
        </div>
        <p className="text-xs text-neutral-400">
          {t('shared_runtimes.desktop_desc')}
        </p>
      </div>
    );
  }

  const handlePrepare = async (stackId: string) => {
    setBusyStack(stackId);
    try {
      const res = await prepareSharedRuntime(stackId);
      ui.addToast(res.message, res.success ? 'success' : 'error');
      await loadStatus();
    } catch (e: any) {
      ui.addToast(t('shared_runtimes.generic_error', { msg: e?.message || e }), 'error');
    } finally {
      setBusyStack(null);
    }
  };

  const handleUpdate = async (stackId: string) => {
    setBusyStack(stackId);
    try {
      const res = await updateSharedRuntime(stackId);
      ui.addToast(res.message, res.success ? 'success' : 'error');
      await loadStatus();
    } catch (e: any) {
      ui.addToast(t('shared_runtimes.update_error', { msg: e?.message || e }), 'error');
    } finally {
      setBusyStack(null);
    }
  };

  const handleClean = async (stackId: string) => {
    setBusyStack(stackId);
    try {
      const res = await cleanSharedRuntime(stackId);
      ui.addToast(res.message, res.success ? 'info' : 'error');
      await loadStatus();
    } catch (e: any) {
      ui.addToast(t('shared_runtimes.clean_error', { msg: e?.message || e }), 'error');
    } finally {
      setBusyStack(null);
    }
  };

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Boxes size={16} className="text-emerald-400" />
            <h2 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              {t('shared_runtimes.title')}
            </h2>
          </div>
          <p className="text-[11px] text-neutral-400 mt-1">
            {t('shared_runtimes.subtitle')}
          </p>
          {overview?.baseDir && (
            <p className="text-[10px] font-mono text-neutral-400 mt-1">
              Store: {overview.baseDir}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={async () => {
              try {
                const { open } = await import('@tauri-apps/plugin-dialog');
                const selected = await open({
                  directory: true,
                  multiple: false,
                  defaultPath: overview?.baseDir,
                  title: t('shared_runtimes.dialog_title'),
                });
                if (typeof selected === 'string' && selected.trim()) {
                  if (selected.toLowerCase().includes('onedrive')) {
                    ui.addToast(t('shared_runtimes.onedrive_warn'), 'warning');
                  }
                  await setSharedRuntimesDir(selected);
                  ui.addToast(t('shared_runtimes.dir_changed', { path: selected }), 'success');
                  await loadStatus();
                }
              } catch (e: any) {
                ui.addToast(t('shared_runtimes.dir_error', { msg: e?.message || e }), 'error');
              }
            }}
            className="px-2.5 py-1.5 rounded bg-[#2d2d2d] hover:bg-[#3d3d3d] border border-[#4c4c4c] text-xs text-neutral-200 flex items-center gap-1.5"
          >
            <FolderOpen size={12} />
            <span>{t('shared_runtimes.change_dir')}</span>
          </button>
          <button
            onClick={() => void loadStatus()}
            disabled={loading}
            className="px-2.5 py-1.5 rounded bg-[#2d2d2d] hover:bg-[#3d3d3d] border border-[#4c4c4c] text-xs text-neutral-200 flex items-center gap-1.5"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            <span>{t('shared_runtimes.refresh')}</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {overview?.stacks.map((stack) => {
          const isBusy = busyStack === stack.id;
          return (
            <div
              key={stack.id}
              className="p-3 rounded-lg bg-[#2a2a2a] border border-[#3e3e3e] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-white">{stack.label}</span>
                  {stack.installed ? (
                    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-700/50 font-mono">
                      <CheckCircle2 size={10} /> {t('shared_runtimes.ready_mb', { size: stack.sizeMb })}
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#383838] text-neutral-400 font-mono">
                      {t('shared_runtimes.not_loaded')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-400 mt-0.5">{stack.description}</p>
                {stack.envHint && (
                  <p className="text-[10px] font-mono text-indigo-300/90 mt-1 flex items-center gap-1">
                    <Link2 size={10} /> {stack.envHint}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!stack.installed ? (
                  <button
                    onClick={() => void handlePrepare(stack.id)}
                    disabled={isBusy}
                    className="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download size={12} />
                    <span>{isBusy ? t('shared_runtimes.loading') : t('shared_runtimes.setup')}</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => void handleUpdate(stack.id)}
                      disabled={isBusy}
                      className="px-2.5 py-1.5 rounded bg-[#363636] hover:bg-[#444444] disabled:opacity-50 text-neutral-100 text-xs font-medium flex items-center gap-1"
                    >
                      <RefreshCw size={12} className={isBusy ? 'animate-spin' : ''} />
                      <span>{t('shared_runtimes.update')}</span>
                    </button>
                    <button
                      onClick={() => void handleClean(stack.id)}
                      disabled={isBusy}
                      title={t('shared_runtimes.clean_tooltip')}
                      className="p-1.5 rounded bg-[#363636] hover:bg-red-900/60 text-neutral-300 hover:text-red-200 disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
