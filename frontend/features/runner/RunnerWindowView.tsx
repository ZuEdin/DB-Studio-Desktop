import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import {
  Activity,
  Bug,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Terminal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { killPortProcess, restartLocalRunner, revealInExplorer, stopLocalRunner } from '../../services/localOpsService';
import { updateSharedRuntime } from '../../services/sharedRuntimeService';
import {
  BrowserPreviewLog,
  RUNNER_JS_LOGS_CHANNEL,
  saveStoredBrowserLogs,
} from './RunnerJsConsoleWindow';
import {
  downloadTextFile,
  formatRunnerLogsForExport,
  localizeRunnerMessage,
  localizeRunnerPhase,
  parseCompilerProgress,
  stripAnsi,
} from './runnerLogParser';

interface RunnerProgressPayload {
  projectName: string;
  targetDir: string;
  port: number;
  percent: number;
  phase: string;
  message: string;
  url: string;
  ready: boolean;
  error?: string | null;
}

interface LogLine {
  stream: 'stdout' | 'stderr';
  line: string;
  timestampMs: number;
}

export const RunnerWindowView: React.FC = () => {
  const { t } = useTranslation();
  const params = useMemo(() => {
    const hash = window.location.hash || '';
    const queryIdx = hash.indexOf('?');
    const search = queryIdx >= 0 ? hash.slice(queryIdx) : window.location.search;
    return new URLSearchParams(search);
  }, []);

  const initialName = params.get('name') || 'DB Studio App';
  const initialDir = params.get('dir') || '';
  const initialPort = Number(params.get('port') || '5174');

  const [progress, setProgress] = useState<RunnerProgressPayload>({
    projectName: initialName,
    targetDir: initialDir,
    port: initialPort,
    percent: 10,
    phase: t('small_mod.runner.init_phase'),
    message: t('small_mod.runner.init_message'),
    url: `http://localhost:${initialPort}`,
    ready: false,
    error: null,
  });
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [browserLogs, setBrowserLogs] = useState<BrowserPreviewLog[]>([]);
  const [consoleTab, setConsoleTab] = useState<'server' | 'browser'>('server');
  const [showLogs, setShowLogs] = useState(true);
  const [iframeKey, setIframeKey] = useState(0);
  const [exited, setExited] = useState(false);
  const [exitCode, setExitCode] = useState<number | null | undefined>(undefined);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Bereits vor dem Öffnen des Fensters entstandene Start-Logs nachladen
    void invoke<LogLine[]>('get_recent_runner_logs')
      .then((initialLogs) => {
        if (Array.isArray(initialLogs) && initialLogs.length > 0) {
          setLogs((prev) => (prev.length === 0 ? initialLogs : prev));
        }
      })
      .catch(() => {});

    let unlistenProgress: (() => void) | undefined;
    let unlistenLog: (() => void) | undefined;
    let unlistenExited: (() => void) | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    void listen<RunnerProgressPayload>('runner-progress', (ev) => {
      if (!ev.payload) return;
      setExited(false);
      setExitCode(undefined);
      setProgress(ev.payload);
      if (ev.payload.ready) {
        setIframeKey((k) => k + 1);
        if (!ev.payload.error) {
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(() => setShowLogs(false), 1500);
        }
      }
    }).then((fn) => {
      unlistenProgress = fn;
    });

    void listen<{ stream: 'stdout' | 'stderr'; line: string; timestampMs: number }>('runner-log', (ev) => {
      if (!ev.payload) return;
      setLogs((prev) => [...prev.slice(-300), ev.payload]);
    }).then((fn) => {
      unlistenLog = fn;
    });

    void listen<{ runnerId: string; service: string; port: number; exitCode?: number | null }>('runner-exited', (ev) => {
      if (!ev.payload) return;
      if (ev.payload.port === initialPort || ev.payload.runnerId === `runner_${initialPort}`) {
        setExited(true);
        setExitCode(ev.payload.exitCode);
        setProgress((prev) => ({
          ...prev,
          ready: false,
          percent: 100,
          phase: t('dialogText.runnerJsConsole.exitedPhase'),
          message: t('dialogText.runnerJsConsole.exitedMessage'),
        }));
      }
    }).then((fn) => {
      unlistenExited = fn;
    });

    const onPreviewMessage = (ev: MessageEvent) => {
      const origin = String(ev.origin || '');
      if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return;
      }
      const data = ev.data;
      if (!data || data.type !== 'DBSTUDIO_PREVIEW_LOG') return;
      const entry: BrowserPreviewLog = {
        level: data.level === 'warn' || data.level === 'network' ? data.level : 'error',
        message: String(data.message || ''),
        source: data.source ? String(data.source) : undefined,
        stack: data.stack ? String(data.stack) : undefined,
        timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : Date.now(),
      };
      setBrowserLogs((prev) => {
        const next = [...prev.slice(-199), entry];
        saveStoredBrowserLogs(next);
        return next;
      });
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(RUNNER_JS_LOGS_CHANNEL);
        ch.postMessage({ type: 'APPEND_LOG', entry });
        ch.close();
      }
      if (entry.level === 'error' || entry.level === 'network') {
        setShowLogs(true);
        setConsoleTab('browser');
      }
    };
    window.addEventListener('message', onPreviewMessage);

    let jsChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      jsChannel = new BroadcastChannel(RUNNER_JS_LOGS_CHANNEL);
      jsChannel.onmessage = (ev) => {
        if (ev.data?.type === 'CLEAR_LOGS') setBrowserLogs([]);
      };
    }

    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      window.removeEventListener('message', onPreviewMessage);
      jsChannel?.close();
      if (unlistenProgress) unlistenProgress();
      if (unlistenLog) unlistenLog();
      if (unlistenExited) unlistenExited();
    };
  }, [initialPort]);

  const isNativeDesktopApp = useMemo(
    () => /MAUI/i.test(`${progress.phase || ''} ${progress.message || ''}`),
    [progress.phase, progress.message]
  );

  const portConflictDetected = useMemo(() => {
    const joined = `${progress.error || ''}\n${logs.slice(-25).map((l) => l.line).join('\n')}`;
    return /EADDRINUSE|address already in use/i.test(joined);
  }, [logs, progress.error]);
  const moduleMissingDetected = useMemo(() => {
    const joined = `${progress.error || ''}\n${logs.slice(-25).map((l) => l.line).join('\n')}`;
    return /ERR_MODULE_NOT_FOUND|Failed to resolve import|Cannot find module/i.test(joined);
  }, [logs, progress.error]);
  const detectedCacheStack = useMemo(() => {
    const joined = logs.slice(-40).map((l) => l.line).join('\n');
    if (/angular|@angular/i.test(joined)) return 'angular-app';
    if (/vue-vite|@vitejs\/plugin-vue/i.test(joined)) return 'vue-vite';
    if (/tauri-desktop|@tauri-apps/i.test(joined)) return 'tauri-desktop';
    if (/node-express|express/i.test(joined)) return 'node-express';
    return 'react-vite';
  }, [logs]);

  const [repairingCache, setRepairingCache] = useState(false);
  const autoRepairTriggeredRef = useRef(false);

  const friendlyHint = useMemo(() => {
    if (repairingCache) {
      return t('dialogText.runnerJsConsole.cacheRepairNotice', { stack: detectedCacheStack });
    }
    const joined = `${progress.error || ''}\n${logs.slice(-25).map((l) => l.line).join('\n')}`;
    if (/EADDRINUSE|address already in use/i.test(joined)) {
      return t('small_mod.runner.hint_port_in_use', { port: progress.port });
    }
    if (moduleMissingDetected) {
      return t('small_mod.runner.hint_module_missing');
    }
    if (/(?:spawn\s+(?:npm|node|dotnet|php|python|cargo|vite|ng)\b.*ENOENT|'(?:npm|node|dotnet|php|python|cargo|vite|ng)'\s+is not recognized|Der Befehl\s+"(?:npm|node|dotnet|php|python|cargo|vite|ng)"|not recognized as an internal or external command|konnte nicht gefunden werden|ist entweder falsch geschrieben)/i.test(joined)) {
      return t('small_mod.runner.hint_runtime_missing');
    }
    return null;
  }, [logs, progress.error, progress.port, moduleMissingDetected, repairingCache, detectedCacheStack, t]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const [restarting, setRestarting] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);

  const compilerProgress = useMemo(() => parseCompilerProgress(logs), [logs]);
  const effectivePercent = useMemo(() => {
    if (progress.ready) return 100;
    if (compilerProgress.isAuthoritativePercent && compilerProgress.percent !== null) {
      return compilerProgress.percent;
    }
    if (compilerProgress.percent !== null) {
      return Math.max(progress.percent, compilerProgress.percent);
    }
    return progress.percent;
  }, [progress.ready, progress.percent, compilerProgress]);

  const effectivePhase = !progress.ready && !exited && compilerProgress.phase
    ? compilerProgress.phase
    : localizeRunnerPhase(progress.phase);

  const effectiveMessage = !progress.ready && !exited && compilerProgress.activity
    ? compilerProgress.activity
    : localizeRunnerMessage(progress.message, progress.port);

  const buildExportContent = () =>
    formatRunnerLogsForExport({
      projectName: progress.projectName,
      targetDir: progress.targetDir,
      url: progress.url,
      port: progress.port,
      phase: effectivePhase,
      message: effectiveMessage,
      error: progress.error,
      serverLogs: logs,
      browserLogs,
    });

  const handleExportLogs = () => {
    const safeProject = (progress.projectName || 'db-studio-app').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadTextFile(`${safeProject}-runner-logs-${stamp}.log`, buildExportContent());
  };

  const handleCopyLogs = () => {
    void navigator.clipboard.writeText(buildExportContent());
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const handleStop = async () => {
    await stopLocalRunner(`runner_${progress.port}`);
    setProgress((prev) => ({
      ...prev,
      ready: false,
      percent: 0,
      phase: t('small_mod.runner.stopped_phase'),
      message: t('small_mod.runner.stopped_message'),
    }));
  };

  const handleRestart = async () => {
    if (!progress.targetDir || restarting) return;
    setRestarting(true);
    setShowLogs(true);
    setLogs((prev) => [
      ...prev.slice(-200),
      { stream: 'stdout', line: t('small_mod.runner.restart_log'), timestampMs: Date.now() },
    ]);
    setProgress((prev) => ({
      ...prev,
      ready: false,
      percent: 15,
      phase: t('small_mod.runner.restart_phase'),
      message: t('small_mod.runner.restart_message'),
      error: null,
    }));
    try {
      await restartLocalRunner(progress.targetDir, progress.projectName, progress.port);
    } catch (err: any) {
      setProgress((prev) => ({
        ...prev,
        ready: false,
        phase: t('small_mod.runner.error_phase'),
        error: err?.message || String(err),
        message: t('small_mod.runner.restart_failed'),
      }));
    } finally {
      setRestarting(false);
    }
  };

  const handleRepairCacheAndRestart = async () => {
    if (repairingCache || !progress.targetDir) return;
    setRepairingCache(true);
    setShowLogs(true);
    const stack = detectedCacheStack;
    setLogs((prev) => [
      ...prev.slice(-250),
      {
        stream: 'stdout',
        line: t('dialogText.runnerJsConsole.cacheRepairLogStart', { stack }),
        timestampMs: Date.now(),
      },
    ]);
    setProgress((prev) => ({
      ...prev,
      ready: false,
      percent: 35,
      phase: 'Shared_Runtimes',
      message: t('dialogText.runnerJsConsole.cacheRepairNotice', { stack }),
      error: null,
    }));
    try {
      const res = await updateSharedRuntime(stack);
      if (!res.success) {
        throw new Error(res.message || res.output || 'Cache update failed');
      }
      setLogs((prev) => [
        ...prev.slice(-250),
        {
          stream: 'stdout',
          line: t('dialogText.runnerJsConsole.cacheRepairLogDone', { stack }),
          timestampMs: Date.now(),
        },
      ]);
      await handleRestart();
    } catch (err: any) {
      const msg = err?.message || String(err);
      setLogs((prev) => [
        ...prev.slice(-250),
        {
          stream: 'stderr',
          line: t('dialogText.runnerJsConsole.cacheRepairLogFail', { error: msg }),
          timestampMs: Date.now(),
        },
      ]);
    } finally {
      setRepairingCache(false);
    }
  };

  useEffect(() => {
    if (
      moduleMissingDetected &&
      !progress.ready &&
      !repairingCache &&
      !restarting &&
      progress.targetDir &&
      !autoRepairTriggeredRef.current
    ) {
      autoRepairTriggeredRef.current = true;
      void handleRepairCacheAndRestart();
    }
  }, [moduleMissingDetected, progress.ready, repairingCache, restarting, progress.targetDir]);

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 select-none overflow-hidden font-sans">
      {/* Top Usability Toolbar */}
      <header className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            {progress.ready ? (
              <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            ) : exited ? (
              <Square size={14} className="text-slate-400 shrink-0" />
            ) : progress.error ? (
              <AlertTriangle size={16} className="text-amber-400 shrink-0" />
            ) : (
              <Loader2 size={16} className="text-indigo-400 animate-spin shrink-0" />
            )}
            <span className="font-bold text-sm truncate">{progress.projectName}</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-300 shrink-0">
            {effectivePhase} · {t('small_mod.runner.port_label')} {progress.port}
          </span>
          <span className="text-xs text-slate-400 truncate hidden md:inline">{progress.url}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIframeKey((k) => k + 1)}
            disabled={!progress.ready}
            title={t('small_mod.runner.reload_title')}
            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span className="hidden sm:inline">{t('small_mod.runner.reload_btn')}</span>
          </button>

          <button
            type="button"
            onClick={() => void openUrl(progress.url)}
            disabled={!progress.ready}
            title={t('small_mod.runner.browser_title')}
            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink size={13} />
            <span className="hidden sm:inline">{t('small_mod.runner.browser_btn')}</span>
          </button>

          {progress.targetDir && (
            <button
              type="button"
              onClick={() => void revealInExplorer(progress.targetDir)}
              title={t('small_mod.runner.folder_title')}
              className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen size={13} />
              <span className="hidden sm:inline">{t('small_mod.runner.folder_btn')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void invoke('toggle_current_window_devtools').catch(() => {})}
            title={t('dialogText.runnerJsConsole.devtoolsTitle')}
            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 size={13} className="text-sky-400" />
            <span className="hidden lg:inline">{t('dialogText.runnerJsConsole.devtoolsBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              saveStoredBrowserLogs(browserLogs);
              const route = `#/runner-console?name=${encodeURIComponent(progress.projectName)}`;
              void invoke('open_js_console_window', {
                title: `${t('dialogText.runnerJsConsole.windowTitle')} – ${progress.projectName}`,
                hashRoute: route,
              }).catch(() => {});
            }}
            title={t('dialogText.runnerJsConsole.popoutTitle')}
            className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 cursor-pointer border ${
              browserLogs.length > 0
                ? 'bg-rose-950/60 border-rose-500/60 text-rose-200 hover:bg-rose-900/60'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Bug size={13} className={browserLogs.length > 0 ? 'text-rose-400' : 'text-slate-400'} />
            <span className="hidden md:inline">{t('dialogText.runnerJsConsole.popoutBtn')}</span>
            {browserLogs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                {browserLogs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowLogs((s) => !s)}
            className={`px-2.5 py-1.5 rounded text-xs flex items-center gap-1.5 cursor-pointer border ${
              showLogs
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Terminal size={13} />
            <span>{t('small_mod.runner.console_btn', { count: logs.length })}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRestart()}
            disabled={!progress.targetDir || restarting}
            title={exited ? t('sharedBtns.restartApplication') : t('small_mod.runner.restart_title')}
            className={`px-2.5 py-1.5 rounded text-white text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
              exited ? 'bg-emerald-600 hover:bg-emerald-500 font-semibold' : 'bg-indigo-600/90 hover:bg-indigo-500'
            }`}
          >
            {exited ? (
              <Play size={12} />
            ) : (
              <RotateCcw size={12} className={restarting ? 'animate-spin' : ''} />
            )}
            <span>{exited ? t('sharedBtns.restart') : t('small_mod.runner.restart_btn')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleStop()}
            disabled={exited}
            title={t('small_mod.runner.stop_title')}
            className="px-2.5 py-1.5 rounded bg-red-700/80 hover:bg-red-600 disabled:opacity-40 text-white text-xs flex items-center gap-1 cursor-pointer"
          >
            <Square size={12} />
            <span>{t('small_mod.runner.stop_btn')}</span>
          </button>
        </div>
      </header>

      {/* Progressbar während Build / Start */}
      {!progress.ready && (
        <div className="px-4 py-2 bg-slate-900/80 border-b border-slate-800 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-300 truncate">{effectiveMessage}</span>
            <span className="font-mono font-bold text-indigo-400 shrink-0">{effectivePercent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                progress.error ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${Math.max(4, effectivePercent)}%` }}
            />
          </div>
        </div>
      )}

      {/* Klartext-Fehlerbanner */}
      {friendlyHint && (
        <div className="px-4 py-2 bg-amber-950/70 border-b border-amber-700/60 text-xs text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={14} className="text-amber-400 shrink-0" />
            <span>{friendlyHint}</span>
          </div>
          {portConflictDetected && progress.targetDir && (
            <button
              type="button"
              onClick={() => {
                void killPortProcess(progress.port).then(() => handleRestart());
              }}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              {t('small_mod.runner.free_port_btn', { port: progress.port })}
            </button>
          )}
          {moduleMissingDetected && progress.targetDir && !repairingCache && (
            <button
              type="button"
              onClick={() => void handleRepairCacheAndRestart()}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              {t('dialogText.runnerJsConsole.cacheRepairBtn')}
            </button>
          )}
        </div>
      )}

      {/* Hauptbereich: Live-App im Iframe ODER Native-Desktop-Status / Build-Status-Karte */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {progress.ready && isNativeDesktopApp ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full p-6 rounded-2xl bg-slate-900 border border-emerald-500/30 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center">
                  <CheckCircle2 size={22} className="text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    {t('dialogText.runnerJsConsole.mauiStartedTitle', { name: progress.projectName })}
                  </h2>
                  <p className="text-xs text-slate-400 font-mono truncate">{progress.targetDir}</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-200 space-y-1.5 leading-relaxed">
                <p>{t('dialogText.runnerJsConsole.mauiStartedDesc')}</p>
                <p className="text-slate-400">
                  {progress.message}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {progress.port > 0 && (
                  <button
                    type="button"
                    onClick={() => void openUrl(`http://localhost:${progress.port}/swagger`)}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ExternalLink size={13} />
                    <span>{t('sharedBtns.openSwaggerApiPort')} {progress.port})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLogs((v) => !v)}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Terminal size={13} />
                  <span>{showLogs ? t('sharedBtns.hideLiveLogs') : t('sharedBtns.showLiveLogs')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : progress.ready ? (
          <iframe
            key={iframeKey}
            src={progress.url}
            title={progress.projectName}
            className="flex-1 w-full h-full border-0 bg-white"
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
                  <Activity size={20} className="text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    {exited
                      ? t('dialogText.runnerJsConsole.exitedTitle', { name: progress.projectName })
                      : t('small_mod.runner.preparing_title', { name: progress.projectName })}
                  </h2>
                  <p className="text-xs text-slate-400 font-mono truncate">{progress.targetDir}</p>
                </div>
              </div>

              {exited ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-slate-800/80 border border-slate-700 text-xs text-slate-300 flex items-center justify-between gap-2">
                    <span>
                      {t('dialogText.runnerJsConsole.exitedDesc')}{exitCode !== undefined && exitCode !== null ? ` (Exit-Code: ${exitCode})` : ''}.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRestart()}
                    disabled={!progress.targetDir || restarting}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play size={15} />
                    <span>{restarting ? t('sharedBtns.starting') : t('sharedBtns.restart')}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="space-y-2">
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="truncate">{effectiveMessage}</span>
                      <span className="font-mono font-semibold text-indigo-300 shrink-0">{effectivePercent}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          progress.error ? 'bg-amber-500' : 'bg-gradient-to-r from-indigo-500 to-emerald-500'
                        }`}
                        style={{ width: `${Math.max(5, effectivePercent)}%` }}
                      />
                    </div>
                  </div>

                  {compilerProgress.recentLines.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          {t('dialogText.runnerJsConsole.liveActivityLabel')}
                        </span>
                        <span className="font-mono text-indigo-300 normal-case">{effectivePhase}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-300 space-y-0.5 overflow-hidden">
                        {compilerProgress.recentLines.map((line, i) => (
                          <div
                            key={i}
                            className={`truncate ${
                              i === compilerProgress.recentLines.length - 1 ? 'text-slate-100' : 'text-slate-500'
                            }`}
                            title={line}
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {progress.error && (
                <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-700/50 text-xs text-amber-200 flex items-center justify-between gap-2">
                  <span>{t('small_mod.runner.error_console_hint', { error: progress.error })}</span>
                  <button
                    type="button"
                    onClick={handleExportLogs}
                    className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Download size={11} />
                    <span>{t('dialogText.runnerJsConsole.exportLogs')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Andockbare Live-Konsole (Server-Logs + Browser JS-Fehler) */}
        {showLogs && (
          <div className="h-56 border-t border-slate-800 bg-[#0d1117] flex flex-col shrink-0">
            <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConsoleTab('server')}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                    consoleTab === 'server'
                      ? 'bg-indigo-600/30 text-white border border-indigo-500/50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('dialogText.runnerJsConsole.tabServer', { count: logs.length })}
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab('browser')}
                  className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors flex items-center gap-1.5 ${
                    consoleTab === 'browser'
                      ? 'bg-rose-600/30 text-white border border-rose-500/50'
                      : browserLogs.length > 0
                        ? 'text-rose-300 hover:text-rose-200'
                        : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Bug size={11} />
                  <span>{t('dialogText.runnerJsConsole.tabBrowser', { count: browserLogs.length })}</span>
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyLogs}
                  disabled={logs.length === 0 && browserLogs.length === 0}
                  className="flex items-center gap-1 hover:text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  {copiedLogs ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                  <span>{copiedLogs ? t('dialogText.runnerJsConsole.copied') : t('dialogText.runnerJsConsole.copyAll')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportLogs}
                  disabled={logs.length === 0 && browserLogs.length === 0}
                  title={t('dialogText.runnerJsConsole.exportLogsTitle')}
                  className="flex items-center gap-1 hover:text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <Download size={11} />
                  <span>{t('dialogText.runnerJsConsole.exportLogs')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (consoleTab === 'server') {
                      setLogs([]);
                    } else {
                      setBrowserLogs([]);
                      saveStoredBrowserLogs([]);
                      if (typeof BroadcastChannel !== 'undefined') {
                        const ch = new BroadcastChannel(RUNNER_JS_LOGS_CHANNEL);
                        ch.postMessage({ type: 'CLEAR_LOGS' });
                        ch.close();
                      }
                    }
                  }}
                  className="flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                >
                  <Trash2 size={11} /> {t('small_mod.runner.clear_btn')}
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px] space-y-1 select-text">
              {consoleTab === 'server' ? (
                logs.length === 0 ? (
                  <div className="text-slate-500">{t('small_mod.runner.waiting_logs')}</div>
                ) : (
                  logs.map((entry, idx) => (
                    <div
                      key={idx}
                      className={entry.stream === 'stderr' ? 'text-amber-300' : 'text-slate-300'}
                    >
                      {stripAnsi(entry.line)}
                    </div>
                  ))
                )
              ) : browserLogs.length === 0 ? (
                <div className="text-slate-500">{t('dialogText.runnerJsConsole.emptyBrowser')}</div>
              ) : (
                browserLogs.map((entry, idx) => (
                  <div
                    key={`${entry.timestampMs}-${idx}`}
                    className={`p-1.5 rounded border ${
                      entry.level === 'error'
                        ? 'bg-rose-950/40 border-rose-800/50 text-rose-200'
                        : entry.level === 'network'
                          ? 'bg-orange-950/40 border-orange-800/50 text-orange-200'
                          : 'bg-amber-950/30 border-amber-800/50 text-amber-200'
                    }`}
                  >
                    <span className="font-bold uppercase mr-1.5">[{entry.level}]</span>
                    {entry.source && <span className="opacity-75 mr-1.5">({entry.source})</span>}
                    <span className="whitespace-pre-wrap break-words">{entry.message}</span>
                    {entry.stack && (
                      <pre className="mt-1 text-[10px] opacity-75 whitespace-pre-wrap">{entry.stack}</pre>
                    )}
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
