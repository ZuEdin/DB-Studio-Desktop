import React from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Rocket } from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';

export const LocalLaunchProgressModal: React.FC = () => {
  const { t } = useTranslation();
  const localLaunchState = useUIStore((s) => s.localLaunchState);
  if (!localLaunchState?.active) return null;

  return (
    <div
      className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t('dialogText.runnerJsConsole.f5ModalAria')}
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 text-slate-100 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <Rocket size={20} className="text-indigo-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              {t('dialogText.runnerJsConsole.f5ModalTitle', {
                name: localLaunchState.projectName || 'DB Studio App',
              })}
            </h3>
            {localLaunchState.targetDir && (
              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                {localLaunchState.targetDir}
              </p>
            )}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center gap-3">
          <Loader2 size={18} className="text-indigo-400 animate-spin shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100">
              {localLaunchState.step}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {t('dialogText.runnerJsConsole.f5ModalHintPrefix')}{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono text-[10px]">F5</kbd>{' '}
              {t('dialogText.runnerJsConsole.f5ModalHintSuffix')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
