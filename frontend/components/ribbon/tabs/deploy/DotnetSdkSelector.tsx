import { useTranslation } from 'react-i18next';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, Terminal } from 'lucide-react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { getEnvironmentHealth, launchToolUpdate } from '../../../../services/localOpsService';
import { isTauriRuntime } from '../../../../services/tauriIpc';

interface DotnetSdkSelectorProps {
  value?: string;
  onChange: (version: string) => void;
  contextLabel?: string;
}

interface KnownDotnetVersion {
  majorMinor: string;
  label: string;
}

const KNOWN_VERSIONS: KnownDotnetVersion[] = [
  { majorMinor: '11.0', label: '11.0 (Aktuell)' },
  { majorMinor: '10.0', label: '10.0 (LTS - Empfohlen)' },
  { majorMinor: '9.0', label: '9.0 (STS)' },
  { majorMinor: '8.0', label: '8.0 (LTS)' },
  { majorMinor: '7.0', label: '7.0' },
  { majorMinor: '6.0', label: '6.0 (LTS)' },
];

const PREFERRED_FALLBACK_ORDER = ['10.0', '8.0', '11.0', '9.0', '7.0', '6.0'];

function extractMajorMinor(rawSdkLine: string): string | null {
  const m = rawSdkLine.trim().match(/^(\d+)\.(\d+)\./);
  if (!m) return null;
  return `${m[1]}.${m[2]}`;
}

export const DotnetSdkSelector: React.FC<DotnetSdkSelectorProps> = ({
  value,
  onChange,
  contextLabel = '.NET SDK Version',
}) => {
  const { t } = useTranslation();
  const inTauri = isTauriRuntime();
  const [loading, setLoading] = useState(inTauri);
  const [installedSdks, setInstalledSdks] = useState<string[]>([]);
  const [checked, setChecked] = useState(!inTauri);

  const loadSdks = async () => {
    if (!inTauri) return;
    setLoading(true);
    try {
      const health = await getEnvironmentHealth();
      setInstalledSdks(health.dotnetSdk?.sdks || []);
    } catch {
      setInstalledSdks([]);
    } finally {
      setChecked(true);
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSdks();
  }, [inTauri]);

  const installedByMajorMinor = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const line of installedSdks) {
      const mm = extractMajorMinor(line);
      if (!mm) continue;
      const ver = line.trim().split(/\s+/)[0] || line.trim();
      const arr = map.get(mm) || [];
      arr.push(ver);
      map.set(mm, arr);
    }
    return map;
  }, [installedSdks]);

  const availableMajorMinors = useMemo(
    () => Array.from(installedByMajorMinor.keys()),
    [installedByMajorMinor]
  );

  // Auto-select an actually installed SDK if the currently configured version is not installed
  useEffect(() => {
    if (!inTauri || !checked || availableMajorMinors.length === 0) return;
    const current = value || '10.0';
    if (!installedByMajorMinor.has(current)) {
      const best =
        PREFERRED_FALLBACK_ORDER.find((v) => installedByMajorMinor.has(v)) ||
        availableMajorMinors[availableMajorMinors.length - 1];
      if (best && best !== value) {
        onChange(best);
      }
    }
  }, [inTauri, checked, availableMajorMinors, installedByMajorMinor, value, onChange]);

  const allOptions = useMemo(() => {
    const knownSet = new Set(KNOWN_VERSIONS.map((k) => k.majorMinor));
    const extras: KnownDotnetVersion[] = availableMajorMinors
      .filter((mm) => !knownSet.has(mm))
      .map((mm) => ({ majorMinor: mm, label: `${mm} (Installiert)` }));
    return [...extras, ...KNOWN_VERSIONS];
  }, [availableMajorMinors]);

  const noneInstalled = inTauri && checked && !loading && availableMajorMinors.length === 0;
  const currentValue = value || (availableMajorMinors[0] ?? '10.0');

  return (
    <div className="p-3 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-lg space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block font-bold text-slate-700 dark:text-slate-300">{contextLabel}</label>
        {inTauri && (
          <button
            type="button"
            onClick={() => void loadSdks()}
            disabled={loading}
            className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            title={t('ribbonButtons.recheckInstalledNetSdks')}
          >
            <RefreshCw size={10} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? t('ribbonButtons.checkingPc') : t('ribbonButtons.checkSdks')}</span>
          </button>
        )}
      </div>

      {noneInstalled ? (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-snug">
              <strong>Kein .NET SDK auf diesem PC gefunden.</strong>
              <p className="mt-0.5">
                Installiere bitte <strong>.NET SDK 10.0 (LTS)</strong> (oder 8.0 LTS), damit .NET-Projekte gebaut
                und gestartet werden können.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void launchToolUpdate('dotnetSdk')}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Terminal size={11} />
              <span>{t('ribbonButtons.installNet100ViaTerminal')}</span>
            </button>
            <button
              type="button"
              onClick={() => void openUrl('https://dotnet.microsoft.com/download/dotnet/10.0')}
              className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <ExternalLink size={11} />
              <span>{t('ribbonButtons.openDownloadPage')}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <select
            className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 font-mono text-blue-700 dark:text-blue-300 focus:outline-none focus:border-blue-500 disabled:opacity-60"
            value={currentValue}
            disabled={loading}
            onChange={(e) => onChange(e.target.value)}
          >
            {allOptions.map((opt) => {
              const versions = installedByMajorMinor.get(opt.majorMinor);
              const isInstalled = !inTauri || !checked || Boolean(versions && versions.length > 0);
              const suffix =
                inTauri && checked
                  ? versions && versions.length > 0
                    ? ` — installiert (${versions[versions.length - 1]})`
                    : ' — nicht auf PC installiert'
                  : '';
              return (
                <option key={opt.majorMinor} value={opt.majorMinor} disabled={!isInstalled}>
                  {opt.label}
                  {suffix}
                </option>
              );
            })}
          </select>

          {inTauri && checked && availableMajorMinors.length > 0 && (
            <p className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 size={11} className="shrink-0" />
              <span>
                Auf diesem PC erkannt: {availableMajorMinors.map((v) => `.NET ${v}`).join(', ')} (nicht installierte
                Versionen sind gesperrt)
              </span>
            </p>
          )}
        </>
      )}
    </div>
  );
};
