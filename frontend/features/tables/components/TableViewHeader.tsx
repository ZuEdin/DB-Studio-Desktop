import React from 'react';
import { useTranslation } from 'react-i18next';
import { Table } from '../../../types/index';
import {
  ArrowUpDown,
  CheckSquare,
  FileCode2,
  Layout,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Sliders,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';

interface TableViewHeaderProps {
  table: Table;
  viewMode: 'list' | 'kanban';
  setViewMode: (mode: 'list' | 'kanban') => void;
  advancedRulesCount: number;
  filtersCount: number;
  matchMode: 'AND' | 'OR';
  sortColumn: string | null;
  sortDirection: 'asc' | 'desc' | null;
  queryParamsCount: number;
  showParams: boolean;
  setShowParams: (v: boolean) => void;
  isRefreshing: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenAdvancedFilter: () => void;
  onResetAdvancedRules: () => void;
  onClearSort: () => void;
  onApiRefresh: () => void;
  onOpenValidationRules: () => void;
  onOpenImportBridge: () => void;
  onImportCSV: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddRow: () => void;
}

export const TableViewHeader: React.FC<TableViewHeaderProps> = ({
  table,
  viewMode,
  setViewMode,
  advancedRulesCount,
  filtersCount,
  matchMode,
  sortColumn,
  sortDirection,
  queryParamsCount,
  showParams,
  setShowParams,
  isRefreshing,
  fileInputRef,
  onOpenAdvancedFilter,
  onResetAdvancedRules,
  onClearSort,
  onApiRefresh,
  onOpenValidationRules,
  onOpenImportBridge,
  onImportCSV,
  onAddRow,
}) => {
  const { t } = useTranslation();
  return (
    <div className="bg-slate-800 text-white px-6 py-4 flex justify-between items-center shrink-0">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold">{t('tables.view_header.datasheet_title', { name: table.name })}</h2>
          <div className="flex items-center gap-1 ml-4 bg-slate-700 rounded p-1">
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'list' ? 'bg-white text-slate-800' : 'text-slate-400 hover:text-white'
              }`}
              title={t('tables.view_header.list_tooltip')}
            >
              <List size={16} />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'kanban' ? 'bg-white text-slate-800' : 'text-slate-400 hover:text-white'
              }`}
              title={t('tables.view_header.kanban_tooltip')}
            >
              <Layout size={16} />
            </button>
          </div>

          {viewMode === 'list' && (
            <div className="flex items-center gap-1 ml-4">
              <button
                onClick={onOpenAdvancedFilter}
                className={`flex items-center gap-1 px-3 py-1 rounded text-xs border transition-colors ${
                  advancedRulesCount > 0 || filtersCount > 0
                    ? 'bg-indigo-600 border-indigo-400 text-white font-bold shadow-xs'
                    : 'bg-slate-700 border-slate-600 hover:bg-slate-600 text-slate-300'
                }`}
                title={t('tables.view_header.filter_tooltip')}
              >
                <SlidersHorizontal size={14} /> {t('tables.view_header.filter_button')}{' '}
                {advancedRulesCount > 0
                  ? `(${advancedRulesCount})`
                  : filtersCount > 0
                    ? `(${filtersCount})`
                    : ''}
              </button>

              {advancedRulesCount > 0 && (
                <div className="flex items-center gap-1.5 bg-indigo-700 text-white text-xs px-2.5 py-1 rounded border border-indigo-400 font-semibold animate-in fade-in-25">
                  <SlidersHorizontal size={13} />
                  <span>
                    {t('tables.view_header.advanced_badge', { count: advancedRulesCount, mode: matchMode })}
                  </span>
                  <button
                    onClick={onResetAdvancedRules}
                    className="ml-1 hover:text-indigo-200 transition-colors"
                    title={t('tables.view_header.reset_advanced_tooltip')}
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {sortColumn && sortDirection && (
                <div className="flex items-center gap-1.5 bg-indigo-600/90 text-white text-xs px-2.5 py-1 rounded border border-indigo-400 font-semibold animate-in fade-in-25">
                  <ArrowUpDown size={13} />
                  <span>
                    {sortColumn} ({sortDirection === 'asc' ? t('tables.view_header.sort_asc') : t('tables.view_header.sort_desc')})
                  </span>
                  <button
                    onClick={onClearSort}
                    className="ml-1 hover:text-indigo-200 transition-colors"
                    title={t('tables.view_header.reset_sort_tooltip')}
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {table.apiConfig && (
                <div className="flex items-center bg-slate-700 rounded ml-2 p-1">
                  {queryParamsCount > 0 && (
                    <button
                      onClick={() => setShowParams(!showParams)}
                      className={`p-1 px-2 rounded text-xs flex items-center gap-1 ${
                        showParams ? 'bg-slate-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                      title={t('tables.view_header.api_params_tooltip')}
                    >
                      <Sliders size={14} /> {queryParamsCount}
                    </button>
                  )}
                  <button
                    onClick={onApiRefresh}
                    disabled={isRefreshing}
                    className={`flex items-center gap-1 hover:bg-blue-500 text-white px-3 py-1 rounded text-xs ml-1 disabled:opacity-50 ${
                      isRefreshing ? 'bg-blue-500' : 'bg-blue-600'
                    }`}
                  >
                    {isRefreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    {isRefreshing ? t('tables.view_header.loading') : t('tables.view_header.refresh')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        {table.description && <div className="text-slate-400 text-xs italic">{table.description}</div>}
      </div>

      <div className="flex gap-2">
        <button
          onClick={onOpenValidationRules}
          className={`flex items-center gap-1 px-3 py-1 rounded text-xs border font-semibold transition-colors ${
            (table.validationRules || []).length > 0
              ? 'bg-purple-600 border-purple-400 text-white'
              : 'bg-slate-700 border-slate-600 hover:bg-slate-600 text-slate-200'
          }`}
          title={t('tables.view_header.validation_tooltip')}
        >
          <CheckSquare size={14} /> {t('tables.view_header.validation')}{' '}
          {(table.validationRules || []).length > 0 ? `(${(table.validationRules || []).length})` : ''}
        </button>
        <button
          onClick={onOpenImportBridge}
          className="flex items-center gap-1 bg-emerald-700 hover:bg-emerald-600 border border-emerald-500 text-white px-3 py-1 rounded text-xs font-semibold shadow-xs"
          title={t('tables.view_header.gaeb_tooltip')}
        >
          <FileCode2 size={14} /> {t('tables.view_header.gaeb_button')}
        </button>
        <input
          type="file"
          accept=".csv"
          ref={fileInputRef as React.RefObject<HTMLInputElement>}
          style={{ display: 'none' }}
          onChange={onImportCSV}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-1 bg-slate-700 hover:bg-slate-600 px-3 py-1 rounded text-sm border border-slate-600"
        >
          <Upload size={16} /> {t('tables.view_header.csv_button')}
        </button>
        <button
          onClick={onAddRow}
          className="flex items-center gap-1 bg-green-600 hover:bg-green-500 px-3 py-1 rounded text-sm font-semibold"
        >
          <Plus size={16} /> {t('tables.view_header.new_button')}
        </button>
      </div>
    </div>
  );
};
