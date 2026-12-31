import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  FolderSearch,
  Sparkles,
  FileDiff,
  ChevronDown,
  ChevronRight,
  Play,
  X,
} from 'lucide-react';
import type { BackendConfig, Query, Relationship, Table, VirtualFile, Project } from '../../../types/index';
import { isTauriRuntime } from '../../../services/tauriIpc';
import {
  evaluateQualityGateJsonNative,
  generateFromJsonNative,
  mapBackendConfigToRustStack,
  previewIncrementalDiffJsonNative,
  type GeneratedQualityReport,
  type IncrementalDiffPreview,
  type RustCodegenStack,
} from '../../../services/nativeCodegenService';

interface CodegenQualityPanelProps {
  projectId: string | null;
  projectName: string;
  forms: Project['data']['forms'];
  reports: Project['data']['reports'];
  layout: Project['data']['layout'];
  tableGroups: Project['data']['tableGroups'];
  tables: Table[];
  relationships: Relationship[];
  queries: Query[];
  config: BackendConfig;
  generatedFiles: VirtualFile[];
  onClose: () => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

const STACK_OPTIONS: Array<{ value: RustCodegenStack; label: string }> = [
  { value: 'python-react', label: 'Python (FastAPI) + React' },
  { value: 'laravel-react', label: 'PHP (Laravel) + React' },
  { value: 'dotnet-react', label: '.NET 10 + React' },
  { value: 'node-angular', label: 'Node.js + Angular' },
  { value: 'node-vue', label: 'Node.js + Vue' },
];

export const CodegenQualityPanel: React.FC<CodegenQualityPanelProps> = ({
  projectId, projectName, forms, reports, layout, tableGroups,
  tables,
  relationships,
  queries,
  config,
  generatedFiles,
  onClose,
  showMessage,
}) => {
  const { i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');
  const isDesktop = isTauriRuntime();

  const [stack, setStack] = useState<RustCodegenStack>(() =>
    mapBackendConfigToRustStack(config.language, config.frontendFramework)
  );
  const [includeAiContext, setIncludeAiContext] = useState(true);
  const [includeQualityReport, setIncludeQualityReport] = useState(true);
  const [qualityReport, setQualityReport] = useState<GeneratedQualityReport | null>(null);
  const [showCriteria, setShowCriteria] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const [targetDir, setTargetDir] = useState('');
  const [diffPreview, setDiffPreview] = useState<IncrementalDiffPreview | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isWriting, setIsWriting] = useState(false);

  const serializedProjectJson = useMemo(() => {
    const cleanName = projectName || config.projectName || 'DBStudioProject';
    return JSON.stringify({
      formatVersion: '2.0',
      id: projectId || `proj_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: cleanName,
      data: {
        tables,
        relationships,
        queries,
        forms, reports, layout, tableGroups,
        // Only include configuration fields in the Rust DBSP schema.
        backendConfig: {
          projectName: config.projectName, language: config.language, dbType: config.dbType,
          port: config.port, frontendFramework: config.frontendFramework,
        },
      },
    });
  }, [projectId, projectName, config, tables, relationships, queries, forms, reports, layout, tableGroups]);

  useEffect(() => {
    let active = true;
    const runEval = async () => {
      setIsEvaluating(true);
      setQualityReport(null);
      try {
        const report = await evaluateQualityGateJsonNative(
          serializedProjectJson,
          stack,
          generatedFiles.map((f) => ({ path: f.path, content: f.content })),
          projectName || config.projectName || 'Projekt'
        );
        if (active) setQualityReport(report);
      } catch (err: any) {
        if (active) {
          console.error('Quality Gate evaluation failed:', err);
        }
      } finally {
        if (active) setIsEvaluating(false);
      }
    };
    runEval();
    return () => {
      active = false;
    };
  }, [serializedProjectJson, stack, generatedFiles, projectName, config.projectName]);

  const handleSelectFolder = async () => {
    if (!isDesktop) return;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string' && selected.trim()) {
        setTargetDir(selected);
        await runDiffPreview(selected);
      }
    } catch (err: any) {
      showMessage(
        isGerman ? 'Ordnerauswahl fehlgeschlagen' : 'Folder selection failed',
        err?.message || String(err),
        'error'
      );
    }
  };

  const runDiffPreview = async (dirOverride?: string) => {
    const dir = (dirOverride ?? targetDir).trim();
    if (!dir) return;
    setIsPreviewing(true);
    try {
      const preview = await previewIncrementalDiffJsonNative(serializedProjectJson, stack, dir, {
        includeAiContext,
        includeQualityReport,
      });
      setDiffPreview(preview);
    } catch (err: any) {
      showMessage(
        isGerman ? 'Diff-Vorschau fehlgeschlagen' : 'Diff preview failed',
        err?.message || String(err),
        'error'
      );
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleWriteIncremental = async () => {
    const dir = targetDir.trim();
    if (!dir) return;
    setIsWriting(true);
    try {
      const report = await generateFromJsonNative(serializedProjectJson, stack, dir, {
        includeAiContext,
        includeQualityReport,
        incremental: true,
      });
      showMessage(
        isGerman ? 'Inkrementeller Export abgeschlossen' : 'Incremental export completed',
        isGerman
          ? `${report.writtenFiles} geschrieben, ${report.skippedUnchanged} unverändert, ${report.preservedCustomFiles ?? 0} Custom-Dateien geschützt (${report.durationMs} ms).`
          : `${report.writtenFiles} written, ${report.skippedUnchanged} unchanged, ${report.preservedCustomFiles ?? 0} custom files preserved (${report.durationMs} ms).`,
        'success'
      );
      await runDiffPreview(dir);
    } catch (err: any) {
      showMessage(
        isGerman ? 'Export fehlgeschlagen' : 'Export failed',
        err?.message || String(err),
        'error'
      );
    } finally {
      setIsWriting(false);
    }
  };

  const badgeTone =
    qualityReport?.status === 'PASS'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : qualityReport?.status === 'WARN'
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : 'bg-red-100 text-red-800 border-red-200';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={18} className="text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-800">
                {isGerman
                  ? 'Quality-Gate, KI-Kontext & Inkrementelle Diff-Vorschau'
                  : 'Quality Gate, AI Context & Incremental Diff Preview'}
              </h2>
              <p className="text-xs text-slate-500">
                {isGerman
                  ? 'Die Rust-Frontends sind experimentell. Die Strukturprüfung baut und startet keine Frontend-App.'
                  : 'Rust-generated frontends are experimental. The structural check does not build or start the frontend.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            <X size={14} />
            <span>{isGerman ? 'Schließen' : 'Close'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Stack + Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isGerman ? 'Rust-Codegen Ziel-Stack' : 'Rust Codegen Target Stack'}
              </label>
              <select
                value={stack}
                onChange={(e) => setStack(e.target.value as RustCodegenStack)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                {STACK_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAiContext}
                  onChange={(e) => setIncludeAiContext(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <Sparkles size={13} className="text-indigo-600" />
                <span>
                  {isGerman
                    ? 'KI-Kontext mitexportieren (AGENTS.md, openapi.json, .dbstudio/*)'
                    : 'Include AI Context (AGENTS.md, openapi.json, .dbstudio/*)'}
                </span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeQualityReport}
                  onChange={(e) => setIncludeQualityReport(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <ShieldCheck size={13} className="text-emerald-600" />
                <span>
                  {isGerman
                    ? 'Quality-Report erzeugen (QUALITY_REPORT.md)'
                    : 'Generate Quality Report (QUALITY_REPORT.md)'}
                </span>
              </label>
            </div>
          </div>

          {/* Quality Gate Section */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {qualityReport?.gateLevel || 'Level 1 – Structural Quality'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isEvaluating
                    ? isGerman
                      ? 'Prüfe Projektstruktur...'
                      : 'Evaluating project structure...'
                    : qualityReport
                    ? `${isGerman ? 'Erfüllte Kriterien' : 'Criteria met'} · ${qualityReport.passedCount} / ${qualityReport.totalCount} (${qualityReport.scorePercent}%)`
                    : isGerman ? 'Kein Prüfergebnis verfügbar' : 'No result available'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {qualityReport && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${badgeTone}`}>
                    {qualityReport.status}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowCriteria((v) => !v)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {showCriteria ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  <span>{isGerman ? 'Kriterien anzeigen' : 'Show criteria'}</span>
                </button>
              </div>
            </div>

            {qualityReport?.frontend && qualityReport.frontend.issues.length > 0 && (
              <div className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                <strong>{isGerman ? 'CLI-Frontend unvollständig' : 'Incomplete CLI frontend'}</strong>
                <ul className="mt-1 list-disc pl-4">
                  {qualityReport.frontend.issues.map(issue => <li key={issue}>{issue}</li>)}
                </ul>
              </div>
            )}
            {showCriteria && qualityReport && (
              <div className="divide-y divide-slate-100 rounded border border-slate-200 max-h-56 overflow-y-auto">
                {qualityReport.criteria.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 px-3 py-2 text-xs">
                    {c.passed ? (
                      <CheckCircle2 size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle size={14} className="text-amber-600 mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800">{c.title}</div>
                      <div className="text-slate-500">{c.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incremental Diff Preview Section */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileDiff size={16} className="text-blue-600" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {isGerman ? 'Inkrementelle Diff-Vorschau (Desktop)' : 'Incremental Diff Preview (Desktop)'}
                </h3>
              </div>
              {!isDesktop && (
                <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                  {isGerman ? 'Nur im Desktop-Modus aktiv' : 'Desktop mode only'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={targetDir}
                onChange={(e) => setTargetDir(e.target.value)}
                disabled={!isDesktop}
                placeholder={
                  isGerman
                    ? 'Zielordner für inkrementellen Export wählen...'
                    : 'Choose target folder for incremental export...'
                }
                className="flex-1 min-w-[220px] rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-400"
              />
              <button
                type="button"
                disabled={!isDesktop}
                onClick={handleSelectFolder}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
              >
                <FolderSearch size={14} />
                <span>{isGerman ? 'Ordner wählen' : 'Browse'}</span>
              </button>
              <button
                type="button"
                disabled={!isDesktop || !targetDir.trim() || isPreviewing}
                onClick={() => runDiffPreview()}
                className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <FileDiff size={14} />
                <span>{isPreviewing ? '...' : isGerman ? 'Diff prüfen' : 'Preview Diff'}</span>
              </button>
            </div>

            {diffPreview && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                  <div className="rounded border border-emerald-200 bg-emerald-50 p-2">
                    <div className="font-bold text-emerald-700 text-sm">{diffPreview.createCount}</div>
                    <div className="text-emerald-800">{isGerman ? 'Neu' : 'Create'}</div>
                  </div>
                  <div className="rounded border border-blue-200 bg-blue-50 p-2">
                    <div className="font-bold text-blue-700 text-sm">{diffPreview.updateCount}</div>
                    <div className="text-blue-800">{isGerman ? 'Update' : 'Update'}</div>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 p-2">
                    <div className="font-bold text-slate-700 text-sm">{diffPreview.unchangedCount}</div>
                    <div className="text-slate-600">{isGerman ? 'Unverändert' : 'Unchanged'}</div>
                  </div>
                  <div className="rounded border border-indigo-200 bg-indigo-50 p-2">
                    <div className="font-bold text-indigo-700 text-sm">{diffPreview.preservedCustomCount}</div>
                    <div className="text-indigo-800">{isGerman ? 'Custom geschützt' : 'Custom kept'}</div>
                  </div>
                  <div className="rounded border border-amber-200 bg-amber-50 p-2">
                    <div className="font-bold text-amber-700 text-sm">{diffPreview.conflictModifiedCount}</div>
                    <div className="text-amber-800">{isGerman ? 'Konflikte' : 'Conflicts'}</div>
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto rounded border border-slate-200 divide-y divide-slate-100 text-xs font-mono">
                  {diffPreview.items.map((item) => (
                    <div key={item.path} className="flex items-center justify-between gap-2 px-3 py-1.5">
                      <span className="truncate text-slate-700">{item.path}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-sans font-semibold ${
                          item.action === 'create'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.action === 'update'
                            ? 'bg-blue-100 text-blue-800'
                            : item.action === 'preserve_custom_scaffold'
                            ? 'bg-indigo-100 text-indigo-800'
                            : item.action.startsWith('conflict')
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.action}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!isDesktop || isWriting}
                    onClick={handleWriteIncremental}
                    className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Play size={13} />
                    <span>
                      {isWriting
                        ? isGerman
                          ? 'Schreibe Dateien...'
                          : 'Writing files...'
                        : isGerman
                        ? 'Inkrementell in Ordner schreiben'
                        : 'Write Incrementally to Folder'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
