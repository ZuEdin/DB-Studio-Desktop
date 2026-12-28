import { saveAccessProject } from '../services/accessProject';
import { accessReview, type Verification } from '../services/accessReview';
import { exportAccessToSqliteWasm } from '../services/accessDbspConverter';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CheckCircle2, Code2, Database, Download, ExternalLink, X } from 'lucide-react';
import { openModalInDetachedWindow } from '../../../services/multiWindowSyncService';
import { DbType, Project } from '../../../types';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { AccessMdbParser } from '../services/accessMdbParser';
import {
  AccessCapabilitiesInfo,
  AccessDatabaseMetadata,
  AccessExecutionPath,
  AccessFormImportMode,
  AccessFormMetadata,
} from '../services/accessMetadataTypes';
import { AccessFormImportPanel } from './AccessFormImportPanel';
import {
  AccessStepFourPreview,
  AccessStepOneUpload,
  AccessStepThreeMapping,
  AccessStepTwoCatalog,
} from './AccessMigrationStepViews';
import { VbaConverterModal } from './VbaConverterModal';

interface AccessMdbMigrationModalProps {
  initialFile?: File | null;
  isDetachedWindow?: boolean;
  onClose: () => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const AccessMdbMigrationModal: React.FC<AccessMdbMigrationModalProps> = ({
  initialFile,
  isDetachedWindow = false,
  onClose,
  onShowToast,
}) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [executionPath, setExecutionPath] = useState<AccessExecutionPath>('browser');
  const [formImportMode, setFormImportMode] = useState<AccessFormImportMode>('auto_com');
  const [saveAsTextForms, setSaveAsTextForms] = useState<AccessFormMetadata[]>([]);
  const [capabilities, setCapabilities] = useState<AccessCapabilitiesInfo | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportingSqlite, setExportingSqlite] = useState(false);
  const [saving, setSaving] = useState(false);
  const stage = useRef<'Einlesen' | 'SQLite' | 'Projekt'>('Einlesen');
  const [failure, setFailure] = useState('');
  const [verified, setVerified] = useState<Verification>();
  const operation = useRef<AbortController | null>(null);
  const begin = (target: typeof stage.current = 'Einlesen') => {
    stage.current = target;
    operation.current?.abort();
    operation.current = new AbortController();
    setFailure('');
    setVerified(undefined);
    return operation.current.signal;
  };
  const cancel = () => { operation.current?.abort(); onClose(); };
  useEffect(() => () => operation.current?.abort(), []);
  const [meta, setMeta] = useState<AccessDatabaseMetadata | null>(null);
  const [selectedTableIndex, setSelectedTableIndex] = useState(0);
  const [selectedTableNames, setSelectedTableNames] = useState<string[]>([]);
  const [showSystemTables, setShowSystemTables] = useState(false);
  const [showVbaModal, setShowVbaModal] = useState(false);
  const [lockConflict, setLockConflict] = useState<{ fileName: string; isLockFile: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void AccessMdbParser.fetchCapabilities().then((caps) => {
      setCapabilities(caps);
      if (caps && !caps.windowsOledbSupported) {
        setFormImportMode('save_as_text');
      }
    });
  }, []);

  const mergeFormsWithSaveAsText = (
    baseForms: AccessFormMetadata[],
    extraForms: AccessFormMetadata[]
  ): AccessFormMetadata[] => {
    if (extraForms.length === 0) return baseForms;
    const byName = new Map<string, AccessFormMetadata>();
    for (const f of baseForms) byName.set(f.name.toLowerCase(), f);
    for (const f of extraForms) byName.set(f.name.toLowerCase(), f);
    return Array.from(byName.values());
  };

  const handleSaveAsTextFormsLoaded = (incoming: AccessFormMetadata[]) => {
    setSaveAsTextForms((prev) => mergeFormsWithSaveAsText(prev, incoming));
    setMeta((prev) => {
      if (!prev) return prev;
      const merged = mergeFormsWithSaveAsText(prev.forms || [], incoming);
      return { ...prev, forms: merged, formCount: merged.length };
    });
  };

  const handleFileUpload = async (file: File) => {
    const signal = begin();
    setMeta(null);
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.ldb') || lowerName.endsWith('.laccdb')) {
      setLockConflict({ fileName: file.name, isLockFile: true });
      onShowToast?.(t('small_mod.access_migration.lock_file_toast', { name: file.name }), 'warning');
      return;
    }

    setLoading(true);
    setLockConflict(null);
    try {
      const buffer = await file.arrayBuffer();
      if (signal.aborted) return;
      const result =
        executionPath === 'server'
          ? await AccessMdbParser.inspectViaServer(buffer, file.name, password || undefined, signal)
          : await AccessMdbParser.parseAccessBuffer(buffer, file.name, password || undefined, signal);

      if (signal.aborted) return;
      setPassword('');
      const mergedForms = mergeFormsWithSaveAsText(result.forms || [], saveAsTextForms);
      setMeta({ ...result, forms: mergedForms, formCount: mergedForms.length });
      setSelectedTableNames(result.tables.filter((t) => !t.isSystem).map((t) => t.name));
      setSelectedTableIndex(0);
      setStep(2);
      onShowToast?.(
        t('small_mod.access_migration.loaded_toast', {
          name: file.name,
          engine: result.engineUsed || executionPath,
          count: result.tableCount,
        }),
        'success'
      );
    } catch (err: any) {
      if (signal.aborted) return;
      setFailure(err?.message || String(err));
      const msg = err?.message || String(err);
      if (msg.toLowerCase().includes('lock') || msg.toLowerCase().includes('exclusive')) {
        setLockConflict({ fileName: file.name, isLockFile: false });
      }
      onShowToast?.(t('small_mod.access_migration.read_error_toast', { message: msg }), 'error');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  const handleNativeOledbPick = async () => {
    if (!isTauriRuntime()) return;
    const signal = begin();
    setMeta(null);
    setLoading(true);
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Microsoft Access', extensions: ['accdb', 'mdb'] }],
      });
      if (signal.aborted || !selected || typeof selected !== 'string') return;
      setLockConflict(null);
      const result = await AccessMdbParser.inspectViaNativeOledb(selected, password || undefined, signal);
      if (signal.aborted) return;
      setPassword('');
      const mergedForms = mergeFormsWithSaveAsText(result.forms || [], saveAsTextForms);
      setMeta({ ...result, forms: mergedForms, formCount: mergedForms.length });
      setSelectedTableNames(result.tables.filter((t) => !t.isSystem).map((t) => t.name));
      setSelectedTableIndex(0);
      setStep(2);
      onShowToast?.(
        t('small_mod.access_migration.loaded_toast', {
          name: result.fileName,
          engine: result.engineUsed || 'windows_oledb',
          count: result.tableCount,
        }),
        'success'
      );
    } catch (err: any) {
      if (signal.aborted) return;
      setFailure(err?.message || String(err));
      onShowToast?.(
        t('small_mod.access_migration.read_error_toast', { message: err?.message || String(err) }),
        'error'
      );
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialFile) return;
    // Defer one task so React's development mount probe cannot read a large file twice.
    const timer = setTimeout(() => void handleFileUpload(initialFile), 0);
    return () => clearTimeout(timer);
  }, [initialFile]);

  const handleToggleTable = (name: string) => {
    setVerified(undefined);
    setFailure('');
    setSelectedTableNames((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  const getFilteredMeta = (): AccessDatabaseMetadata | null => {
    if (!meta || !selectedTables.length) return null;
    return { ...meta, tables: selectedTables, tableCount: selectedTables.length };
  };

  const handleExportSqlite = async () => {
    const filtered = getFilteredMeta();
    if (!filtered) return;
    const signal = begin('SQLite');
    setExportingSqlite(true);
    try {
      const sqliteBytes = await exportAccessToSqliteWasm(filtered,
        counts => setVerified({ target: 'SQLite', counts }), signal);
      if (signal.aborted) return;
      const blob = new Blob([sqliteBytes], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(filtered.fileName || 'access_export').replace(/\.[^/.]+$/, '')}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      onShowToast?.(t('small_mod.access_migration.sqlite_success_toast'), 'success');
    } catch (err: any) {
      if (signal.aborted) return;
      setVerified(undefined);
      setFailure(err?.message || String(err));
      onShowToast?.(t('small_mod.access_migration.sqlite_error_toast', { message: err?.message || String(err) }), 'error');
    } finally {
      setExportingSqlite(false);
    }
  };

  const handleExecuteImport = async (mode: 'new_project' | 'import_into_current' = store.projectId ? 'import_into_current' : 'new_project') => {
    const filteredMeta = getFilteredMeta();
    if (!filteredMeta) return;
    if (saving || exportingSqlite) return;
    setSaving(true);
    begin('Projekt');
    try {
      const batch = AccessMdbParser.convertToDBSP(filteredMeta);
      const { tables, relationships, queries, forms, reports } = batch;
      let counts: Verification['counts'];

      if (mode === 'new_project' || !store.projectId) {
        const projName = filteredMeta.fileName ? filteredMeta.fileName.replace(/\.[^/.]+$/, '') : 'Access_Datenbank';
        const newProject: Project = {
          id: crypto.randomUUID(),
          name: projName,
          lastModified: Date.now(),
          data: {
            tables,
            relationships,
            queries: queries || [],
            forms: forms || [],
            reports: reports || [],
            charts: [],
            workflows: [],
            layout: [],
            tableGroups: [],
            backendConfig: {
              dbType: DbType.SQLite,
              language: 'dotnet',
              projectName: projName,
              port: 5000,
              dbConnection: '',
              useSwagger: true,
              frontendFramework: 'react',
            },
          },
        };
        counts = await saveAccessProject(batch, newProject);
        ui.setIsBackstageOpen(false);
        ui.setActiveTab('home');
        onShowToast?.(t('small_mod.access_migration.new_db_toast', { name: projName, count: tables.length }), 'success');
      } else {
        counts = await saveAccessProject(batch);
        ui.setIsBackstageOpen(false);
        ui.setActiveTab('home');
        onShowToast?.(
          t('small_mod.access_migration.imported_toast', {
            count: tables.length,
            name: store.projectName || t('small_mod.access_migration.current_db_fallback'),
          }),
          'success'
        );
      }

      setVerified({ target: 'Projekt', counts });
      if (tables.length > 0) ui.setCurrentView({ type: 'table_data', tableId: tables[0].id });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setFailure(message);
      ui.addToast(message, 'error');
    } finally { setSaving(false); }
  };

  const completed = verified?.target === 'Projekt';
  const review = React.useMemo(() => meta && accessReview(meta, selectedTableNames, verified, !!failure),
    [meta, selectedTableNames, verified, failure]);
  const downloadReport = () => {
    // Do not export raw provider errors. They may include paths, connection details or values.
    const report = {
      ...(review ?? { status: 'Lesefehler', tables: [] }),
      failure: failure ? {
        stage: stage.current,
        reason: /Passwort|password/i.test(failure) ? 'Anmeldung oder Treiber prüfen'
          : /Soll|unvollständig/i.test(failure) ? 'Zeilenzahl oder Vollständigkeit prüfen'
          : /Schlüssel|Bezug/i.test(failure) ? 'Schlüssel oder Beziehungen prüfen'
          : /Sicherung/i.test(failure) ? 'Sicherung fehlgeschlagen'
          : 'Vorgang fehlgeschlagen',
      } : undefined,
    };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    link.download = 'Access-Pruefbericht.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const visibleTables = meta ? meta.tables.filter((t) => showSystemTables || !t.isSystem) : [];
  const selectedNames = new Set(selectedTableNames);
  const selectedTables = meta ? meta.tables.filter(t => !t.isSystem && selectedNames.has(t.name)) : [];

  return (
    <div className="fixed inset-0 z-[1000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400">
              <Database size={22} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{t('small_mod.access_migration.title')}</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('small_mod.access_migration.subtitle')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isDetachedWindow && !saving && !completed && (
              <button
                type="button"
                onClick={() => {
                  cancel();
                  void openModalInDetachedWindow('access_mdb_import', t('small_mod.access_migration.title'));
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold cursor-pointer"
                title={t('workspace.detach_window_tooltip')}
              >
                <ExternalLink size={14} />
                <span className="hidden sm:inline">{t('workspace.detach_window')}</span>
              </button>
            )}
            <button
              onClick={() => setShowVbaModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold"
            >
              <Code2 size={14} />
              <span>{t('small_mod.access_migration.vba_btn')}</span>
            </button>
            <button title={t('tables.common.close')} disabled={saving} onClick={cancel} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-2.5 bg-slate-950/80 border-b border-slate-800 text-xs font-semibold">
          <div className="flex items-center gap-5">
            {[
              t('small_mod.access_migration.step_1'),
              t('small_mod.access_migration.step_2'),
              t('small_mod.access_migration.step_3'),
              t('small_mod.access_migration.step_4'),
            ].map((label, idx) => (
              <span key={label} className={step >= idx + 1 ? 'text-red-400 font-bold' : 'text-slate-500'}>
                {label}
              </span>
            ))}
          </div>
          {meta && <span className="text-[11px] font-mono text-slate-400">{meta.formatName}</span>}
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {failure && <p role="alert" className="mb-3 text-sm text-red-300">{failure}</p>}
          {(review || failure) && <div className="mb-3 text-xs text-slate-200 space-y-1">
            <button type="button" className="underline text-sky-300" onClick={downloadReport}>Prüfbericht als JSON speichern</button>
            {verified && <p role="status">{verified.target} erneut geöffnet und geprüft. {Object.values(verified.counts).reduce((n,c) => n+c.reopened,0)} Zeilen.</p>}
            {review?.warnings.map((w,i) => <p key={i} className="text-amber-300">{w}</p>)}
            {review?.relationships.filter(r => !r.selected).map((r,i) =>
              <p key={i} className="text-amber-300">{r.name} entfällt wegen der Tabellenauswahl.</p>)}
            {!!meta?.queries.length && <details>
              <summary className="cursor-pointer text-amber-300">{meta.queries.length} Access-Abfragen manuell prüfen. Sie werden nicht automatisch übernommen.</summary>
              {meta.queries.map(q => <div key={q.name}><strong>{q.name}</strong><pre className="whitespace-pre-wrap">{q.sql || 'Original-SQL nicht verfügbar'}</pre></div>)}
            </details>}
            {review && (review.forms.length > 0 || review.reports.length > 0 || (meta?.macros?.length ?? 0) > 0 || (meta?.vbaModules?.length ?? 0) > 0) && <details>
              <summary className="cursor-pointer text-amber-300">
                Weitere Access-Objekte: {review.forms.length} Formulare, {review.reports.length} Berichte, {meta?.macros?.length ?? 0} Makros, {meta?.vbaModules?.length ?? 0} VBA-Module
              </summary>
              <div className="mt-1 space-y-0.5 pl-2">
                {review.forms.map(f => (
                  <div key={`f-${f.name}`}>
                    Formular <strong>{f.name}</strong>: {f.status}
                    {f.controlsCount > 0 ? ` (${f.controlsCount} Controls)` : ''}
                    {f.vbaEventsCount > 0 ? ` · ${f.vbaEventsCount} VBA-Event(s) manuell prüfen` : ''}
                  </div>
                ))}
                {review.reports.map(r => <div key={`r-${r.name}`}>Bericht <strong>{r.name}</strong>: {r.status}</div>)}
                {(meta?.macros ?? []).map(m => <div key={`m-${m.name}`}>Makro <strong>{m.name}</strong>: nicht unterstützt</div>)}
                {(meta?.vbaModules ?? []).map(v => <div key={`v-${v.name}`}>VBA-Modul <strong>{v.name}</strong>: nicht unterstützt</div>)}
              </div>
            </details>}
          </div>}
          {step === 1 && (
            <>
              {isTauriRuntime() && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-between gap-3">
                  <div className="text-xs text-emerald-100">
                    <strong>Rust OLEDB (.accdb / .mdb):</strong> {t('dialogText.accessMdbMigration.importsTablesPrimaryKeysRelationships')}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleNativeOledbPick()}
                    disabled={loading}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {t('sharedBtns.openNativelyAccdbMdb')}
                  </button>
                </div>
              )}
              <AccessFormImportPanel
                mode={formImportMode}
                onModeChange={setFormImportMode}
                capabilities={capabilities}
                accessComAvailable={meta?.accessComAvailable}
                saveAsTextForms={saveAsTextForms}
                onSaveAsTextFormsLoaded={handleSaveAsTextFormsLoaded}
                onShowToast={onShowToast}
              />
              <AccessStepOneUpload
              executionPath={executionPath}
              setExecutionPath={setExecutionPath}
              capabilities={capabilities}
              password={password}
              setPassword={setPassword}
              lockConflict={lockConflict}
              setLockConflict={setLockConflict}
              fileInputRef={fileInputRef}
              onFileUpload={(f) => void handleFileUpload(f)}
              loading={loading}
            />
            </>
          )}
          {step === 2 && meta && (
            <>
              <AccessFormImportPanel
                mode={formImportMode}
                onModeChange={setFormImportMode}
                capabilities={capabilities}
                accessComAvailable={meta.accessComAvailable}
                saveAsTextForms={saveAsTextForms}
                onSaveAsTextFormsLoaded={handleSaveAsTextFormsLoaded}
                onShowToast={onShowToast}
              />
              <AccessStepTwoCatalog
                meta={meta}
                showSystemTables={showSystemTables}
                setShowSystemTables={setShowSystemTables}
                selectedTableNames={selectedTableNames}
                onToggleTable={handleToggleTable}
              />
            </>
          )}
          {step === 3 && meta && (
            <AccessStepThreeMapping
              tables={visibleTables}
              selectedTableIndex={selectedTableIndex}
              setSelectedTableIndex={setSelectedTableIndex}
              currentTable={visibleTables[selectedTableIndex]}
            />
          )}
          {step === 4 && meta && (
            <AccessStepFourPreview
              tables={selectedTables}
              selectedTableIndex={selectedTableIndex}
              setSelectedTableIndex={setSelectedTableIndex}
              currentTable={selectedTables[selectedTableIndex]}
            />
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs">
          <div>
            {step > 1 && !completed && !saving && !exportingSqlite && (
              <button
                onClick={() => { if (step === 2) setMeta(null); setSelectedTableIndex(0); setStep((prev) => Math.max(1, prev - 1) as any); }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
              >
                {t('small_mod.access_migration.back_btn')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {step === 4 && !completed && (
              <button
                onClick={() => void handleExportSqlite()}
                disabled={saving || exportingSqlite || selectedTableNames.length === 0}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
              >
                <Download size={14} />
                <span>{exportingSqlite ? t('small_mod.access_migration.exporting_sqlite') : t('small_mod.access_migration.export_sqlite_btn')}</span>
              </button>
            )}
            {completed ? <button className="px-4 py-2 bg-emerald-700 text-white rounded-xl" onClick={cancel}>Schließen</button> : step < 4 ? (
              <button
                onClick={() => { setSelectedTableIndex(0); setStep((prev) => Math.min(4, prev + 1) as any); }}
                disabled={!meta || !selectedTableNames.length || loading}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
              >
                <span>{t('small_mod.access_migration.next_btn')}</span>
                <ArrowRight size={14} />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {store.projectId && (
                  <button
                    onClick={() => handleExecuteImport('import_into_current')}
                    disabled={saving || exportingSqlite || selectedTableNames.length === 0}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
                  >
                    <CheckCircle2 size={15} />
                    <span>{t('small_mod.access_migration.import_into_current', { name: store.projectName || 'aktuelle .dbsp' })}</span>
                  </button>
                )}
                <button
                  onClick={() => handleExecuteImport('new_project')}
                  disabled={saving || exportingSqlite || selectedTableNames.length === 0}
                  className={`px-4 py-2 rounded-xl disabled:opacity-50 text-white font-bold flex items-center gap-2 ${
                    store.projectId
                      ? 'bg-sky-600 hover:bg-sky-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  <CheckCircle2 size={15} />
                  <span>{t('small_mod.access_migration.open_as_new', { count: selectedTableNames.length })}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showVbaModal && (
        <VbaConverterModal
          formName={meta?.tables[selectedTableIndex]?.name || 'AccessForm'}
          onClose={() => setShowVbaModal(false)}
        />
      )}
    </div>
  );
};
