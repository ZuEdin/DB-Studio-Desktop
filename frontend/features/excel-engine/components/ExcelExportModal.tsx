import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Table, Query, Relationship } from '../../../types';
import { ExcelExportOptions, ExcelExportFormat, ExcelTheme } from '../types';
import { ExcelExportEngine } from '../services/excelExportEngine';
import { X, FileSpreadsheet, Download, Check, Settings2, Table as TableIcon, Layers, FileCode, CheckSquare, Square } from 'lucide-react';

interface ExcelExportModalProps {
  tables: Table[];
  queries: Query[];
  relationships?: Relationship[];
  initialSelectedTableId?: string;
  onClose: () => void;
  onAddToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ExcelExportModal: React.FC<ExcelExportModalProps> = ({
  tables,
  queries,
  relationships = [],
  initialSelectedTableId,
  onClose,
  onAddToast
}) => {
  const { t } = useTranslation();
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>(
    initialSelectedTableId ? [initialSelectedTableId] : tables.map(t => t.id)
  );
  const [selectedQueryIds, setSelectedQueryIds] = useState<string[]>([]);
  const [format, setFormat] = useState<ExcelExportFormat>('xlsx');
  const [theme, setTheme] = useState<ExcelTheme>('corporate_blue');
  const [includeTotalsRow, setIncludeTotalsRow] = useState(true);
  const [autoFitColumns, setAutoFitColumns] = useState(true);
  const [freezeHeaderRow, setFreezeHeaderRow] = useState(true);
  const [includeSchemaSheet, setIncludeSchemaSheet] = useState(false);
  const [fileName, setFileName] = useState('');

  const toggleTable = (id: string) => {
    if (selectedTableIds.includes(id)) {
      setSelectedTableIds(selectedTableIds.filter(tId => tId !== id));
    } else {
      setSelectedTableIds([...selectedTableIds, id]);
    }
  };

  const selectAllTables = () => {
    if (selectedTableIds.length === tables.length) {
      setSelectedTableIds([]);
    } else {
      setSelectedTableIds(tables.map(t => t.id));
    }
  };

  const handleExport = () => {
    if (selectedTableIds.length === 0 && selectedQueryIds.length === 0) {
      onAddToast(t('small_mod.excel_export.select_one_warning'), 'warning');
      return;
    }

    try {
      const options: ExcelExportOptions = {
        format,
        theme,
        includeTotalsRow,
        autoFitColumns,
        freezeHeaderRow,
        includeLookupRelations: false,
        includeSchemaSheet,
        selectedTableIds,
        selectedQueryIds,
        fileName: fileName.trim() || undefined
      };

      ExcelExportEngine.exportToWorkbook(tables, queries, relationships, options);
      onAddToast(t('small_mod.excel_export.success_toast', { format: format.toUpperCase() }), 'success');
      onClose();
    } catch (err: any) {
      onAddToast(t('small_mod.excel_export.error_toast', { message: err.message }), 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
                {t('small_mod.excel_export.title')}
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800">
                  {t('small_mod.excel_export.badge')}
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                {t('small_mod.excel_export.subtitle')}
              </p>
            </div>
          </div>
          <button title={t('tables.common.close')}
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* 1. Format & Filename */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('small_mod.excel_export.format_label')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'xlsx', label: 'Excel (.xlsx)', icon: <FileSpreadsheet size={13} /> },
                  { id: 'csv', label: 'CSV (.csv)', icon: <FileCode size={13} /> },
                  { id: 'json', label: 'JSON (.json)', icon: <FileCode size={13} /> }
                ].map(fmt => (
                  <button
                    key={fmt.id}
                    onClick={() => setFormat(fmt.id as any)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium border transition-all ${
                      format === fmt.id
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-500 font-semibold shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {fmt.icon}
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('small_mod.excel_export.filename_label')}
              </label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder={t('small_mod.excel_export.filename_placeholder')}
                className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          {/* 2. Table & Sheet Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <TableIcon size={14} className="text-emerald-600" />
                {t('small_mod.excel_export.tables_heading', { selected: selectedTableIds.length, total: tables.length })}
              </label>
              <button
                onClick={selectAllTables}
                className="text-xs text-indigo-600 hover:underline font-medium"
              >
                {selectedTableIds.length === tables.length ? t('small_mod.excel_export.deselect_all') : t('small_mod.excel_export.select_all')}
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-800/40 divide-y divide-slate-200/60 dark:divide-slate-700/60">
              {tables.map(table => {
                const isSelected = selectedTableIds.includes(table.id);
                return (
                  <div
                    key={table.id}
                    onClick={() => toggleTable(table.id)}
                    className="flex items-center justify-between p-2 hover:bg-white dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      {isSelected ? (
                        <CheckSquare size={16} className="text-emerald-600" />
                      ) : (
                        <Square size={16} className="text-slate-400" />
                      )}
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {table.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {t('small_mod.excel_export.table_meta', { rows: table.data?.length || 0, cols: table.fields?.length || 0 })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Formatting & Formula Options */}
          <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Settings2 size={14} className="text-indigo-600" />
              {t('small_mod.excel_export.options_heading')}
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTotalsRow}
                  onChange={(e) => setIncludeTotalsRow(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <div>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                    {t('small_mod.excel_export.totals_row_label')}
                  </span>
                  <span className="text-[10px] text-slate-500">{t('small_mod.excel_export.totals_row_desc')}</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoFitColumns}
                  onChange={(e) => setAutoFitColumns(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <div>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                    {t('small_mod.excel_export.autofit_label')}
                  </span>
                  <span className="text-[10px] text-slate-500">{t('small_mod.excel_export.autofit_desc')}</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={freezeHeaderRow}
                  onChange={(e) => setFreezeHeaderRow(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <div>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                    {t('small_mod.excel_export.freeze_header_label')}
                  </span>
                  <span className="text-[10px] text-slate-500">{t('small_mod.excel_export.freeze_header_desc')}</span>
                </div>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSchemaSheet}
                  onChange={(e) => setIncludeSchemaSheet(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
                <div>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                    {t('small_mod.excel_export.schema_sheet_label')}
                  </span>
                  <span className="text-[10px] text-slate-500">{t('small_mod.excel_export.schema_sheet_desc')}</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
          <span className="text-xs text-slate-500">
            {t('small_mod.excel_export.selected_count', { count: selectedTableIds.length })}
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              {t('small_mod.excel_export.cancel_btn')}
            </button>
            <button
              onClick={handleExport}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm transition-all"
            >
              <Download size={14} />
              {t('small_mod.excel_export.export_btn', { format: format.toUpperCase() })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
