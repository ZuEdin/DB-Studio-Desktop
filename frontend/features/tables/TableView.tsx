import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical, Loader2, Trash2 } from 'lucide-react';
import { Relationship, Table } from '../../types/index';
import { VirtualTable } from '../../components/VirtualTable';
import { useDataFilter } from '../../hooks/useDataFilter';
import { KanbanBoard } from './components/KanbanBoard';
import { DataCellRenderer } from './components/DataCellRenderer';
import { TableViewHeader } from './components/TableViewHeader';
import { TableViewFilterBars } from './components/TableViewFilterBars';
import { TableViewModals } from './components/TableViewModals';
import { useTableDataOperations } from './hooks/useTableDataOperations';
import { useTableFormActions } from './hooks/useTableFormActions';
import { computeRowValues } from './utils/tableCellFormatters';
import { validateTableRecord } from './utils/validationEngine';
import { useProjectStore } from '../../stores/useProjectStore';
import { DbConnectionProfile, listDbConnections, onlineDbQuery, sqliteSearchProjectPage } from '../../services/nativeDbService';
import { excelExportTableToXlsx, exportNativeVectorPdf } from '../../services/localOpsService';
import { isTauriRuntime } from '../../services/tauriIpc';
import { useUIStore } from '../../stores/useUIStore';

interface TableViewProps {
  table: Table;
  allTables: Table[];
  relationships: Relationship[];
  onTableChange: (table: Table) => void;
  showConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void,
    confirmText?: string,
    confirmClass?: string
  ) => void;
  formActionTrigger?: { action: string; timestamp: number } | null;
}

