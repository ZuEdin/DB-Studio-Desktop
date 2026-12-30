import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  Database,
  FileCheck2,
  FolderOpen,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { DbType, Table } from '../../../types/index';
import { isTauriRuntime } from '../../../services/tauriIpc';
import {
  detectSqliteDriftJsonNative,
  mapDbTypeToSqlDialect,
  planSchemaMigrationJsonNative,
  upgradeDbspFileNative,
  type DbspFormatMigrationReport,
  type SchemaChangeItem,
  type SchemaDriftReport,
  type SchemaEvolutionPlanResponse,
  type SqlDialectTarget,
} from '../../../services/nativeCodegenService';

interface SchemaEvolutionTabProps {
  oldTables: Table[];
  newTables: Table[];
  dbType: DbType;
}

const DIALECT_OPTIONS: Array<{ value: SqlDialectTarget; label: string }> = [
  { value: 'sqlite', label: 'SQLite' },
  { value: 'postgres', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL / MariaDB' },
  { value: 'mssql', label: 'MS SQL Server' },
];

function serializeTablesToDbspJson(id: string, name: string, tables: Table[]): string {
  return JSON.stringify({
    formatVersion: '2.0',
    id,
    name,
    data: {
      tables: tables.map((t) => ({
        id: t.id,
        name: t.name,
        fields: t.fields.map((f) => ({
          id: f.id,
          name: f.name,
          type: f.type,
          isPrimaryKey: Boolean(f.isPrimaryKey),
          isAutoIncrement: Boolean(f.isAutoIncrement),
          allowNull: f.allowNull ?? true,
          isUnique: Boolean(f.isUnique),
          isIndexed: Boolean(f.isIndexed),
          length: f.length,
          precision: f.precision,
          scale: f.scale,
          defaultValue: f.defaultValue,
        })),
      })),
    },
  });
}

function formatChangeLabel(c: SchemaChangeItem, isGerman: boolean): string {
  switch (c.kind) {
    case 'rename_table':
      return isGerman
        ? `Tabelle umbenannt (ID-stabil): ${c.old_name} → ${c.new_name}`
        : `Table renamed (ID-stable): ${c.old_name} → ${c.new_name}`;
    case 'rename_column':
      return isGerman
        ? `Spalte umbenannt (ID-stabil) in ${c.table_name}: ${c.old_name} → ${c.new_name}`
        : `Column renamed (ID-stable) in ${c.table_name}: ${c.old_name} → ${c.new_name}`;
    case 'create_table':
      return isGerman
        ? `Neue Tabelle: ${c.table_name} (${c.field_count ?? 0} Felder)`
        : `Create table: ${c.table_name} (${c.field_count ?? 0} fields)`;
    case 'drop_table':
      return isGerman ? `Tabelle entfernen (destruktiv): ${c.table_name}` : `Drop table (destructive): ${c.table_name}`;
    case 'add_column':
      return isGerman
        ? `Neue Spalte in ${c.table_name}: ${c.column_name} (${c.field_type ?? 'TEXT'})`
        : `Add column to ${c.table_name}: ${c.column_name} (${c.field_type ?? 'TEXT'})`;
    case 'drop_column':
      return isGerman
        ? `Spalte entfernen (destruktiv) in ${c.table_name}: ${c.column_name}`
        : `Drop column (destructive) in ${c.table_name}: ${c.column_name}`;
    case 'alter_column_type':
      return isGerman
        ? `Spaltentyp geändert in ${c.table_name}.${c.column_name}: ${c.old_type} → ${c.new_type}`
        : `Alter column type in ${c.table_name}.${c.column_name}: ${c.old_type} → ${c.new_type}`;
    default:
      return `${c.kind} (${c.table_name ?? ''})`;
  }
}

export const SchemaEvolutionTab: React.FC<SchemaEvolutionTabProps> = ({
  oldTables,
  newTables,
  dbType,
}) => {
  const { i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');
  const isDesktop = isTauriRuntime();

  const [dialect, setDialect] = useState<SqlDialectTarget>(() => mapDbTypeToSqlDialect(dbType));
  const [allowDestructive, setAllowDestructive] = useState(false);
  const [sqlTab, setSqlTab] = useState<'up' | 'down'>('up');
  const [copiedSql, setCopiedSql] = useState(false);
  const [evolutionData, setEvolutionData] = useState<SchemaEvolutionPlanResponse | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  // Live SQLite Drift
  const [sqlitePath, setSqlitePath] = useState('');
  const [driftReport, setDriftReport] = useState<SchemaDriftReport | null>(null);
  const [driftError, setDriftError] = useState<string | null>(null);
  const [isCheckingDrift, setIsCheckingDrift] = useState(false);

  // .dbsp Format Upgrade (1.0 -> 2.0)
  const [upgradeReport, setUpgradeReport] = useState<DbspFormatMigrationReport | null>(null);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);

  useEffect(() => {
    setDialect(mapDbTypeToSqlDialect(dbType));
  }, [dbType]);

  const oldJson = useMemo(() => serializeTablesToDbspJson('snapshot_v1', 'Snapshot', oldTables), [oldTables]);
  const newJson = useMemo(() => serializeTablesToDbspJson('current_v2', 'Current', newTables), [newTables]);

  useEffect(() => {
    let active = true;
    setPlanError(null);
    const run = async () => {
      try {
        const res = await planSchemaMigrationJsonNative(
          oldJson,
          newJson,
          dialect,
          allowDestructive,
          oldTables.map((t) => ({
            id: t.id,
            name: t.name,
            fields: t.fields.map((f) => ({ id: f.id, name: f.name, type: String(f.type) })),
          })),
          newTables.map((t) => ({
            id: t.id,
            name: t.name,
            fields: t.fields.map((f) => ({ id: f.id, name: f.name, type: String(f.type) })),
          }))
        );
        if (active) setEvolutionData(res);
      } catch (err: any) {
        if (active) setPlanError(err?.message || String(err));
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [oldJson, newJson, dialect, allowDestructive, oldTables, newTables]);

  const handleCopySql = async () => {
    if (!evolutionData) return;
    const text = sqlTab === 'up' ? evolutionData.plan.upSql : evolutionData.plan.downSql;
    await navigator.clipboard.writeText(text);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1800);
  };

  const handlePickAndCheckSqliteDrift = async () => {
    if (!isDesktop) return;
    setDriftError(null);
    setIsCheckingDrift(true);
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        filters: [{ name: 'SQLite', extensions: ['sqlite', 'sqlite3', 'db'] }],
      });
      if (typeof selected === 'string' && selected.trim()) {
        setSqlitePath(selected);
        const report = await detectSqliteDriftJsonNative(newJson, selected);
        setDriftReport(report);
      }
    } catch (err: any) {
      setDriftError(err?.message || String(err));
    } finally {
      setIsCheckingDrift(false);
    }
  };

  const handleUpgradeDbspFile = async () => {
    if (!isDesktop) return;
    setUpgradeError(null);
    setIsUpgrading(true);
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({
        multiple: false,
        filters: [{ name: 'DB Studio Project', extensions: ['dbsp', 'json'] }],
      });
      if (typeof selected === 'string' && selected.trim()) {
        const report = await upgradeDbspFileNative(selected);
        setUpgradeReport(report);
      }
    } catch (err: any) {
      setUpgradeError(err?.message || String(err));
    } finally {
      setIsUpgrading(false);
    }
  };

  const renameCount =
    evolutionData?.diff.changes.filter((c) => c.kind === 'rename_table' || c.kind === 'rename_column').length ?? 0;

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <Database size={14} className="text-indigo-500" />
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {isGerman ? 'SQL-Dialekt:' : 'SQL Dialect:'}
            </span>
            <select
              value={dialect}
              onChange={(e) => setDialect(e.target.value as SqlDialectTarget)}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100"
            >
              {DIALECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={allowDestructive}
              onChange={(e) => setAllowDestructive(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>
              {isGerman
                ? 'Destruktive Änderungen erlauben (--allow-destructive)'
                : 'Allow destructive changes (--allow-destructive)'}
            </span>
          </label>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-indigo-100 dark:bg-indigo-950 px-2.5 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
            {isGerman ? `${renameCount} ID-Umbenennungen` : `${renameCount} ID renames`}
          </span>
          {evolutionData?.plan.blockedDestructive && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800">
              <ShieldAlert size={12} />
              <span>{isGerman ? 'Destruktive Drops gesperrt' : 'Destructive drops blocked'}</span>
            </span>
          )}
        </div>
      </div>

      {planError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{planError}</div>
      )}

      {/* Semantic Diff List */}
      {evolutionData && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="bg-slate-50 dark:bg-slate-950 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {isGerman ? 'Semantische Änderungen (ID-basiert)' : 'Semantic Changes (ID-based)'}
            </span>
            <span className="text-slate-500">{evolutionData.diff.summary}</span>
          </div>
          {evolutionData.diff.changes.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-600" />
              <span>
                {isGerman
                  ? 'Keine Schema-Änderungen gegenüber dem Snapshot erkannt.'
                  : 'No schema changes detected compared to snapshot.'}
              </span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
              {evolutionData.diff.changes.map((c, idx) => {
                const isRename = c.kind === 'rename_table' || c.kind === 'rename_column';
                const isDestructive = c.kind === 'drop_table' || c.kind === 'drop_column';
                return (
                  <div key={`${c.kind}-${idx}`} className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {isRename ? (
                        <ArrowRightLeft size={13} className="text-indigo-600 shrink-0" />
                      ) : isDestructive ? (
                        <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                      ) : (
                        <Sparkles size={13} className="text-emerald-600 shrink-0" />
                      )}
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {formatChangeLabel(c, isGerman)}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        isRename
                          ? 'bg-indigo-100 text-indigo-800'
                          : isDestructive
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {c.kind}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* UP / DOWN SQL Viewer */}
      {evolutionData && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="flex items-center justify-between bg-slate-900 px-3 py-2 text-xs text-slate-200">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSqlTab('up')}
                className={`rounded px-2.5 py-1 font-bold cursor-pointer ${
                  sqlTab === 'up' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                UP Migration SQL
              </button>
              <button
                type="button"
                onClick={() => setSqlTab('down')}
                className={`rounded px-2.5 py-1 font-bold cursor-pointer ${
                  sqlTab === 'down' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                DOWN Rollback SQL
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <Copy size={12} />
              <span>{copiedSql ? (isGerman ? 'Kopiert' : 'Copied') : isGerman ? 'SQL kopieren' : 'Copy SQL'}</span>
            </button>
          </div>
          <pre className="bg-slate-950 text-emerald-300 p-4 text-xs font-mono overflow-x-auto max-h-56">
            {sqlTab === 'up' ? evolutionData.plan.upSql : evolutionData.plan.downSql}
          </pre>
        </div>
      )}

      {/* Bottom Grid: Live SQLite Drift + .dbsp 1.0 -> 2.0 Upgrade */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Live SQLite Drift */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {isGerman ? 'Live-SQLite-Drift-Check' : 'Live SQLite Drift Check'}
            </h4>
            <button
              type="button"
              disabled={!isDesktop || isCheckingDrift}
              onClick={handlePickAndCheckSqliteDrift}
              className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <FolderOpen size={13} />
              <span>{isCheckingDrift ? '...' : isGerman ? 'SQLite prüfen' : 'Inspect SQLite'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500">
            {isGerman
              ? 'Vergleicht das aktuelle Projektmodell direkt gegen eine echte .sqlite/.db-Datei.'
              : 'Compares the current project model directly against a live .sqlite/.db file.'}
          </p>
          {sqlitePath && <div className="text-[11px] font-mono text-slate-500 truncate">{sqlitePath}</div>}
          {driftError && <div className="text-xs text-red-600">{driftError}</div>}
          {driftReport && (
            <div className="rounded border border-slate-200 dark:border-slate-700 p-2.5 text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                {driftReport.inSync ? (
                  <>
                    <CheckCircle2 size={14} className="text-emerald-600" />
                    <span className="text-emerald-700">
                      {isGerman ? 'Schema synchron (0 Abweichungen)' : 'Schema in sync (0 drifts)'}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={14} className="text-amber-600" />
                    <span className="text-amber-700">
                      {isGerman
                        ? `${driftReport.items.length} Drift-Abweichungen gefunden`
                        : `${driftReport.items.length} drift items detected`}
                    </span>
                  </>
                )}
              </div>
              {driftReport.items.slice(0, 6).map((item, idx) => (
                <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-mono font-semibold">[{item.kind}]</span> {item.detail}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* .dbsp 1.0 -> 2.0 Upgrade */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {isGerman ? '.dbsp-Format-Upgrade (1.0 → 2.0)' : '.dbsp Format Upgrade (1.0 → 2.0)'}
            </h4>
            <button
              type="button"
              disabled={!isDesktop || isUpgrading}
              onClick={handleUpgradeDbspFile}
              className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <FileCheck2 size={13} />
              <span>{isUpgrading ? '...' : isGerman ? 'Datei upgraden' : 'Upgrade File'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500">
            {isGerman
              ? 'Erstellt automatisch eine Backup-Kopie, vergibt fehlende stabile IDs und ergänzt die SHA-256-Integritätsprüfsumme.'
              : 'Automatically creates a backup copy, assigns missing stable IDs, and adds the SHA-256 integrity checksum.'}
          </p>
          {upgradeError && <div className="text-xs text-red-600">{upgradeError}</div>}
          {upgradeReport && (
            <div className="rounded border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900 space-y-1">
              <div className="font-bold">
                {upgradeReport.upgraded
                  ? isGerman
                    ? `Aktualisiert: ${upgradeReport.fromVersion} → ${upgradeReport.toVersion}`
                    : `Upgraded: ${upgradeReport.fromVersion} → ${upgradeReport.toVersion}`
                  : isGerman
                  ? `Bereits aktuell (Version ${upgradeReport.toVersion})`
                  : `Already up to date (version ${upgradeReport.toVersion})`}
              </div>
              {upgradeReport.backupPath && (
                <div className="text-[11px] font-mono truncate">Backup: {upgradeReport.backupPath}</div>
              )}
              <div className="text-[11px]">
                {isGerman
                  ? `Fehlende IDs ergänzt: ${upgradeReport.assignedMissingIds}`
                  : `Missing IDs assigned: ${upgradeReport.assignedMissingIds}`}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
