import React from 'react';
import { Loader2, Rocket } from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';

export const LocalLaunchProgressModal: React.FC = () => {
  const localLaunchState = useUIStore((s) => s.localLaunchState);
  if (!localLaunchState?.active) return null;

  return (
    <div
      className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Anwendung wird gestartet"
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 text-slate-100 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <Rocket size={20} className="text-indigo-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              {localLaunchState.projectName || 'DB Studio App'} wird gestartet…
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
              Bitte nicht erneut <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-mono text-[10px]">F5</kbd> drücken – das Vorschau- &amp; Runner-Fenster öffnet sich automatisch.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
