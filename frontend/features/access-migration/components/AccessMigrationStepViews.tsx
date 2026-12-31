import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileText,
  Image as ImageIcon,
  Laptop,
  Link2,
  Lock,
  Server,
  Table as TableIcon,
  Upload,
} from 'lucide-react';
import {
  AccessCapabilitiesInfo,
  AccessDatabaseMetadata,
  AccessExecutionPath,
  AccessTableDefinition,
} from '../services/accessMetadataTypes';

interface StepOneProps {
  executionPath: AccessExecutionPath;
  setExecutionPath: (path: AccessExecutionPath) => void;
  capabilities: AccessCapabilitiesInfo | null;
  password: string;
  setPassword: (pw: string) => void;
  lockConflict: { fileName: string; isLockFile: boolean } | null;
  setLockConflict: (v: { fileName: string; isLockFile: boolean } | null) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileUpload: (file: File) => void;
  loading: boolean;
}

export const AccessStepOneUpload: React.FC<StepOneProps> = ({
  executionPath,
  setExecutionPath,
  capabilities,
  password,
  setPassword,
  lockConflict,
  setLockConflict,
  fileInputRef,
  onFileUpload,
  loading,
}) => {
  const { t } = useTranslation();
  return (
  <div className="space-y-5">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <button
        type="button"
        onClick={() => setExecutionPath('browser')}
        className={`p-3 rounded-xl border text-left transition-all ${
          executionPath === 'browser'
            ? 'bg-slate-950 border-red-500 ring-1 ring-red-500/40'
            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Laptop size={15} className="text-red-400" />
          <span>{t('small_mod.access_migration.browser_engine_title')}</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          {t('small_mod.access_migration.browser_engine_desc')}
        </p>
      </button>

      <button
        type="button"
        onClick={() => setExecutionPath('server')}
        className={`p-3 rounded-xl border text-left transition-all ${
          executionPath === 'server'
            ? 'bg-slate-950 border-indigo-500 ring-1 ring-indigo-500/40'
            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Server size={15} className="text-indigo-400" />
          <span>{t('small_mod.access_migration.server_engine_title')}</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          {t('small_mod.access_migration.server_engine_desc', { platform: capabilities?.platform || 'linux/mac/win' })}
        </p>
      </button>

      <div className="p-3 rounded-xl border bg-slate-950/40 border-slate-800 text-left">
        <div className="flex items-center justify-between text-xs font-bold text-slate-300">
          <span>{t('small_mod.access_migration.oledb_title')}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
            {capabilities?.windowsOledbSupported ? t('small_mod.access_migration.oledb_available') : t('small_mod.access_migration.oledb_optional')}
          </span>
        </div>
        <p className="text-[11px] text-slate-500 mt-1">
          {t('small_mod.access_migration.oledb_desc')}
        </p>
      </div>
    </div>

    <div className="flex items-center gap-3 p-3 bg-slate-950 border border-slate-800 rounded-xl">
      <Lock size={15} className="text-slate-400 shrink-0" />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={t('small_mod.access_migration.password_placeholder')}
        className="w-full bg-transparent text-xs text-slate-200 placeholder-slate-500 outline-none"
      />
    </div>

    {lockConflict && (
      <div className="p-4 bg-amber-950/70 border border-amber-500/50 rounded-xl flex items-start gap-3 text-amber-200">
        <Lock size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="flex-1 text-xs">
          <div className="font-bold text-amber-300">{t('small_mod.access_migration.lock_title')}</div>
          <p className="mt-1 text-amber-200/90">
            {lockConflict.isLockFile
              ? t('small_mod.access_migration.lock_file_msg', { name: lockConflict.fileName })
              : t('small_mod.access_migration.lock_exclusive_msg', { name: lockConflict.fileName })}
          </p>
          <button
            type="button"
            onClick={() => setLockConflict(null)}
            className="mt-2 px-3 py-1 rounded bg-slate-800 text-slate-200 text-xs"
          >
            {t('small_mod.access_migration.dismiss_hint')}
          </button>
        </div>
      </div>
    )}

    <div
      onClick={() => !loading && fileInputRef.current?.click()}
      className="border-2 border-dashed border-slate-700 hover:border-red-500/60 bg-slate-950/60 hover:bg-slate-950 rounded-2xl p-10 text-center cursor-pointer transition-all space-y-3"
    >
      <input
        ref={fileInputRef as React.RefObject<HTMLInputElement>}
        type="file"
        accept=".mdb,.accdb,.ldb,.laccdb"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) onFileUpload(e.target.files[0]);
        }}
      />
      <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
        <Upload size={32} />
      </div>
      <h4 className="text-sm font-bold text-white">
        {loading ? t('small_mod.access_migration.upload_analyzing') : t('small_mod.access_migration.upload_prompt')}
      </h4>
      <p className="text-xs text-slate-400 max-w-md mx-auto">
        {t('small_mod.access_migration.upload_desc')}
      </p>
    </div>
  </div>
  );
};