export const TableView: React.FC<TableViewProps> = ({
  table,
  allTables,
  relationships,
  onTableChange,
  showConfirmation,
  formActionTrigger,
}) => {
  const { t } = useTranslation();
  const headers = table.fields.map((field) => field.name);
  const headerTooltips = table.fields.reduce((acc, field) => {
    if (field.comment) acc[field.name] = field.comment;
    return acc;
  }, {} as Record<string, string>);
  const rawData = table.data || [];

  const { updateTable, backendConfig, projectId } = useProjectStore();
  const addToast = useUIStore((s) => s.addToast);
  const [liveProfile, setLiveProfile] = useState<DbConnectionProfile | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [rustSearchQuery, setRustSearchQuery] = useState('');
  const [rustPagedRows, setRustPagedRows] = useState<Record<string, any>[] | null>(null);
  const [rustTotalCount, setRustTotalCount] = useState<number | null>(null);
  const [rustPageOffset, setRustPageOffset] = useState(0);
  const [rustBusy, setRustBusy] = useState(false);

  const searchVersion = useRef(0);
  useEffect(() => {
    searchVersion.current++;
    setRustPagedRows(null);
    setRustTotalCount(null);
    setRustPageOffset(0);
    setRustBusy(false);
  }, [projectId, table.id]);

  const runRustSqliteSearch = async (queryText: string, nextOffset = 0) => {
    if (!isTauriRuntime() || !projectId) return;
    const version = ++searchVersion.current;
    setRustBusy(true);
    try {
      const res = await sqliteSearchProjectPage(projectId, table.name, {
        searchQuery: queryText,
        limit: 200,
        offset: nextOffset,
      });
      if (version !== searchVersion.current) return;
      setRustPagedRows(res.rows);
      setRustTotalCount(res.totalCount);
      setRustPageOffset(nextOffset);
    } catch (err: any) {
      addToast(`Rust-SQLite Suche: ${err?.message || err}`, 'warning');
    } finally {
      if (version === searchVersion.current) setRustBusy(false);
    }
  };

  const handleRustExcelExport = async () => {
    if (!isTauriRuntime()) return;
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const target = await save({
        defaultPath: `${table.name}.xlsx`,
        filters: [{ name: 'Excel', extensions: ['xlsx'] }],
      });
      if (!target) return;
      const matrix = (rustPagedRows || rawData).map((r) => headers.map((h) => r[h] ?? null));
      const res = await excelExportTableToXlsx(target, table.name, headers, matrix);
      addToast(res.message, 'success');
    } catch (err: any) {
      addToast(`Excel-Export Fehler: ${err?.message || err}`, 'error');
    }
  };

  const handleRustVectorPdfExport = async () => {
    if (!isTauriRuntime()) return;
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const target = await save({
        defaultPath: `${table.name}.pdf`,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (!target) return;
      const matrix = (rustPagedRows || rawData).map((r) => headers.map((h) => r[h] ?? null));
      await exportNativeVectorPdf(table.name, headers, matrix, target);
      addToast(`Vektor-PDF gespeichert: ${target}`, 'success');
    } catch (err: any) {
      addToast(`PDF-Export Fehler: ${err?.message || err}`, 'error');
    }
  };

  const refreshLiveOnlineData = React.useCallback(async () => {
    if (!isTauriRuntime() || !backendConfig?.onlineLiveMode || !backendConfig?.onlineConnectionId) {
      setLiveProfile(null);
      return;
    }
    setLiveLoading(true);
    try {
      const profiles = await listDbConnections();
      const found = profiles.find((p) => p.id === backendConfig.onlineConnectionId) || null;
      setLiveProfile(found);
      if (!found) return;
      const selectSql =
        found.engine === 'mssql'
          ? `SELECT TOP 500 * FROM [${table.name.replace(/\]/g, ']]')}]`
          : found.engine === 'mysql'
          ? `SELECT * FROM \`${table.name.replace(/`/g, '``')}\` LIMIT 500`
          : `SELECT * FROM "${table.name.replace(/"/g, '""')}" LIMIT 500`;
      const qres = await onlineDbQuery(found, selectSql, false);
      onTableChange({ ...table, data: qres.rows });
    } catch (err: any) {
      addToast(t('tables.view.live_load_failed', { table: table.name, error: err?.message || err }), 'error');
    } finally {
      setLiveLoading(false);
    }
  }, [addToast, backendConfig?.onlineConnectionId, backendConfig?.onlineLiveMode, table.id, table.name]);

  useEffect(() => {
    void refreshLiveOnlineData();
  }, [refreshLiveOnlineData]);

  const {
    filteredData,
    filters,
    setFilter,
    clearFilters,
    showFilters,
    setShowFilters,
    columnStats,
    sortColumn,
    sortDirection,
    handleSort,
    setSort,
    clearSort,
    advancedRules,
    setAdvancedRules,
    matchMode,
    setMatchMode,
  } = useDataFilter(rustPagedRows ?? rawData, table.fields);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showParams, setShowParams] = useState(false);
  const [detailView, setDetailView] = useState<{ targetTableId: string; recordId: any } | null>(null);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);
  const [selectedRowIndex] = useState<number | null>(null);

  const [showAdvancedFilterModal, setShowAdvancedFilterModal] = useState(false);
  const [showCascadeDeleteModal, setShowCascadeDeleteModal] = useState(false);
  const [showImportBridgeModal, setShowImportBridgeModal] = useState(false);
  const [showValidationRulesModal, setShowValidationRulesModal] = useState(false);
  const [recordForDelete, setRecordForDelete] = useState<Record<string, any> | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

  const ops = useTableDataOperations({
    table,
    allTables,
    relationships,
    headers,
    rawData,
    fileInputRef,
    onTableChange,
    updateTable,
    showConfirmation,
    setShowCascadeDeleteModal,
    recordForDelete,
    setRecordForDelete,
  });

  const queryParams = table.apiConfig?.queryParams || [];

  useEffect(() => {
    if (table.apiConfig?.refreshOnLoad) {
      ops.handleApiRefresh();
    }
  }, [table.id]);

  useEffect(() => {
    const handleToggleFilters = () => setShowFilters((prev) => !prev);
    window.addEventListener('toggle-table-filters', handleToggleFilters);
    return () => window.removeEventListener('toggle-table-filters', handleToggleFilters);
  }, [setShowFilters]);

  useTableFormActions({
    formActionTrigger,
    table,
    headers,
    rawData,
    relationships,
    activeColumn,
    selectedRowIndex,
    sortColumn,
    addRow: ops.addRow,
    deleteRow: ops.deleteRow,
    setFilter,
    clearFilters,
    setShowFilters,
    setSort,
    clearSort,
    handleApiRefresh: ops.handleApiRefresh,
    onTableChange,
    setRecordForDelete,
    setShowCascadeDeleteModal,
    setShowAdvancedFilterModal,
  });

  const renderRow = (row: any, rowIndex: number) => {
    const computedRow = computeRowValues(row, table.fields);
    const rowValidationErrors = validateTableRecord(computedRow, table);

    return (
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const srcIdxStr = e.dataTransfer.getData('text/row-index');
          if (srcIdxStr) {
            const srcIdx = parseInt(srcIdxStr, 10);
            if (!isNaN(srcIdx)) ops.handleRowReorder(srcIdx, rowIndex);
          }
        }}
        className="flex border-b border-slate-100 hover:bg-sky-50/70 group h-full items-center text-sm text-slate-700 transition-colors"
      >
        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('text/row-index', String(rowIndex));
            e.dataTransfer.effectAllowed = 'move';
          }}
          className="w-8 shrink-0 flex items-center justify-center cursor-grab active:cursor-grabbing text-slate-400 hover:text-indigo-600 border-r border-slate-100 h-full bg-slate-50/50"
          title={t('tables.view.reorder_row_tooltip')}
        >
          <GripVertical size={14} />
        </div>

        {headers.map((header, colIdx) => {
          const field = table.fields.find((f) => f.name === header);
          if (!field) return null;
          const rel = relationships.find((r) => r.fromTableId === table.id && r.fromFieldId === field.id);
          return (
            <DataCellRenderer
              key={`${rowIndex}-${header}-${colIdx}`}
              field={field}
              row={row}
              computedRow={computedRow}
              rowIndex={rowIndex}
              colIndex={colIdx}
              relationship={rel}
              validationErrors={rowValidationErrors}
              onDataChange={ops.handleDataChange}
              onOpenDetailView={(targetTableId, recordId) => setDetailView({ targetTableId, recordId })}
              onFocus={(hdr) => setActiveColumn(hdr)}
            />
          );
        })}

        <div className="w-10 shrink-0 flex justify-center">
          <button
            onClick={() => ops.deleteRow(row)}
            className="text-slate-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
            title={t('tables.view.delete_row_tooltip')}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-8 bg-slate-50 h-full overflow-hidden flex flex-col">
      <div className="max-w-full mx-auto bg-white shadow-lg border border-slate-200 rounded-lg overflow-hidden flex flex-col h-full w-full">
        {liveProfile && (
          <div className="px-4 py-1.5 bg-emerald-950 text-emerald-100 text-xs flex items-center justify-between gap-2 border-b border-emerald-800 shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-semibold">
                LIVE ONLINE: {liveProfile.name} ({liveProfile.engine.toUpperCase()} · {liveProfile.host}/{liveProfile.database})
              </span>
              {liveProfile.readOnly && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-800/80 text-emerald-200 text-[10px] font-bold">
                  {t('tables.view.read_only')}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void refreshLiveOnlineData()}
              disabled={liveLoading}
              className="px-2.5 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
            >
              {liveLoading ? t('tables.view.loading') : t('tables.view.refresh_live')}
            </button>
          </div>
        )}
        <TableViewHeader
          table={table}
          viewMode={viewMode}
          setViewMode={setViewMode}
          advancedRulesCount={advancedRules.length}
          filtersCount={Object.keys(filters).length}
          matchMode={matchMode}
          sortColumn={sortColumn}
          sortDirection={sortDirection}
          queryParamsCount={queryParams.length}
          showParams={showParams}
          setShowParams={setShowParams}
          isRefreshing={ops.isRefreshing}
          fileInputRef={fileInputRef}
          onOpenAdvancedFilter={() => setShowAdvancedFilterModal(true)}
          onResetAdvancedRules={() => setAdvancedRules([])}
          onClearSort={clearSort}
          onApiRefresh={ops.handleApiRefresh}
          onOpenValidationRules={() => setShowValidationRulesModal(true)}
          onOpenImportBridge={() => setShowImportBridgeModal(true)}
          onImportCSV={ops.handleImportCSV}
          onAddRow={ops.addRow}
        />

        <TableViewFilterBars
          table={table}
          headers={headers}
          viewMode={viewMode}
          showParams={showParams}
          queryParams={queryParams}
          onUpdateParamValue={ops.updateParamValue}
          showFilters={showFilters}
          filters={filters}
          columnStats={columnStats}
          onSetFilter={setFilter}
          onClearFilters={clearFilters}
        />

        {isTauriRuntime() && (
          <div className="px-4 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={rustSearchQuery}
                onChange={(e) => setRustSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void runRustSqliteSearch(rustSearchQuery, 0);
                  }
                }}
                placeholder="Rust/SQLite Volltextsuche (Enter)..."
                className="px-2 py-1 rounded border border-slate-300 bg-white text-xs w-56"
              />
              <button
                type="button"
                onClick={() => void runRustSqliteSearch(rustSearchQuery, 0)}
                disabled={rustBusy}
                className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-800 text-white font-semibold cursor-pointer"
              >
                {rustBusy ? t('sharedBtns.search') : t('sharedBtns.sqliteSearch')}
              </button>
              {rustPagedRows !== null && (
                <>
                  <span className="text-slate-600 font-mono">
                    Treffer: {rustTotalCount ?? rustPagedRows.length} (Seite {Math.floor(rustPageOffset / 200) + 1})
                  </span>
                  {rustPageOffset > 0 && (
                    <button
                      type="button"
                      onClick={() => void runRustSqliteSearch(rustSearchQuery, Math.max(0, rustPageOffset - 200))}
                      className="px-2 py-0.5 rounded bg-white border border-slate-300 cursor-pointer"
                    >
                      {t('sharedBtns.back')}
                    </button>
                  )}
                  {rustTotalCount !== null && rustPageOffset + 200 < rustTotalCount && (
                    <button
                      type="button"
                      onClick={() => void runRustSqliteSearch(rustSearchQuery, rustPageOffset + 200)}
                      className="px-2 py-0.5 rounded bg-white border border-slate-300 cursor-pointer"
                    >
                      {t('sharedBtns.next')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setRustPagedRows(null);
                      setRustTotalCount(null);
                      setRustSearchQuery('');
                    }}
                    className="px-2 py-0.5 rounded text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    {t('ribbonButtons.reset')}
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRustExcelExport()}
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => void handleRustVectorPdfExport()}
                className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                {t('sharedBtns.vectorPdf')}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden flex-1 relative bg-slate-50">
          {ops.isRefreshing && (
            <div className="absolute inset-0 bg-white/50 z-20 flex items-center justify-center backdrop-blur-sm">
              <div className="bg-white p-4 rounded shadow-lg flex items-center gap-3 border border-slate-200">
                <Loader2 className="animate-spin text-blue-600" size={24} />
                <span className="text-sm font-semibold text-slate-700">{t('tables.view.loading_live_data')}</span>
              </div>
            </div>
          )}

          {viewMode === 'kanban' ? (
            <KanbanBoard table={table} onUpdateRow={ops.handleDataChange} />
          ) : headers.length > 0 ? (
            <VirtualTable
              data={filteredData}
              headers={headers}
              headerTooltips={headerTooltips}
              renderRow={renderRow}
              rowHeight={35}
              enableRowReorder={true}
              sortColumn={sortColumn}
              sortDirection={sortDirection}
              onSort={handleSort}
              activeColumn={activeColumn}
              onSelectColumn={setActiveColumn}
            />
          ) : (
            <div className="p-6 text-center text-slate-500">
              <p>{t('tables.view.no_data_in_table', { name: table.name })}</p>
            </div>
          )}
        </div>

        <div className="bg-slate-50 border-t border-slate-200 p-2 text-xs text-slate-500 text-right flex justify-between shrink-0">
          <span>
            {Object.keys(filters).length > 0
              ? t('tables.view.filtered_count', { filtered: filteredData.length, total: rawData.length })
              : t('tables.view.total_count', { total: rawData.length })}
          </span>
          <span>{table.apiConfig?.refreshOnLoad ? t('tables.view.live_api') : t('tables.view.local')}</span>
        </div>
      </div>

      <TableViewModals
        table={table}
        allTables={allTables}
        relationships={relationships}
        rawDataLength={rawData.length}
        filteredDataLength={filteredData.length}
        detailView={detailView}
        setDetailView={setDetailView}
        showAdvancedFilterModal={showAdvancedFilterModal}
        setShowAdvancedFilterModal={setShowAdvancedFilterModal}
        advancedRules={advancedRules}
        setAdvancedRules={setAdvancedRules}
        matchMode={matchMode}
        setMatchMode={setMatchMode}
        showCascadeDeleteModal={showCascadeDeleteModal}
        setShowCascadeDeleteModal={setShowCascadeDeleteModal}
        recordForDelete={recordForDelete}
        setRecordForDelete={setRecordForDelete}
        showImportBridgeModal={showImportBridgeModal}
        setShowImportBridgeModal={setShowImportBridgeModal}
        showValidationRulesModal={showValidationRulesModal}
        setShowValidationRulesModal={setShowValidationRulesModal}
        pendingReorder={ops.pendingReorder}
        setPendingReorder={ops.setPendingReorder}
        selectedSortField={ops.selectedSortField}
        setSelectedSortField={ops.setSelectedSortField}
        reorderMethod={ops.reorderMethod}
        setReorderMethod={ops.setReorderMethod}
        rememberReorderRule={ops.rememberReorderRule}
        setRememberReorderRule={ops.setRememberReorderRule}
        onCreateSortOrderField={ops.createNewSortOrderField}
        onExecuteReorder={ops.executeReorder}
        onCascadeDeleteConfirm={ops.handleCascadeDeleteConfirm}
        onTableChange={onTableChange}
      />
    </div>
  );
};
