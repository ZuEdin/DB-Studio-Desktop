import React from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, X } from 'lucide-react';
import { ApiQueryParam, Table } from '../../../types/index';

interface TableViewFilterBarsProps {
  table: Table;
  headers: string[];
  viewMode: 'list' | 'kanban';
  showParams: boolean;
  queryParams: ApiQueryParam[];
  onUpdateParamValue: (id: string, val: string) => void;
  showFilters: boolean;
  filters: Record<string, string>;
  columnStats: Record<string, { isLowCardinality: boolean; uniqueValues: string[] }>;
  onSetFilter: (column: string, value: string) => void;
  onClearFilters: () => void;
}

export const TableViewFilterBars: React.FC<TableViewFilterBarsProps> = ({
  table,
  headers,
  viewMode,
  showParams,
  queryParams,
  onUpdateParamValue,
  showFilters,
  filters,
  columnStats,
  onSetFilter,
  onClearFilters,
}) => {
  const { t } = useTranslation();
  return (
    <>
      {showParams && queryParams.length > 0 && viewMode === 'list' && (
        <div className="bg-slate-100 border-b border-slate-200 p-2 flex flex-wrap gap-4 items-center animate-in slide-in-from-top-1">
          <span className="text-xs font-bold text-slate-500 uppercase">{t('tables.filter_bars.api_params')}</span>
          {queryParams.map((p) => (
            <div key={p.id} className="flex items-center gap-1">
              <label className="text-xs font-semibold text-slate-700">{p.key}:</label>
              {p.type === 'select' ? (
                <select
                  value={p.value}
                  onChange={(e) => onUpdateParamValue(p.id, e.target.value)}
                  className="border border-slate-300 rounded text-xs py-1 px-2"
                >
                  <option value="">{t('tables.filter_bars.all_none')}</option>
                  {p.options?.map((opt) => (
                    <option key={opt} value={opt.trim()}>
                      {opt.trim()}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={p.value}
                  onChange={(e) => onUpdateParamValue(p.id, e.target.value)}
                  className="border border-slate-300 rounded text-xs py-1 px-2 w-24"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {showFilters && viewMode === 'list' && (
        <div className="bg-orange-50 border-b border-orange-200 p-2 flex overflow-x-auto gap-2 items-center animate-in slide-in-from-top-2 shadow-inner shrink-0">
          <div className="flex items-center gap-2 pr-4 border-r border-orange-200 mr-2">
            <span className="text-xs font-bold text-orange-800 uppercase flex items-center gap-1">
              <Filter size={12} /> {t('tables.filter_bars.filter')}
            </span>
            <button onClick={onClearFilters} className="text-orange-600 hover:text-orange-800 text-xs underline">
              {t('tables.filter_bars.clear_all')}
            </button>
          </div>
          {headers.map((h, colIdx) => {
            const stats = columnStats[h];
            const hasFilter = !!filters[h];
            const field = table.fields.find((f) => f.name === h);
            const isDate =
              field?.type === 'DATE' ||
              field?.type === 'TIME' ||
              field?.type === 'DATETIME' ||
              field?.type === 'TIMESTAMP';

            return (
              <div
                key={`${h}-${colIdx}`}
                className={`flex flex-col min-w-[120px] max-w-[200px] ${
                  hasFilter ? 'bg-white rounded shadow-sm' : ''
                } p-1`}
              >
                <label className="text-[10px] font-bold text-orange-700 mb-0.5 truncate px-1">{h}</label>
                {stats?.isLowCardinality && !isDate ? (
                  <select
                    value={filters[h] || ''}
                    onChange={(e) => onSetFilter(h, e.target.value)}
                    className={`w-full border rounded px-1 py-0.5 text-xs outline-none ${
                      hasFilter ? 'border-orange-400 bg-orange-50' : 'border-orange-200 bg-white'
                    }`}
                  >
                    <option value="">{t('tables.filter_bars.all')}</option>
                    {stats.uniqueValues.map((val, valIdx) => (
                      <option key={`${val}-${valIdx}`} value={val}>
                        {val}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="relative">
                    <input
                      type="text"
                      value={filters[h] || ''}
                      onChange={(e) => onSetFilter(h, e.target.value)}
                      placeholder={isDate ? t('tables.filter_bars.date_placeholder') : t('tables.filter_bars.search_placeholder')}
                      className={`w-full border rounded px-1 py-0.5 text-xs outline-none pr-4 ${
                        hasFilter ? 'border-orange-400 bg-orange-50' : 'border-orange-200'
                      }`}
                    />
                    {filters[h] && (
                      <button title={t('reports.dashboardDesigner.clearFilter')}
                        onClick={() => onSetFilter(h, '')}
                        className="absolute right-1 top-0.5 text-orange-400 hover:text-orange-600"
                      >
                        <X size={10} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
