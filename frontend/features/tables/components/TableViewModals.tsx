import React from 'react';
import { Relationship, Table } from '../../../types/index';
import { RecordDetailModal } from '../../../components/modals/RecordDetailModal';
import { AdvancedFilterModal } from './AdvancedFilterModal';
import { CascadeDeleteModal } from './CascadeDeleteModal';
import { GaebDatanormImportModal } from './GaebDatanormImportModal';
import { ValidationRulesModal } from './ValidationRulesModal';
import { RowReorderModal } from './RowReorderModal';

interface TableViewModalsProps {
  table: Table;
  allTables: Table[];
  relationships: Relationship[];
  rawDataLength: number;
  filteredDataLength: number;
  detailView: { targetTableId: string; recordId: any } | null;
  setDetailView: (v: { targetTableId: string; recordId: any } | null) => void;
  showAdvancedFilterModal: boolean;
  setShowAdvancedFilterModal: (v: boolean) => void;
  advancedRules: any[];
  setAdvancedRules: (r: any[]) => void;
  matchMode: 'AND' | 'OR';
  setMatchMode: (m: 'AND' | 'OR') => void;
  showCascadeDeleteModal: boolean;
  setShowCascadeDeleteModal: (v: boolean) => void;
  recordForDelete: Record<string, any> | null;
  setRecordForDelete: (r: Record<string, any> | null) => void;
  showImportBridgeModal: boolean;
  setShowImportBridgeModal: (v: boolean) => void;
  showValidationRulesModal: boolean;
  setShowValidationRulesModal: (v: boolean) => void;
  pendingReorder: { srcIdx: number; targetIdx: number } | null;
  setPendingReorder: (v: { srcIdx: number; targetIdx: number } | null) => void;
  selectedSortField: string;
  setSelectedSortField: (v: string) => void;
  reorderMethod: 'cascade' | 'swap' | 'only_this';
  setReorderMethod: (v: 'cascade' | 'swap' | 'only_this') => void;
  rememberReorderRule: boolean;
  setRememberReorderRule: (v: boolean) => void;
  onCreateSortOrderField: () => void;
  onExecuteReorder: (srcIdx: number, targetIdx: number, fieldName: string, method: 'cascade' | 'swap' | 'only_this') => void;
  onCascadeDeleteConfirm: (mode: 'cascade' | 'set_null' | 'restrict') => void;
  onTableChange: (table: Table) => void;
}

export const TableViewModals: React.FC<TableViewModalsProps> = ({
  table,
  allTables,
  relationships,
  rawDataLength,
  filteredDataLength,
  detailView,
  setDetailView,
  showAdvancedFilterModal,
  setShowAdvancedFilterModal,
  advancedRules,
  setAdvancedRules,
  matchMode,
  setMatchMode,
  showCascadeDeleteModal,
  setShowCascadeDeleteModal,
  recordForDelete,
  setRecordForDelete,
  showImportBridgeModal,
  setShowImportBridgeModal,
  showValidationRulesModal,
  setShowValidationRulesModal,
  pendingReorder,
  setPendingReorder,
  selectedSortField,
  setSelectedSortField,
  reorderMethod,
  setReorderMethod,
  rememberReorderRule,
  setRememberReorderRule,
  onCreateSortOrderField,
  onExecuteReorder,
  onCascadeDeleteConfirm,
  onTableChange,
}) => {
  const targetTable = detailView ? allTables.find((t) => t.id === detailView.targetTableId) : null;

  return (
    <>
      {detailView && targetTable && (
        <RecordDetailModal table={targetTable} recordId={detailView.recordId} onClose={() => setDetailView(null)} />
      )}

      {pendingReorder && (
        <RowReorderModal
          table={table}
          pendingReorder={pendingReorder}
          selectedSortField={selectedSortField}
          setSelectedSortField={setSelectedSortField}
          reorderMethod={reorderMethod}
          setReorderMethod={setReorderMethod}
          rememberReorderRule={rememberReorderRule}
          setRememberReorderRule={setRememberReorderRule}
          onCreateSortOrderField={onCreateSortOrderField}
          onExecuteReorder={onExecuteReorder}
          onCancel={() => setPendingReorder(null)}
        />
      )}

      {showAdvancedFilterModal && (
        <AdvancedFilterModal
          fields={table.fields}
          totalRecordsCount={rawDataLength}
          filteredRecordsCount={filteredDataLength}
          rules={advancedRules}
          matchMode={matchMode}
          onApply={(rules, mode) => {
            setAdvancedRules(rules);
            setMatchMode(mode);
            setShowAdvancedFilterModal(false);
          }}
          onClose={() => setShowAdvancedFilterModal(false)}
          onReset={() => {
            setAdvancedRules([]);
            setMatchMode('AND');
          }}
        />
      )}

      {showCascadeDeleteModal && recordForDelete && (
        <CascadeDeleteModal
          parentTable={table}
          recordToDelete={recordForDelete}
          allTables={allTables}
          relationships={relationships}
          onConfirmDelete={onCascadeDeleteConfirm}
          onClose={() => {
            setShowCascadeDeleteModal(false);
            setRecordForDelete(null);
          }}
        />
      )}

      {showImportBridgeModal && (
        <GaebDatanormImportModal
          isOpen={showImportBridgeModal}
          onClose={() => setShowImportBridgeModal(false)}
          currentTable={table}
          onImportAsNewTable={(newTable) => onTableChange(newTable)}
          onAppendToCurrentTable={(rows) => onTableChange({ ...table, data: [...(table.data || []), ...rows] })}
        />
      )}

      {showValidationRulesModal && (
        <ValidationRulesModal
          isOpen={showValidationRulesModal}
          onClose={() => setShowValidationRulesModal(false)}
          table={table}
          onUpdateRules={(rules) => onTableChange({ ...table, validationRules: rules })}
        />
      )}
    </>
  );
};
