import React, { useMemo } from 'react';
import { FolderOutput, Globe, Layers, Server, CheckCircle2 } from 'lucide-react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import type { HostingMode, ProductionTargetConfig } from '../../../types/index';
import {
  getSuggestedFrontendOutDirs,
  resolveProductionTarget,
} from '../../../utils/generators/productionTarget';

export const ProductionTargetPanel: React.FC = () => {
  const store = useProjectStore();
  const ui = useUIStore();
  const cfg = store.backendConfig;
  const pt: ProductionTargetConfig = cfg?.deploymentConfig?.productionTarget || {
    hostingMode: 'root-domain',
    publicDomain: '',
    subDirectory: '',
    publicApiUrl: '',
    frontendBuildOutDir: 'dist',
    generateHtaccess: true,
  };

  const updateProductionTarget = (patch: Partial<ProductionTargetConfig>) => {
    const nextPt: ProductionTargetConfig = { ...pt, ...patch };
    store.setBackendConfig({
      ...cfg,
      deploymentConfig: {
        ...(cfg?.deploymentConfig || { target: 'ftp' }),
        productionTarget: nextPt,
      },
    });
  };

  const preview = useMemo(() => {
    const virtualConfig = {
      ...cfg,
      deploymentConfig: {
        ...(cfg?.deploymentConfig || { target: 'ftp' as const }),
        productionTarget: pt,
      },
    };
    return resolveProductionTarget(virtualConfig);
  }, [cfg, pt]);

  const outDirPresets = useMemo(() => getSuggestedFrontendOutDirs(cfg), [cfg]);

  return (
    <div className="p-5 rounded-xl bg-[#333333] border border-[#444444] space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-sky-600/20 border border-sky-500/40 flex items-center justify-center shrink-0">
            <Globe size={18} className="text-sky-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Production-Ziel &amp; Frontend-Build-Pfad (Domain / Subdomain / Unterordner)
            </h3>
            <p className="text-xs text-neutral-400">
              Richtet <code className="text-neutral-300">vite.config.ts</code>, <code className="text-neutral-300">&lt;base href&gt;</code>, <code className="text-neutral-300">.env.production</code>, <code className="text-neutral-300">.htaccess</code> und den Build-Zielordner automatisch vor dem Production-Build ein.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-sky-950/60 border border-sky-500/40 text-sky-300 text-[11px] font-semibold flex items-center gap-1 shrink-0">
          <CheckCircle2 size={12} />
          Wird im Projekt gespeichert
        </span>
      </div>

      {/* Hosting-Modus */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {(
          [
            {
              id: 'root-domain',
              label: 'Hauptdomain',
              example: 'https://meinedomain.de/',
            },
            {
              id: 'subdomain',
              label: 'Subdomain',
              example: 'https://app.meinedomain.de/',
            },
            {
              id: 'subdirectory',
              label: 'Unterordner (Subdirectory)',
              example: 'https://meinedomain.de/mein-projekt/',
            },
          ] as { id: HostingMode; label: string; example: string }[]
        ).map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => updateProductionTarget({ hostingMode: mode.id })}
            className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
              pt.hostingMode === mode.id
                ? 'bg-sky-600/20 border-sky-500 text-white'
                : 'bg-[#2a2a2a] border-[#424242] text-neutral-300 hover:bg-[#303030]'
            }`}
          >
            <div className="text-xs font-semibold">{mode.label}</div>
            <div className="text-[10.5px] font-mono text-neutral-400 mt-0.5 truncate">{mode.example}</div>
          </button>
        ))}
      </div>

      {/* Domain / Subdirectory / API-URL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
            {pt.hostingMode === 'subdomain' ? 'Subdomain-URL' : 'Öffentliche Domain'}
          </label>
          <input
            type="text"
            value={pt.publicDomain || ''}
            onChange={(e) => updateProductionTarget({ publicDomain: e.target.value })}
            placeholder={pt.hostingMode === 'subdomain' ? 'https://app.meinedomain.de' : 'https://meinedomain.de'}
            className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-sky-500"
          />
        </div>

        {pt.hostingMode === 'subdirectory' && (
          <div>
            <label className="block text-[11px] font-semibold text-neutral-300 mb-1">
              Unterordner (Subdirectory)
            </label>
            <input
              type="text"
              value={pt.subDirectory || ''}
              onChange={(e) => updateProductionTarget({ subDirectory: e.target.value })}
              placeholder="/verein/"
              className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-sky-500"
            />
          </div>
        )}

        <div className={pt.hostingMode === 'subdirectory' ? '' : 'md:col-span-2'}>
          <label className="block text-[11px] font-semibold text-neutral-300 mb-1 flex items-center gap-1.5">
            <Server size={12} className="text-emerald-400" />
            Production API-URL (optional – sonst automatisch relativ)
          </label>
          <input
            type="text"
            value={pt.publicApiUrl || ''}
            onChange={(e) => updateProductionTarget({ publicApiUrl: e.target.value })}
            placeholder={
              pt.hostingMode === 'subdirectory'
                ? '/verein/api oder https://api.meinedomain.de/api'
                : '/api oder https://api.meinedomain.de/api'
            }
            className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Frontend Build Ausgabeordner */}
      <div className="space-y-2">
        <label className="block text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
          <FolderOutput size={12} className="text-amber-400" />
          Frontend-Build-Ausgabeordner (<code className="text-neutral-200">outDir</code> beim Production-Build)
        </label>
        <div className="flex flex-wrap gap-1.5">
          {outDirPresets.map((preset) => (
            <button
              key={preset.value}
              type="button"
              title={preset.hint}
              onClick={() => {
                updateProductionTarget({ frontendBuildOutDir: preset.value });
                ui.addToast(`Frontend-Build-Pfad gesetzt: ${preset.value}`, 'info');
              }}
              className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer transition-colors ${
                (pt.frontendBuildOutDir || 'dist') === preset.value
                  ? 'bg-amber-600/20 border-amber-500/60 text-amber-200 font-semibold'
                  : 'bg-[#282828] hover:bg-[#3a3a3a] border-[#454545] text-neutral-300'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={pt.frontendBuildOutDir || 'dist'}
          onChange={(e) => updateProductionTarget({ frontendBuildOutDir: e.target.value })}
          placeholder="dist oder ../Backend/Projekt/public oder ../Projekt.Server/wwwroot"
          className="w-full px-3 py-2 rounded-lg bg-[#242424] border border-[#454545] text-xs text-white font-mono focus:outline-none focus:border-sky-500"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
        <input
          type="checkbox"
          checked={pt.generateHtaccess !== false}
          onChange={(e) => updateProductionTarget({ generateHtaccess: e.target.checked })}
          className="rounded"
        />
        <span>
          Apache <code className="text-neutral-200">.htaccess</code> automatisch erzeugen (SPA-Routing, <code className="text-neutral-200">RewriteBase</code> &amp; <code className="text-neutral-200">/api</code>-Weiterleitung)
        </span>
      </label>

      {/* Live-Vorschau der resultierenden Build-Konfiguration */}
      <div className="p-3 rounded-lg bg-[#242424] border border-[#3c3c3c] grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-1.5 text-neutral-300 truncate">
          <Layers size={12} className="text-sky-400 shrink-0" />
          <span className="text-neutral-400">Base-Path:</span>
          <span className="text-white">{preview.basePath}</span>
        </div>
        <div className="flex items-center gap-1.5 text-neutral-300 truncate">
          <FolderOutput size={12} className="text-amber-400 shrink-0" />
          <span className="text-neutral-400">Build-Ziel:</span>
          <span className="text-white">{preview.buildOutDir}</span>
        </div>
        <div className="flex items-center gap-1.5 text-neutral-300 truncate">
          <Globe size={12} className="text-indigo-400 shrink-0" />
          <span className="text-neutral-400">Frontend:</span>
          <span className="text-white">{preview.publicFrontendUrl || preview.basePath}</span>
        </div>
        <div className="flex items-center gap-1.5 text-neutral-300 truncate">
          <Server size={12} className="text-emerald-400 shrink-0" />
          <span className="text-neutral-400">API-URL:</span>
          <span className="text-white">{preview.productionApiUrl}</span>
        </div>
      </div>
    </div>
  );
};