export const AccessStepTwoCatalog: React.FC<{
  meta: AccessDatabaseMetadata;
  showSystemTables: boolean;
  setShowSystemTables: (v: boolean) => void;
  selectedTableNames: string[];
  onToggleTable: (name: string) => void;
}> = ({ meta, showSystemTables, setShowSystemTables, selectedTableNames, onToggleTable }) => {
  const { t } = useTranslation();
  return (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-xs font-bold text-slate-300">
          {t('small_mod.access_migration.found_tables', { count: meta.tables.filter((t) => !t.isSystem).length })}
        </span>
        {meta.tables.some(table => table.isSystem) && <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={showSystemTables}
            onChange={(e) => setShowSystemTables(e.target.checked)}
            className="rounded bg-slate-800 border-slate-700 text-red-500"
          />
          <span>{t('small_mod.access_migration.system_tables')}</span>
        </label>}
      </div>
      <div className="text-xs text-slate-400">
        {t('small_mod.access_migration.selected_label')} <strong className="text-red-400">{selectedTableNames.length}</strong>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {meta.tables
        .filter((t) => showSystemTables || !t.isSystem)
        .map((tbl) => {
          const isSelected = selectedTableNames.includes(tbl.name);
          const suggestion = !tbl.primaryKey && !tbl.columns.some(c => c.isPrimaryKey)
            ? tbl.columns.find(c => c.isAutoNumber || /^id$/i.test(c.name)) : undefined;
          return (
            <div
              key={tbl.name}
              onClick={() => !tbl.isSystem && onToggleTable(tbl.name)}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                isSelected ? 'bg-slate-950 border-red-500/50' : 'bg-slate-950/40 border-slate-800 opacity-60'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <input type="checkbox" disabled={tbl.isSystem} checked={isSelected} onChange={() => {}} className="rounded bg-slate-800 border-slate-700" />
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <TableIcon size={14} className="text-red-400" />
                    <span>{tbl.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {t('small_mod.access_migration.table_meta', { rows: tbl.rowCount, cols: tbl.columns.length })} {tbl.primaryKey ? `• PK: ${tbl.primaryKey}` : ''}
                    {suggestion && <span className="text-amber-300"> · Schlüsselvorschlag {suggestion.name} (ungeprüft)</span>}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
    </div>

    {meta.relationships.length > 0 && (
      <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-indigo-400">
          <Link2 size={15} />
          <span>{t('small_mod.access_migration.relationships_heading', { count: meta.relationships.length })}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-300">
          {meta.relationships.map((r, i) => (
            <div key={i} className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex justify-between font-mono text-[11px]">
              <span>{r.fromTable}.{r.fromColumn}</span>
              <span className="text-red-400">&rarr;</span>
              <span>{r.toTable}.{r.toColumn}</span>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
  );
};

export const AccessStepThreeMapping: React.FC<{
  tables: AccessTableDefinition[];
  selectedTableIndex: number;
  setSelectedTableIndex: (idx: number) => void;
  currentTable?: AccessTableDefinition;
}> = ({ tables, selectedTableIndex, setSelectedTableIndex, currentTable }) => {
  const { t } = useTranslation();
  return (
  <div className="space-y-4">
    <div className="flex items-center gap-2 overflow-x-auto pb-2">
      {tables.map((tbl, idx) => (
        <button
          key={tbl.name}
          onClick={() => setSelectedTableIndex(idx)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
            selectedTableIndex === idx ? 'bg-red-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
          }`}
        >
          {tbl.name} ({tbl.columns.length})
        </button>
      ))}
    </div>
    {currentTable && (
      <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-400 border-b border-slate-800 text-[11px]">
            <tr>
              <th className="p-3">{t('small_mod.access_migration.col_name')}</th>
              <th className="p-3">{t('small_mod.access_migration.col_access_type')}</th>
              <th className="p-3">{t('small_mod.access_migration.col_sql_type')}</th>
              <th className="p-3">{t('small_mod.access_migration.col_transpiler')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-300">
            {currentTable.columns.map((col, i) => (
              <tr key={i}>
                <td className="p-3 font-semibold text-white">{col.name}</td>
                <td className="p-3 font-mono text-[11px] text-slate-400">{col.accessType}</td>
                <td className="p-3 font-mono text-red-300 font-bold">{col.mappedType}</td>
                <td className="p-3 text-[11px]">
                  {col.isOleObject ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400"><ImageIcon size={12} /> OLE Stripper</span>
                  ) : col.isMemoRtf ? (
                    <span className="inline-flex items-center gap-1 text-indigo-400"><FileText size={12} /> RTF to HTML</span>
                  ) : (
                    <span className="text-slate-500">{t('small_mod.access_migration.native_label')}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
  );
};

export const AccessStepFourPreview: React.FC<{
  tables: AccessTableDefinition[];
  selectedTableIndex: number;
  setSelectedTableIndex: (idx: number) => void;
  currentTable?: AccessTableDefinition;
}> = ({ tables, selectedTableIndex, setSelectedTableIndex, currentTable }) => {
  const { t } = useTranslation();
  return (
  <div className="space-y-4">
    <div className="flex items-center gap-2 overflow-x-auto pb-2">
      {tables.map((tbl, idx) => (
        <button
          key={tbl.name}
          onClick={() => setSelectedTableIndex(idx)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
            selectedTableIndex === idx ? 'bg-red-600 text-white' : 'bg-slate-950 text-slate-400 border border-slate-800'
          }`}
        >
          {t('small_mod.access_migration.preview_tab_rows', { name: tbl.name, count: tbl.rows.length })}
        </button>
      ))}
    </div>
    {currentTable && (
      <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-auto max-h-72">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-400 border-b border-slate-800 text-[11px] sticky top-0">
            <tr>
              {currentTable.columns.map((c) => (
                <th key={c.name} className="p-2.5 whitespace-nowrap">{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-300">
            {currentTable.rows.slice(0, 100).map((row, rIdx) => (
              <tr key={rIdx}>
                {currentTable.columns.map((c) => (
                  <td key={c.name} className="p-2.5 whitespace-nowrap text-[11px]">{String(row[c.name] ?? 'NULL')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
  );
};
