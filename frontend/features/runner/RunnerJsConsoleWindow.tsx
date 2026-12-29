import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bug, Check, Copy, Download, Globe, Trash2 } from 'lucide-react';
import { downloadTextFile } from './runnerLogParser';

export interface BrowserPreviewLog {
  level: 'error' | 'warn' | 'network';
  message: string;
  source?: string;
  stack?: string;
  timestampMs: number;
}

export const RUNNER_JS_LOGS_STORAGE_KEY = 'dbstudio_runner_js_logs';
export const RUNNER_JS_LOGS_CHANNEL = 'dbstudio-runner-js-console';

export function loadStoredBrowserLogs(): BrowserPreviewLog[] {
  try {
    const raw = localStorage.getItem(RUNNER_JS_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredBrowserLogs(logs: BrowserPreviewLog[]): void {
  try {
    localStorage.setItem(RUNNER_JS_LOGS_STORAGE_KEY, JSON.stringify(logs.slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

export const RunnerJsConsoleWindow: React.FC = () => {
  const { t } = useTranslation();
  const params = useMemo(() => {
    const hash = window.location.hash || '';
    const idx = hash.indexOf('?');
    return new URLSearchParams(idx >= 0 ? hash.slice(idx) : window.location.search);
  }, []);
  const projectName = params.get('name') || 'DB Studio App';

  const [logs, setLogs] = useState<BrowserPreviewLog[]>(() => loadStoredBrowserLogs());
  const [filter, setFilter] = useState<'all' | 'error' | 'network' | 'warn'>('all');
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(RUNNER_JS_LOGS_CHANNEL);
      channel.onmessage = (ev) => {
        if (ev.data?.type === 'SYNC_LOGS' && Array.isArray(ev.data.logs)) {
          setLogs(ev.data.logs);
        } else if (ev.data?.type === 'APPEND_LOG' && ev.data.entry) {
          setLogs((prev) => [...prev.slice(-199), ev.data.entry]);
        } else if (ev.data?.type === 'CLEAR_LOGS') {
          setLogs([]);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === RUNNER_JS_LOGS_STORAGE_KEY) {
        setLogs(loadStoredBrowserLogs());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      channel?.close();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  const filtered = useMemo(
    () => (filter === 'all' ? logs : logs.filter((l) => l.level === filter)),
    [logs, filter]
  );

  const handleClear = () => {
    setLogs([]);
    saveStoredBrowserLogs([]);
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(RUNNER_JS_LOGS_CHANNEL);
      ch.postMessage({ type: 'CLEAR_LOGS' });
      ch.close();
    }
  };

  const buildLogText = () =>
    filtered
      .map((l) => {
        const ts = new Date(l.timestampMs).toLocaleTimeString('de-DE');
        const src = l.source ? ` [${l.source}]` : '';
        return `[${ts}] [${l.level.toUpperCase()}]${src} ${l.message}${l.stack ? `\n${l.stack}` : ''}`;
      })
      .join('\n\n');

  const handleCopyAll = () => {
    void navigator.clipboard.writeText(buildLogText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExport = () => {
    const safeProject = (projectName || 'db-studio-app').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadTextFile(`${safeProject}-browser-js-logs-${stamp}.log`, buildLogText());
  };

  const errorCount = logs.filter((l) => l.level === 'error').length;
  const networkCount = logs.filter((l) => l.level === 'network').length;
  const warnCount = logs.filter((l) => l.level === 'warn').length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0d1117] text-slate-100 select-none">
      <header className="h-12 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Bug size={16} className="text-rose-400 shrink-0" />
          <span className="font-bold text-sm truncate">
            {t('dialogText.runnerJsConsole.windowTitle')} — {projectName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {(['all', 'error', 'network', 'warn'] as const).map((key) => {
            const label =
              key === 'all'
                ? `${t('dialogText.runnerJsConsole.filterAll')} (${logs.length})`
                : key === 'error'
                  ? `${t('dialogText.runnerJsConsole.filterErrors')} (${errorCount})`
                  : key === 'network'
                    ? `${t('dialogText.runnerJsConsole.filterNetwork')} (${networkCount})`
                    : `${t('dialogText.runnerJsConsole.filterWarnings')} (${warnCount})`;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                  filter === key
                    ? 'bg-indigo-600/30 border-indigo-500 text-white font-semibold'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleCopyAll}
            disabled={filtered.length === 0}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer ml-2"
          >
            {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            <span>
              {copied
                ? t('dialogText.runnerJsConsole.copied')
                : t('dialogText.runnerJsConsole.copyAll')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            title={t('dialogText.runnerJsConsole.exportLogsTitle')}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Download size={12} />
            <span>{t('dialogText.runnerJsConsole.exportLogs')}</span>
          </button>

          <button
            type="button"
            onClick={handleClear}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 size={12} />
            <span>{t('dialogText.runnerJsConsole.clear')}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-2 select-text">
        {filtered.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-xs">
            {t('dialogText.runnerJsConsole.emptyBrowser')}
          </div>
        ) : (
          filtered.map((entry, idx) => (
            <div
              key={`${entry.timestampMs}-${idx}`}
              className={`p-2.5 rounded-lg border ${
                entry.level === 'error'
                  ? 'bg-rose-950/40 border-rose-800/60 text-rose-200'
                  : entry.level === 'network'
                    ? 'bg-orange-950/40 border-orange-800/60 text-orange-200'
                    : 'bg-amber-950/30 border-amber-800/50 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] opacity-80 mb-1">
                <span className="flex items-center gap-1.5 font-bold uppercase">
                  {entry.level === 'network' ? (
                    <Globe size={11} />
                  ) : (
                    <AlertTriangle size={11} />
                  )}
                  {entry.level}
                  {entry.source ? ` · ${entry.source}` : ''}
                </span>
                <span>{new Date(entry.timestampMs).toLocaleTimeString('de-DE')}</span>
              </div>
              <div className="whitespace-pre-wrap break-words">{entry.message}</div>
              {entry.stack && (
                <pre className="mt-1.5 pt-1.5 border-t border-white/10 text-[10px] opacity-80 whitespace-pre-wrap overflow-x-auto">
                  {entry.stack}
                </pre>
              )}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
