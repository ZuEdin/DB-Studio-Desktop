import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, SelectQuery, Relationship } from '../../../types/index';
import { resolveExpression } from '../utils/queryExecution';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  Clock,
  Database,
  AlertCircle,
  Search,
  Maximize2,
  Minimize2,
  Pause,
  X,
} from 'lucide-react';

interface LiveQueryDataPreviewProps {
  selectQuery: SelectQuery;
  tables: Table[];
  relationships: Relationship[];
  generatedSql: string;
}

const AUTO_PAUSE_ROW_THRESHOLD = 1500;

export const LiveQueryDataPreview: React.FC<LiveQueryDataPreviewProps> = ({
  selectQuery,
  tables,
  relationships,
}) => {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [rowLimit, setRowLimit] = useState<number>(25);
  const [detached, setDetached] = useState(false);

  const estimatedTotalRows = useMemo(() => {
    const primaryNode = selectQuery.nodes?.[0];
    const primaryTable = primaryNode ? tables.find((tb) => tb.id === primaryNode.tableId) : undefined;
    return primaryTable?.data?.length || 0;
  }, [selectQuery.nodes, tables]);

  const [autoRefresh, setAutoRefresh] = useState<boolean>(() => estimatedTotalRows <= AUTO_PAUSE_ROW_THRESHOLD);
  const [manualRunVersion, setManualRunVersion] = useState<number>(() =>
    estimatedTotalRows <= AUTO_PAUSE_ROW_THRESHOLD ? 1 : 0
  );

  const shouldCompute = autoRefresh || manualRunVersion > 0;

  // Fast O(N + M) hash-indexed live preview with configurable row limit
  const { previewRows, columns, executionTimeMs, totalMatchingCount, error, paused } = useMemo(() => {
    if (!shouldCompute) {
      return {
        previewRows: [],
        columns: [],
        executionTimeMs: 0,
        totalMatchingCount: 0,
        error: null,
        paused: true,
      };
    }

    const startTime = performance.now();
    try {
      const activeColumns = (selectQuery.columns || []).filter((c) => c.show !== false);
      if (activeColumns.length === 0 || !selectQuery.nodes || selectQuery.nodes.length === 0) {
        return {
          previewRows: [],
          columns: [],
          executionTimeMs: 0,
          totalMatchingCount: 0,
          error: t('queries.live_preview.no_cols_error'),
          paused: false,
        };
      }

      const primaryNode = selectQuery.nodes[0];
      const primaryTable = tables.find((tb) => tb.id === primaryNode.tableId);
      if (!primaryTable || !primaryTable.data) {
        return {
          previewRows: [],
          columns: activeColumns.map((c) => c.alias || c.fieldName),
          executionTimeMs: 0,
          totalMatchingCount: 0,
          error: t('queries.live_preview.no_data_error'),
          paused: false,
        };
      }

      // Build hash-join lookup maps once: O(N + M) instead of O(N * M)
      const joinConfigs: {
        primaryField: string;
        index: Map<string, Record<string, any>>;
      }[] = [];

      if (selectQuery.nodes.length > 1) {
        for (let i = 1; i < selectQuery.nodes.length; i++) {
          const joinNode = selectQuery.nodes[i];
          const joinTable = tables.find((tb) => tb.id === joinNode.tableId);
          if (!joinTable || !joinTable.data) continue;

          const rel = relationships.find(
            (r) =>
              (r.fromTableId === primaryTable.id && r.toTableId === joinTable.id) ||
              (r.toTableId === primaryTable.id && r.fromTableId === joinTable.id)
          );
          if (!rel) continue;

          const isFromPrimary = rel.fromTableId === primaryTable.id;
          const primaryField =
            (isFromPrimary
              ? primaryTable.fields.find((f) => f.id === rel.fromFieldId)
              : primaryTable.fields.find((f) => f.id === rel.toFieldId)
            )?.name || 'id';
          const joinField =
            (isFromPrimary
              ? joinTable.fields.find((f) => f.id === rel.toFieldId)
              : joinTable.fields.find((f) => f.id === rel.fromFieldId)
            )?.name || 'id';

          const index = new Map<string, Record<string, any>>();
          for (const jr of joinTable.data) {
            const key = String(jr[joinField] ?? '');
            if (!index.has(key)) index.set(key, jr);
          }
          joinConfigs.push({ primaryField, index });
        }
      }

      const criteriaCols = (selectQuery.columns || []).filter(
        (c) => c.criteria && c.criteria.length > 0 && Boolean(c.criteria[0]?.trim())
      );
      const sortCol = (selectQuery.columns || []).find((c) => c.sort === 'ASC' || c.sort === 'DESC');

      const matchesCriteria = (row: Record<string, any>): boolean => {
        for (const col of criteriaCols) {
          const crit = col.criteria![0].trim();
          const rawVal = row[col.fieldName] ?? row[col.alias || ''];
          if (rawVal === undefined) continue;
          const strVal = String(rawVal).toLowerCase();

          if (crit.startsWith('>=')) {
            const num = parseFloat(crit.slice(2).trim());
            if (isNaN(num) || Number(rawVal) < num) return false;
          } else if (crit.startsWith('<=')) {
            const num = parseFloat(crit.slice(2).trim());
            if (isNaN(num) || Number(rawVal) > num) return false;
          } else if (crit.startsWith('>')) {
            const num = parseFloat(crit.slice(1).trim());
            if (isNaN(num) || Number(rawVal) <= num) return false;
          } else if (crit.startsWith('<')) {
            const num = parseFloat(crit.slice(1).trim());
            if (isNaN(num) || Number(rawVal) >= num) return false;
          } else if (crit.startsWith('<>') || crit.startsWith('!=')) {
            const target = crit.replace(/^(<>|!=)/, '').trim().replace(/['"]/g, '').toLowerCase();
            if (strVal === target) return false;
          } else if (crit.toLowerCase().startsWith('like')) {
            const pattern = crit.replace(/^like/i, '').trim().replace(/['"%*]/g, '').toLowerCase();
            if (!strVal.includes(pattern)) return false;
          } else if (crit.toLowerCase() === 'is null') {
            if (rawVal !== null && rawVal !== '' && rawVal !== undefined) return false;
          } else if (crit.toLowerCase() === 'is not null') {
            if (rawVal === null || rawVal === '' || rawVal === undefined) return false;
          } else {
            const target = crit.replace(/['"]/g, '').toLowerCase();
            if (target && !strVal.includes(target) && strVal !== target) return false;
          }
        }
        return true;
      };

      const filtered: Record<string, any>[] = [];
      let totalMatches = 0;
      const needAllForSort = Boolean(sortCol);

      for (const baseRow of primaryTable.data) {
        let merged = baseRow;
        if (joinConfigs.length > 0) {
          merged = { ...baseRow };
          for (const jc of joinConfigs) {
            const match = jc.index.get(String(merged[jc.primaryField] ?? ''));
            if (match) Object.assign(merged, match);
          }
        }
        if (!matchesCriteria(merged)) continue;
        totalMatches += 1;
        if (needAllForSort || filtered.length < rowLimit) {
          filtered.push(merged);
        }
      }

      if (sortCol) {
        filtered.sort((a, b) => {
          const valA = a[sortCol.fieldName] ?? a[sortCol.alias || ''] ?? '';
          const valB = b[sortCol.fieldName] ?? b[sortCol.alias || ''] ?? '';
          const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true });
          return sortCol.sort === 'ASC' ? cmp : -cmp;
        });
      }

      const projected = filtered.slice(0, rowLimit).map((row, idx) => {
        const out: Record<string, any> = { _rowIndex: idx + 1 };
        activeColumns.forEach((col) => {
          const header = col.alias && col.alias.trim() !== '' ? col.alias : col.fieldName;
          if (col.isCalculated && col.expression) {
            const evaluated = resolveExpression(row, col.expression);
            out[header] = evaluated !== undefined && evaluated !== null ? evaluated : '-';
          } else {
            out[header] = row[col.fieldName] ?? row[col.alias || ''] ?? '-';
          }
        });
        return out;
      });

      const colHeaders = activeColumns.map((c) => (c.alias && c.alias.trim() !== '' ? c.alias : c.fieldName));
      const endTime = performance.now();

      return {
        previewRows: projected,
        columns: colHeaders,
        executionTimeMs: parseFloat((endTime - startTime).toFixed(2)),
        totalMatchingCount: totalMatches,
        error: null,
        paused: false,
      };
    } catch (err: any) {
      return {
        previewRows: [],
        columns: [],
        executionTimeMs: 0,
        totalMatchingCount: 0,
        error: err?.message || t('queries.live_preview.exec_error'),
        paused: false,
      };
    }
  }, [shouldCompute, autoRefresh ? selectQuery : manualRunVersion, autoRefresh ? tables : manualRunVersion, relationships, rowLimit, t]);

  const filteredPreview = useMemo(() => {
    if (!searchTerm.trim()) return previewRows;
    const term = searchTerm.toLowerCase();
    return previewRows.filter((row) =>
      Object.values(row).some((v) => String(v).toLowerCase().includes(term))
    );
  }, [previewRows, searchTerm]);

  const renderPreviewBody = (isModalView: boolean) => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 text-xs select-none">
      {/* Header Bar */}
      <div className="bg-slate-950 px-3 py-1.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 font-bold text-emerald-400">
            <CheckCircle2 size={13} className={autoRefresh ? 'text-emerald-400 animate-pulse' : 'text-slate-400'} />
            {t('queries.live_preview.title')}
          </span>
          {!paused && (
            <>
              <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                {totalMatchingCount} {totalMatchingCount === 1 ? t('queries.live_preview.row_singular') : t('queries.live_preview.row_plural')} (Top {rowLimit})
              </span>
              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                <Clock size={11} /> {executionTimeMs} ms
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Limit Selector */}
          <select
            value={rowLimit}
            onChange={(e) => setRowLimit(Number(e.target.value))}
            title="Maximale Vorschauzeilen"
            className="bg-slate-900 border border-slate-700 text-slate-200 text-[11px] rounded px-1.5 py-0.5 focus:outline-none focus:border-emerald-500"
          >
            <option value={25}>Top 25</option>
            <option value={50}>Top 50</option>
            <option value={100}>Top 100</option>
            <option value={250}>Top 250</option>
            <option value={500}>Top 500</option>
          </select>

          {/* Auto-Refresh Toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            title={autoRefresh ? 'Live-Aktualisierung pausieren (schneller bei vielen Daten)' : 'Live-Aktualisierung aktivieren'}
            className={`px-2 py-0.5 rounded border text-[11px] flex items-center gap-1 cursor-pointer transition-colors ${
              autoRefresh
                ? 'bg-emerald-950/60 border-emerald-600/50 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {autoRefresh ? <Pause size={10} /> : <Play size={10} />}
            <span>{autoRefresh ? 'Live' : 'Manuell'}</span>
          </button>

          {/* Quick Search */}
          <div className="relative">
            <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={t('queries.live_preview.filter_placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-[11px] rounded pl-6 pr-2 py-0.5 focus:outline-none focus:border-emerald-500 w-32 sm:w-40"
            />
          </div>

          {/* Refresh / Run Button */}
          <button
            type="button"
            onClick={() => setManualRunVersion((prev) => prev + 1)}
            className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white transition-colors cursor-pointer"
            title={t('queries.live_preview.refresh_tooltip')}
          >
            <RefreshCw size={12} />
          </button>

          {/* Detach / Pop-out Modal Button */}
          <button
            type="button"
            onClick={() => setDetached((v) => !v)}
            className="px-2 py-0.5 rounded bg-indigo-600/20 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-300 text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
            title={isModalView ? 'Wieder andocken' : 'Live Data Preview ablösen (Großansicht)'}
          >
            {isModalView ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            <span className="hidden sm:inline">{isModalView ? 'Andocken' : 'Ablösen'}</span>
          </button>

          {isModalView && (
            <button
              type="button"
              onClick={() => setDetached(false)}
              className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white cursor-pointer"
              title={t('tables.common.close')}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Grid Content with explicit horizontal + vertical scrollbars */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-slate-900">
        {paused ? (
          <div className="p-4 text-center text-slate-300 flex flex-col items-center justify-center h-full gap-2.5">
            <Database size={22} className="text-indigo-400" />
            <p className="text-xs max-w-md text-slate-300">
              Live-Vorschau ist pausiert ({estimatedTotalRows.toLocaleString('de-DE')} Zeilen in der Quelltabelle), damit der Abfrage-Designer flüssig bleibt.
            </p>
            <button
              type="button"
              onClick={() => setManualRunVersion((prev) => prev + 1)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Play size={12} />
              <span>Vorschau jetzt laden (Top {rowLimit})</span>
            </button>
          </div>
        ) : error ? (
          <div className="p-4 text-center text-slate-400 flex flex-col items-center justify-center h-full gap-2">
            <AlertCircle size={20} className="text-amber-400" />
            <p className="text-xs">{error}</p>
          </div>
        ) : filteredPreview.length === 0 ? (
          <div className="p-4 text-center text-slate-500 flex flex-col items-center justify-center h-full gap-1">
            <Database size={20} className="text-slate-600" />
            <p className="text-xs">{t('queries.live_preview.no_matching_rows')}</p>
          </div>
        ) : (
          <table className="min-w-max w-full text-left border-collapse font-sans text-xs">
            <thead className="bg-slate-950 text-slate-400 sticky top-0 border-b border-slate-800 font-semibold z-10">
              <tr>
                <th className="p-1.5 px-2.5 w-10 text-center text-slate-500 border-r border-slate-800">#</th>
                {columns.map((col, idx) => (
                  <th key={idx} className="p-1.5 px-3 border-r border-slate-800 whitespace-nowrap text-slate-300">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 font-mono text-[11px] select-text">
              {filteredPreview.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-800/50 transition-colors">
                  <td className="p-1.5 px-2 text-center text-slate-500 border-r border-slate-800/80 bg-slate-950/40">
                    {row._rowIndex}
                  </td>
                  {columns.map((col, cIdx) => (
                    <td key={cIdx} className="p-1.5 px-3 border-r border-slate-800/80 whitespace-nowrap text-slate-200">
                      {String(row[col] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  if (detached) {
    return (
      <>
        <div className="h-full flex items-center justify-center bg-slate-900 text-slate-400 text-xs gap-2">
          <span>Live Data Preview ist in der Großansicht abgelöst.</span>
          <button
            type="button"
            onClick={() => setDetached(false)}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            Wieder andocken
          </button>
        </div>
        <div
          className="fixed inset-4 z-[9990] rounded-xl overflow-hidden border border-slate-700 shadow-2xl bg-slate-900"
          role="dialog"
          aria-label="Live Data Preview"
        >
          {renderPreviewBody(true)}
        </div>
      </>
    );
  }

  return renderPreviewBody(false);
};
