import { backupBeforeChange } from '../../../services/backupBeforeChange';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CheckCircle2, Code2, Database, Download, ExternalLink, X } from 'lucide-react';
import { openModalInDetachedWindow } from '../../../services/multiWindowSyncService';
import { Table, Relationship } from '../../../types';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { saveProjectToStorage } from '../../../services/storageService';
import { AccessMdbParser } from '../services/accessMdbParser';
import {
  AccessCapabilitiesInfo,
  AccessDatabaseMetadata,
  AccessExecutionPath,
} from '../services/accessMetadataTypes';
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
  onSaveTables: (tables: Table[], relationships?: Relationship[], queries?: any[], forms?: any[], reports?: any[]) => void;
  onClose: () => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const AccessMdbMigrationModal: React.FC<AccessMdbMigrationModalProps> = ({
  initialFile,
  isDetachedWindow = false,
  onSaveTables,
  onClose,
  onShowToast,
}) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [executionPath, setExecutionPath] = useState<AccessExecutionPath>('browser');
  const [capabilities, setCapabilities] = useState<AccessCapabilitiesInfo | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportingSqlite, setExportingSqlite] = useState(false);
  const [meta, setMeta] = useState<AccessDatabaseMetadata | null>(null);
  const [selectedTableIndex, setSelectedTableIndex] = useState(0);
  const [selectedTableNames, setSelectedTableNames] = useState<string[]>([]);
  const [showSystemTables, setShowSystemTables] = useState(false);
  const [showVbaModal, setShowVbaModal] = useState(false);
  const [lockConflict, setLockConflict] = useState<{ fileName: string; isLockFile: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void AccessMdbParser.fetchCapabilities().then(setCapabilities);
  }, []);

  const handleFileUpload = async (file: File) => {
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
      const result =
        executionPath === 'server'
          ? await AccessMdbParser.inspectViaServer(buffer, file.name, password || undefined)
          : await AccessMdbParser.parseAccessBuffer(buffer, file.name, password || undefined);

      setMeta(result);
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
      const msg = err?.message || String(err);
      if (msg.toLowerCase().includes('lock') || msg.toLowerCase().includes('exclusive')) {
        setLockConflict({ fileName: file.name, isLockFile: false });
      }
      onShowToast?.(t('small_mod.access_migration.read_error_toast', { message: msg }), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNativeOledbPick = async () => {
    if (!isTauriRuntime()) return;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Microsoft Access', extensions: ['accdb', 'mdb'] }],
      });
      if (!selected || typeof selected !== 'string') return;
      setLoading(true);
      setLockConflict(null);
      const result = await AccessMdbParser.inspectViaNativeOledb(selected, password || undefined);
      setMeta(result);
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
      onShowToast?.(
        t('small_mod.access_migration.read_error_toast', { message: err?.message || String(err) }),
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialFile) void handleFileUpload(initialFile);
  }, [initialFile]);

  const handleToggleTable = (name: string) => {
    setSelectedTableNames((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  const getFilteredMeta = (): AccessDatabaseMetadata | null => {
    if (!meta) return null;
    return { ...meta, tables: meta.tables.filter((t) => selectedTableNames.includes(t.name)) };
  };

  const handleExportSqlite = async () => {
    const filtered = getFilteredMeta();
    if (!filtered) return;
    setExportingSqlite(true);
    try {
      const sqliteBytes = await AccessMdbParser.exportToSqliteWasm(filtered);
      const blob = new Blob([sqliteBytes], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(filtered.fileName || 'access_export').replace(/\.[^/.]+$/, '')}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      onShowToast?.(t('small_mod.access_migration.sqlite_success_toast'), 'success');
    } catch (err: any) {
      onShowToast?.(t('small_mod.access_migration.sqlite_error_toast', { message: err?.message || String(err) }), 'error');
    } finally {
      setExportingSqlite(false);
    }
  };

  const handleExecuteImport = async (mode: 'new_project' | 'import_into_current' = store.projectId ? 'import_into_current' : 'new_project') => {
    const filteredMeta = getFilteredMeta();
    if (!filteredMeta) return;
    const { tables, relationships, queries, forms, reports } = AccessMdbParser.convertToDBSP(filteredMeta);

    if (mode === 'new_project' || !store.projectId) {
      const projName = filteredMeta.fileName ? filteredMeta.fileName.replace(/\.[^/.]+$/, '') : 'Access_Datenbank';
      const newProject = {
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
          records: tables.reduce((acc, t) => ({ ...acc, [t.id]: t.data || [] }), {} as Record<string, any[]>),
          layout: [],
          tableGroups: [],
          backendConfig: {
            dbType: 'SQLITE' as any,
            language: 'dotnet',
            projectName: projName,
            port: 5000,
            dbConnection: '',
            useSwagger: true,
            frontendFramework: 'react',
          },
        },
      };
      try {
        await saveProjectToStorage(newProject);
      } catch (error) {
        ui.addToast(`Speichern fehlgeschlagen: ${String(error)}`, 'error');
        return;
      }
      store.loadProject(newProject);
      ui.setIsBackstageOpen(false);
      ui.setActiveTab('home');
      onShowToast?.(t('small_mod.access_migration.new_db_toast', { name: projName, count: tables.length }), 'success');
    } else {
      if (!await backupBeforeChange('vor_accdb_import')) return;
      onSaveTables(tables, relationships, queries, forms, reports);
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

    if (tables.length > 0) ui.setCurrentView({ type: 'table_data', tableId: tables[0].id });
    onClose();
  };

  const visibleTables = meta ? meta.tables.filter((t) => showSystemTables || !t.isSystem) : [];
  const selectedTables = meta ? meta.tables.filter((t) => selectedTableNames.includes(t.name)) : [];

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
            {!isDetachedWindow && (
              <button
                type="button"
                onClick={() => {
                  onClose();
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
            <button title={t('tables.common.close')} onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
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
          {step === 1 && (
            <>
              {isTauriRuntime() && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-between gap-3">
                  <div className="text-xs text-emerald-100">
                    <strong>Rust OLEDB (.accdb / .mdb):</strong> Importiert Tabellen, Primärschlüssel, Beziehungen, Abfragen (inkl. SQL) sowie Formulare/Berichte direkt über Windows ACE/OLEDB.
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
            <AccessStepTwoCatalog
              meta={meta}
              showSystemTables={showSystemTables}
              setShowSystemTables={setShowSystemTables}
              selectedTableNames={selectedTableNames}
              onToggleTable={handleToggleTable}
            />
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
            {step > 1 && (
              <button
                onClick={() => setStep((prev) => Math.max(1, prev - 1) as any)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
              >
                {t('small_mod.access_migration.back_btn')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {step === 4 && (
              <button
                onClick={() => void handleExportSqlite()}
                disabled={exportingSqlite || selectedTableNames.length === 0}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
              >
                <Download size={14} />
                <span>{exportingSqlite ? t('small_mod.access_migration.exporting_sqlite') : t('small_mod.access_migration.export_sqlite_btn')}</span>
              </button>
            )}
            {step < 4 ? (
              <button
                onClick={() => setStep((prev) => Math.min(4, prev + 1) as any)}
                disabled={!meta}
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
                    disabled={selectedTableNames.length === 0}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center gap-2"
                  >
                    <CheckCircle2 size={15} />
                    <span>{t('small_mod.access_migration.import_into_current', { name: store.projectName || 'aktuelle .dbsp' })}</span>
                  </button>
                )}
                <button
                  onClick={() => handleExecuteImport('new_project')}
                  disabled={selectedTableNames.length === 0}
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
