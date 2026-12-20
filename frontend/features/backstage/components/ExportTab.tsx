import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Database,
  FileCode2,
  FileSpreadsheet,
  HardDriveDownload,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { invokeIpc, isTauriRuntime } from '../../../services/tauriIpc';
import { generateDatabaseScripts } from '../../../utils/generators/databaseGenerator';
import { DbType } from '../../../types/index';

interface ExportTabProps {
  onExportDbsp: (projectId: string) => void;
}

type ExportKind = 'dbsp' | 'sqlite' | 'sql' | 'accdb' | 'mdb';

export const ExportTab: React.FC<ExportTabProps> = ({ onExportDbsp }) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();

  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [sqlDialect, setSqlDialect] = useState<DbType>(
    (store.backendConfig?.dbType as DbType) || DbType.SQLite
  );
  const [includeSqlData, setIncludeSqlData] = useState(true);
  const [lastResult, setLastResult] = useState<{ kind: ExportKind; message: string; ok: boolean } | null>(
    null
  );

  const safeBaseName = (store.projectName || 'Datenbank').replace(/[<>:"/\\|?*]/g, '_');

  const mapTablesForNative = () =>
    (store.tables || []).map((t) => ({
      name: t.name,
      fields: (t.fields || []).map((f) => ({
        name: f.name,
        type: f.type,
        isPrimaryKey: Boolean(f.isPrimaryKey),
      })),
      data: t.data || [],
    }));

  const pickSavePath = async (
    title: string,
    defaultName: string,
    filterName: string,
    extensions: string[]
  ): Promise<string | null> => {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const selected = await save({
      title,
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions }],
    });
    return typeof selected === 'string' && selected.trim() ? selected : null;
  };

  const handleExportSqlite = async () => {
    setBusy('sqlite');
    setLastResult(null);
    try {
      if (isTauriRuntime()) {
        const targetPath = await pickSavePath(
          t('backstage.export.sqlite_dialog_title'),
          `${safeBaseName}.db`,
          t('backstage.export.sqlite_dialog_filter'),
          ['db', 'sqlite']
        );
        if (!targetPath) return;
        const savedPath = await invokeIpc<string>('sqlite_export_to_file', {
          targetPath,
          tables: mapTablesForNative(),
        });
        const msg = t('backstage.export.sqlite_saved', { path: savedPath });
        setLastResult({ kind: 'sqlite', message: msg, ok: true });
        ui.addToast(msg, 'success');
      } else {
        const { SqliteWasmEngine } = await import('../../../services/sqliteWasmEngine');
        await SqliteWasmEngine.createEmptyDatabase(`${safeBaseName}.db`);
        for (const t of store.tables || []) {
          if (!t.fields?.length) continue;
          const cols = t.fields
            .map((f) => `"${f.name.replace(/"/g, '""')}" TEXT${f.isPrimaryKey ? ' PRIMARY KEY' : ''}`)
            .join(', ');
          await SqliteWasmEngine.executeQuery(`CREATE TABLE IF NOT EXISTS "${t.name.replace(/"/g, '""')}" (${cols})`);
        }
        await SqliteWasmEngine.exportDatabase(`${safeBaseName}.db`);
        setLastResult({ kind: 'sqlite', message: `${safeBaseName}.db heruntergeladen.`, ok: true });
        ui.addToast(`${safeBaseName}.db exportiert.`, 'success');
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      setLastResult({ kind: 'sqlite', message: msg, ok: false });
      ui.addToast(t('backstage.export.sqlite_error', { msg }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportSchemaSql = async () => {
    setBusy('sql');
    setLastResult(null);
    try {
      const files = generateDatabaseScripts(
        store.tables || [],
        store.relationships || [],
        {
          ...store.backendConfig,
          projectName: store.projectName || 'Datenbank',
          dbType: sqlDialect,
        },
        store.queries || []
      );
      const schemaFile = files.find((f) => f.path.endsWith('schema.sql'));
      const seedFile = files.find((f) => f.path.endsWith('seed.sql'));
      let content = schemaFile?.content || '-- Kein Schema vorhanden\n';
      if (includeSqlData && seedFile?.content) {
        content += `\n-- ==========================================\n-- INITIAL DATA (SEED)\n-- ==========================================\n${seedFile.content}`;
      }

      if (isTauriRuntime()) {
        const targetPath = await pickSavePath(
          t('backstage.export.sql_dialog_title'),
          `${safeBaseName}_schema.sql`,
          t('backstage.export.sql_dialog_filter'),
          ['sql']
        );
        if (!targetPath) return;
        const savedPath = await invokeIpc<string>('write_text_file', { targetPath, content });
        const msg = t('backstage.export.sql_saved', { path: savedPath });
        setLastResult({ kind: 'sql', message: msg, ok: true });
        ui.addToast(msg, 'success');
      } else {
        const blob = new Blob([content], { type: 'text/sql;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeBaseName}_schema.sql`;
        a.click();
        URL.revokeObjectURL(url);
        setLastResult({ kind: 'sql', message: `${safeBaseName}_schema.sql heruntergeladen.`, ok: true });
        ui.addToast('schema.sql exportiert.', 'success');
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      setLastResult({ kind: 'sql', message: msg, ok: false });
      ui.addToast(t('backstage.export.sql_error', { msg }), 'error');
    } finally {
      setBusy(null);
    }
  };

  const handleExportAccess = async (format: 'accdb' | 'mdb') => {
    if (!isTauriRuntime()) {
      ui.addToast(
        t('backstage.export.access_requires_desktop', { format }),
        'warning'
      );
      return;
    }
    setBusy(format);
    setLastResult(null);
    try {
      const targetPath = await pickSavePath(
        t('backstage.export.access_dialog_title', { format }),
        `${safeBaseName}.${format}`,
        `Microsoft Access (*.${format})`,
        [format]
      );
      if (!targetPath) return;
      const savedPath = await invokeIpc<string>('access_export_native_oledb', {
        targetPath,
        format,
        tables: mapTablesForNative(),
      });
      const msg = t('backstage.export.access_saved', { format, path: savedPath });
      setLastResult({ kind: format, message: msg, ok: true });
      ui.addToast(msg, 'success');
    } catch (err: any) {
      const msg = err?.message || String(err);
      setLastResult({ kind: format, message: msg, ok: false });
      ui.addToast(t('backstage.export.access_error', { format, msg }), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-8 md:p-10 max-w-4xl">
      <h1 className="text-2xl font-light text-white mb-1">{t('backstage.export.title')}</h1>
      <p className="text-xs text-neutral-400 mb-6">
        {t('backstage.export.subtitle', { name: store.projectName || t('backstage.export.default_db') })}
      </p>

      {lastResult && (
        <div
          className={`mb-5 px-4 py-3 rounded-xl border text-xs flex items-start gap-2.5 ${
            lastResult.ok
              ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
              : 'bg-amber-950/60 border-amber-700/60 text-amber-200'
          }`}
        >
          {lastResult.ok ? (
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={15} className="text-amber-400 shrink-0 mt-0.5" />
          )}
          <span className="break-all">{lastResult.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. .dbsp */}
        <button
          type="button"
          onClick={() => {
            if (store.projectId) onExportDbsp(store.projectId);
          }}
          disabled={!store.projectId || busy !== null}
          className="p-4 rounded-xl bg-[#333333] hover:bg-[#3c3c3c] border border-[#454545] text-left transition-colors flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
              <HardDriveDownload size={18} className="text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{t('backstage.export.dbsp_title')}</div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {t('backstage.export.dbsp_desc')}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-indigo-400 text-right">{t('backstage.export.dbsp_cta')}</div>
        </button>

        {/* 2. .db (SQLite) */}
        <button
          type="button"
          onClick={() => void handleExportSqlite()}
          disabled={busy !== null}
          className="p-4 rounded-xl bg-[#333333] hover:bg-[#3c3c3c] border border-[#454545] text-left transition-colors flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
              {busy === 'sqlite' ? (
                <Loader2 size={18} className="text-emerald-400 animate-spin" />
              ) : (
                <Database size={18} className="text-emerald-400" />
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{t('backstage.export.sqlite_title')}</div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {t('backstage.export.sqlite_desc')}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-emerald-400 text-right">
            {busy === 'sqlite' ? t('backstage.export.sqlite_busy') : t('backstage.export.sqlite_cta')}
          </div>
        </button>

        {/* 3. schema.sql */}
        <div className="p-4 rounded-xl bg-[#333333] border border-[#454545] flex flex-col justify-between gap-3 md:col-span-2">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-600/20 border border-sky-500/40 flex items-center justify-center shrink-0">
                <FileCode2 size={18} className="text-sky-400" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">{t('backstage.export.sql_title')}</div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {t('backstage.export.sql_desc')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <select
                value={sqlDialect}
                onChange={(e) => setSqlDialect(e.target.value as DbType)}
                className="px-2.5 py-1.5 rounded bg-[#252525] border border-[#4a4a4a] text-xs text-neutral-100"
              >
                <option value={DbType.SQLite}>SQLite</option>
                <option value={DbType.PostgreSQL}>PostgreSQL</option>
                <option value={DbType.MySQL}>MySQL / MariaDB</option>
                <option value={DbType.SQLServer}>SQL Server (T-SQL)</option>
              </select>

              <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSqlData}
                  onChange={(e) => setIncludeSqlData(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>{t('backstage.export.sql_with_data')}</span>
              </label>

              <button
                type="button"
                onClick={() => void handleExportSchemaSql()}
                disabled={busy !== null}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {busy === 'sql' ? t('backstage.export.sqlite_busy') : t('backstage.export.sql_save_btn')}
              </button>
            </div>
          </div>
        </div>

        {/* 4. .accdb */}
        <button
          type="button"
          onClick={() => void handleExportAccess('accdb')}
          disabled={busy !== null}
          className="p-4 rounded-xl bg-[#333333] hover:bg-[#3c3c3c] border border-[#454545] text-left transition-colors flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-600/20 border border-rose-500/40 flex items-center justify-center shrink-0">
              {busy === 'accdb' ? (
                <Loader2 size={18} className="text-rose-400 animate-spin" />
              ) : (
                <FileSpreadsheet size={18} className="text-rose-400" />
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{t('backstage.export.accdb_title')}</div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {t('backstage.export.accdb_desc')}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-rose-400 text-right">
            {busy === 'accdb' ? t('backstage.export.accdb_busy') : t('backstage.export.accdb_cta')}
          </div>
        </button>

        {/* 5. .mdb */}
        <button
          type="button"
          onClick={() => void handleExportAccess('mdb')}
          disabled={busy !== null}
          className="p-4 rounded-xl bg-[#333333] hover:bg-[#3c3c3c] border border-[#454545] text-left transition-colors flex flex-col justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-600/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              {busy === 'mdb' ? (
                <Loader2 size={18} className="text-amber-400 animate-spin" />
              ) : (
                <FileSpreadsheet size={18} className="text-amber-400" />
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{t('backstage.export.mdb_title')}</div>
              <p className="text-xs text-neutral-400 mt-0.5">
                {t('backstage.export.mdb_desc')}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-amber-400 text-right">
            {busy === 'mdb' ? t('backstage.export.mdb_busy') : t('backstage.export.mdb_cta')}
          </div>
        </button>
      </div>
    </div>
  );
};
