import i18n from 'i18next';
import { useEffect } from 'react';
import { Relationship, Table } from '../../../types/index';

interface UseTableFormActionsProps {
  formActionTrigger?: { action: string; timestamp: number } | null;
  table: Table;
  headers: string[];
  rawData: Record<string, any>[];
  relationships: Relationship[];
  activeColumn: string | null;
  selectedRowIndex: number | null;
  sortColumn: string | null;
  addRow: () => void;
  deleteRow: (row: any) => void;
  setFilter: (col: string, val: string) => void;
  clearFilters: () => void;
  setShowFilters: React.Dispatch<React.SetStateAction<boolean>>;
  setSort: (col: string, dir: 'asc' | 'desc') => void;
  clearSort: () => void;
  handleApiRefresh: () => void;
  onTableChange: (table: Table) => void;
  setRecordForDelete: (row: Record<string, any> | null) => void;
  setShowCascadeDeleteModal: (v: boolean) => void;
  setShowAdvancedFilterModal: (v: boolean) => void;
}

export const useTableFormActions = ({
  formActionTrigger,
  table,
  headers,
  rawData,
  relationships,
  activeColumn,
  selectedRowIndex,
  sortColumn,
  addRow,
  deleteRow,
  setFilter,
  clearFilters,
  setShowFilters,
  setSort,
  clearSort,
  handleApiRefresh,
  onTableChange,
  setRecordForDelete,
  setShowCascadeDeleteModal,
  setShowAdvancedFilterModal,
}: UseTableFormActionsProps) => {
  useEffect(() => {
    if (!formActionTrigger) return;
    const { action } = formActionTrigger;
    switch (action) {
      case 'form_new_record':
        addRow();
        break;
      case 'form_delete_record': {
        const targetRow =
          selectedRowIndex !== null && rawData[selectedRowIndex]
            ? rawData[selectedRowIndex]
            : rawData[rawData.length - 1];
        if (targetRow) {
          const rels = relationships.filter((r) => r.fromTableId === table.id);
          if (rels.length > 0) {
            setRecordForDelete(targetRow);
            setShowCascadeDeleteModal(true);
          } else {
            deleteRow(targetRow);
          }
        } else {
          alert(i18n.t('dialogText.confirm.noRecord'));
        }
        break;
      }
      case 'form_delete_cascade': {
        const targetRow =
          selectedRowIndex !== null && rawData[selectedRowIndex]
            ? rawData[selectedRowIndex]
            : rawData[rawData.length - 1];
        if (targetRow) {
          setRecordForDelete(targetRow);
          setShowCascadeDeleteModal(true);
        } else {
          alert(i18n.t('dialogText.confirm.noSelection'));
        }
        break;
      }
      case 'form_filter_selection': {
        if (activeColumn && selectedRowIndex !== null && rawData[selectedRowIndex]) {
          setFilter(activeColumn, String(rawData[selectedRowIndex][activeColumn] ?? ''));
        } else if (activeColumn && rawData.length > 0) {
          const cellVal = String(rawData[0][activeColumn] ?? '');
          if (cellVal) setFilter(activeColumn, cellVal);
          else alert(`Klicken Sie auf eine konkrete Zelle in Spalte "${activeColumn}", um nach deren Inhalt zu filtern.`);
        } else {
          alert('Bitte klicken Sie in der Tabelle auf eine Zelle, um nach diesem Wert zu filtern ("Filter nach Auswahl").');
        }
        break;
      }
      case 'form_filter_advanced':
        setShowAdvancedFilterModal(true);
        break;
      case 'form_toggle_filter':
        setShowFilters((prev) => !prev);
        break;
      case 'form_sort_asc': {
        const targetCol = activeColumn || sortColumn || headers[0];
        if (targetCol) setSort(targetCol, 'asc');
        break;
      }
      case 'form_sort_desc': {
        const targetCol = activeColumn || sortColumn || headers[0];
        if (targetCol) setSort(targetCol, 'desc');
        break;
      }
      case 'form_clear_sort':
        clearSort();
        break;
      case 'form_refresh':
        clearFilters();
        if (table.apiConfig) handleApiRefresh();
        break;
      case 'form_save_record':
        onTableChange({ ...table });
        break;
      default:
        break;
    }
  }, [formActionTrigger]);
};
