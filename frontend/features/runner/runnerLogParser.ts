import i18n from 'i18next';
import type { BrowserPreviewLog } from './RunnerJsConsoleWindow';

export interface RunnerLogEntry {
  stream: 'stdout' | 'stderr';
  line: string;
  timestampMs: number;
}

export interface CompilerProgressInfo {
  /** Parsed percentage (0-99) when a known compiler/server stage was matched */
  percent: number | null;
  /** True when the percentage comes directly from an exact counter (e.g., Cargo X/Y or Angular X%) */
  isAuthoritativePercent: boolean;
  /** Short phase badge override (e.g. "Cargo Build", ".NET Build", "Angular Build") */
  phase: string | null;
  /** Human-readable description of what is currently happening */
  activity: string | null;
  /** Last non-empty ANSI-stripped log line */
  latestLine: string | null;
  /** Up to 3 most recent non-empty ANSI-stripped log lines for live modal preview */
  recentLines: string[];
}

// eslint-disable-next-line no-control-regex
const ANSI_REGEX = /\x1b\[[0-9;?]*[ -/]*[@-~]|\r/g;

const tr = (key: string, fallback: string, opts?: Record<string, any>): string => {
  if (!i18n.isInitialized) return fallback;
  const val = i18n.t(key, { ...opts, defaultValue: fallback });
  return typeof val === 'string' && val ? val : fallback;
};

export function stripAnsi(text: string): string {
  return String(text || '').replace(ANSI_REGEX, '').trim();
}

export function parseCompilerProgress(logs: RunnerLogEntry[]): CompilerProgressInfo {
  let percent: number | null = null;
  let isAuthoritativePercent = false;
  let phase: string | null = null;
  let activity: string | null = null;
  const cleanedLines: string[] = [];

  for (const entry of logs) {
    const clean = stripAnsi(entry.line);
    if (!clean) continue;
    cleanedLines.push(clean);

    // 1. Cargo / Tauri exact crate progress: "Building [===> ] 142/353: wry, tauri"
    const cargoRatio = clean.match(/Building\s+\[[^\]]*\]\s*(\d+)\s*\/\s*(\d+)(?::\s*(.+))?/i);
    if (cargoRatio) {
      const done = parseInt(cargoRatio[1], 10);
      const total = Math.max(1, parseInt(cargoRatio[2], 10));
      const crates = (cargoRatio[3] || '').trim();
      const ratioPct = Math.min(96, Math.max(18, Math.round(18 + (done / total) * 78)));
      percent = ratioPct;
      isAuthoritativePercent = true;
      phase = 'Cargo Build';
      activity = crates
        ? tr('dialogText.runnerJsConsole.cargoCrates', `Kompiliere Rust-Crates (${done}/${total}): ${crates}`, { done, total, crates })
        : tr('dialogText.runnerJsConsole.cargoCratesShort', `Kompiliere Rust-Crates (${done}/${total})…`, { done, total });
      continue;
    }

    const cargoCompiling = clean.match(/^\s*Compiling\s+([^\s]+)\s+v([^\s]+)/i);
    if (cargoCompiling) {
      phase = 'Cargo Build';
      activity = tr('dialogText.runnerJsConsole.cargoCrate', `Kompiliere Rust-Crate: ${cargoCompiling[1]} v${cargoCompiling[2]}`, { name: cargoCompiling[1], ver: cargoCompiling[2] });
      if (percent === null) percent = 30;
      continue;
    }

    if (/Blocking waiting for file lock/i.test(clean)) {
      phase = 'Cargo Build';
      activity = tr('dialogText.runnerJsConsole.cargoLock', 'Warte auf Cargo Build-Lock…');
      continue;
    }

    if (/Finished\s+[`']?(?:dev|release)[`']?\s+profile/i.test(clean)) {
      percent = Math.max(percent ?? 0, 96);
      isAuthoritativePercent = true;
      phase = 'Cargo Build';
      activity = tr('dialogText.runnerJsConsole.cargoFinished', 'Rust-Kompilierung abgeschlossen – starte Desktop-App…');
      continue;
    }

    // 2. .NET (dotnet restore / build / run)
    if (/Determining projects to restore|Restoring/i.test(clean)) {
      percent = Math.max(percent ?? 0, 35);
      phase = '.NET Restore';
      activity = tr('dialogText.runnerJsConsole.dotnetRestore', 'Stelle .NET NuGet-Pakete wieder her…');
      continue;
    }
    if (/Restore succeeded|All projects are up-to-date for restore/i.test(clean)) {
      percent = Math.max(percent ?? 0, 55);
      phase = '.NET Build';
      activity = tr('dialogText.runnerJsConsole.dotnetBuild', 'NuGet-Pakete bereit – kompiliere C#-Projekt…');
      continue;
    }
    if (/Build succeeded|->\s+.*\.dll\b/i.test(clean)) {
      percent = Math.max(percent ?? 0, 88);
      phase = '.NET Build';
      activity = tr('dialogText.runnerJsConsole.dotnetDone', 'C#-Kompilierung abgeschlossen – starte Server…');
      continue;
    }
    if (/Now listening on:\s*https?:\/\//i.test(clean)) {
      percent = Math.max(percent ?? 0, 96);
      phase = '.NET Server';
      activity = tr('dialogText.runnerJsConsole.dotnetListening', 'ASP.NET Core Server läuft – verbinde Vorschau…');
      continue;
    }

    // 3. Angular / Webpack percentage progress
    const ngPct = clean.match(/\b(\d{1,3})%\s+(building|sealing|emitting|compiling)/i);
    if (ngPct) {
      const raw = Math.min(100, parseInt(ngPct[1], 10));
      percent = Math.min(94, Math.max(25, Math.round(25 + (raw / 100) * 69)));
      isAuthoritativePercent = true;
      phase = 'Angular Build';
      activity = tr('dialogText.runnerJsConsole.angularBuilding', `Kompiliere Angular-Anwendung (${raw}%)…`, { pct: raw });
      continue;
    }
    if (/Application bundle generation complete|Initial chunk files/i.test(clean)) {
      percent = Math.max(percent ?? 0, 95);
      isAuthoritativePercent = true;
      phase = 'Angular Build';
      activity = tr('dialogText.runnerJsConsole.angularDone', 'Angular-Bundle erstellt – starte Dev-Server…');
      continue;
    }

    // 4. Vite / React / Vue
    if (/optimizing dependencies|Pre-bundling/i.test(clean)) {
      percent = Math.max(percent ?? 0, 72);
      phase = 'Vite Build';
      activity = tr('dialogText.runnerJsConsole.viteOptimize', 'Optimiere Frontend-Abhängigkeiten (Vite)…');
      continue;
    }
    if (/VITE\s+v[\d.]+.*ready in/i.test(clean)) {
      percent = Math.max(percent ?? 0, 96);
      phase = 'Vite Server';
      activity = tr('dialogText.runnerJsConsole.viteReady', 'Vite Dev-Server bereit – lade Vorschau…');
      continue;
    }

    // 5. Laravel / PHP / Python
    if (/composer install|Installing dependencies from lock file|Loading composer repositories/i.test(clean)) {
      percent = Math.max(percent ?? 0, 45);
      phase = 'Composer';
      activity = tr('dialogText.runnerJsConsole.composerInstall', 'Installiere PHP/Laravel-Abhängigkeiten (Composer)…');
      continue;
    }
    if (/Running migrations|Seeding:|INFO\s+Running migrations/i.test(clean)) {
      percent = Math.max(percent ?? 0, 78);
      phase = 'Migration';
      activity = tr('dialogText.runnerJsConsole.laravelMigrate', 'Führe Datenbank-Migrationen & Seeds aus…');
      continue;
    }
    if (/PHP\s+[\d.]+\s+Development Server.*started/i.test(clean)) {
      percent = Math.max(percent ?? 0, 94);
      phase = 'PHP Server';
      activity = tr('dialogText.runnerJsConsole.phpStarted', 'PHP/Laravel-Server gestartet…');
      continue;
    }
    if (/pip install|Collecting\s+\S+/i.test(clean)) {
      percent = Math.max(percent ?? 0, 48);
      phase = 'Python Setup';
      activity = tr('dialogText.runnerJsConsole.pipInstall', 'Installiere Python-Pakete (.venv)…');
      continue;
    }
    if (/Uvicorn running on|Running on https?:\/\//i.test(clean)) {
      percent = Math.max(percent ?? 0, 95);
      phase = 'Python Server';
      activity = tr('dialogText.runnerJsConsole.pythonStarted', 'Python-Server gestartet…');
      continue;
    }

    // 6. Generic Runner status markers emitted by Rust runners
    const runnerTag = clean.match(/^\[Runner\]\s*(.+)$/);
    if (runnerTag) {
      activity = runnerTag[1];
      if (percent === null) percent = 25;
    }
  }

  return {
    percent,
    isAuthoritativePercent,
    phase,
    activity,
    latestLine: cleanedLines.length > 0 ? cleanedLines[cleanedLines.length - 1] : null,
    recentLines: cleanedLines.slice(-3),
  };
}

export function localizeRunnerPhase(phase: string): string {
  switch (phase) {
    case 'Dateien':
      return i18n.t('dialogText.runnerJsConsole.phaseFiles');
    case 'Shared Runtimes':
      return i18n.t('dialogText.runnerJsConsole.phaseSharedRuntimes');
    case 'Server-Start':
      return i18n.t('dialogText.runnerJsConsole.phaseServerStart');
    case 'Kompilierung':
      return i18n.t('dialogText.runnerJsConsole.phaseCompiling');
    case 'Bereit':
      return i18n.t('dialogText.runnerJsConsole.phaseReady');
    case 'Timeout':
      return i18n.t('dialogText.runnerJsConsole.phaseTimeout');
    default:
      return phase;
  }
}

export function localizeRunnerMessage(message: string, port: number): string {
  if (/^Warte auf Dev-Server \(Port \d+\)/i.test(message)) {
    return i18n.t('dialogText.runnerJsConsole.waitingDevServer', { port });
  }
  if (/^Anwendung läuft auf http:\/\/localhost:\d+/i.test(message)) {
    return i18n.t('dialogText.runnerJsConsole.runningAtUrl', { port });
  }
  return message;
}

export function formatRunnerLogsForExport(options: {
  projectName: string;
  targetDir: string;
  url: string;
  port: number;
  phase: string;
  message: string;
  error?: string | null;
  serverLogs: RunnerLogEntry[];
  browserLogs: BrowserPreviewLog[];
}): string {
  const nowIso = new Date().toISOString();
  const lines: string[] = [
    '============================================================',
    'DB Studio Pro – Runner & Console Diagnostic Export',
    '============================================================',
    `Exported At : ${nowIso}`,
    `Project     : ${options.projectName}`,
    `Target Dir  : ${options.targetDir || '(n/a)'}`,
    `Preview URL : ${options.url} (Port ${options.port})`,
    `Status/Phase: ${options.phase} – ${options.message}`,
  ];
  if (options.error) {
    lines.push(`Error       : ${options.error}`);
  }

  lines.push('', `=== SERVER & COMPILER LOGS (${options.serverLogs.length}) ===`);
  if (options.serverLogs.length === 0) {
    lines.push('(keine Server-Logs erfasst)');
  } else {
    for (const entry of options.serverLogs) {
      const ts = new Date(entry.timestampMs).toISOString().slice(11, 23);
      lines.push(`[${ts}] [${entry.stream}] ${stripAnsi(entry.line)}`);
    }
  }

  lines.push('', `=== BROWSER JS & NETWORK LOGS (${options.browserLogs.length}) ===`);
  if (options.browserLogs.length === 0) {
    lines.push('(keine Browser-JS-Fehler erfasst)');
  } else {
    for (const entry of options.browserLogs) {
      const ts = new Date(entry.timestampMs).toISOString().slice(11, 23);
      const src = entry.source ? ` (${entry.source})` : '';
      lines.push(`[${ts}] [${entry.level.toUpperCase()}]${src} ${entry.message}`);
      if (entry.stack) {
        lines.push(entry.stack);
      }
    }
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
