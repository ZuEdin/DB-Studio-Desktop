import i18n from 'i18next';
import React, { useState } from 'react';
import { Field, Relationship, Table } from '../../../types/index';
import { fetchApiData } from '../../../utils/apiImportHelper';
import { generateNextSequenceValue } from '../../../utils/sequenceHelper';
import { executeCascadeDeleteOnTables, parseCsvRowsForTable } from '../utils/tableDataHelpers';

interface UseTableDataOperationsProps {
  table: Table;
  allTables: Table[];
  relationships: Relationship[];
  headers: string[];
  rawData: Record<string, any>[];
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onTableChange: (table: Table) => void;
  updateTable: (table: Table) => void;
  showConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void,
    confirmText?: string,
    confirmClass?: string
  ) => void;
  setShowCascadeDeleteModal: (v: boolean) => void;
  recordForDelete: Record<string, any> | null;
  setRecordForDelete: (row: Record<string, any> | null) => void;
}

export const useTableDataOperations = ({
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
}: UseTableDataOperationsProps) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingReorder, setPendingReorder] = useState<{ srcIdx: number; targetIdx: number } | null>(null);
  const [selectedSortField, setSelectedSortField] = useState<string>('');
  const [reorderMethod, setReorderMethod] = useState<'cascade' | 'swap' | 'only_this'>('cascade');
  const [rememberReorderRule, setRememberReorderRule] = useState(false);

  const executeReorder = (
    srcIdx: number,
    targetIdx: number,
    fieldName: string,
    method: 'cascade' | 'swap' | 'only_this'
  ) => {
    let updatedData = [...rawData];

    if (method === 'cascade') {
      const reordered = [...rawData];
      const [removed] = reordered.splice(srcIdx, 1);
      reordered.splice(targetIdx, 0, removed);
      updatedData = reordered.map((row, idx) => ({ ...row, [fieldName]: idx + 1 }));
    } else if (method === 'swap') {
      const val1 = rawData[srcIdx][fieldName];
      const val2 = rawData[targetIdx][fieldName];
      updatedData[srcIdx] = { ...updatedData[srcIdx], [fieldName]: val2 };
      updatedData[targetIdx] = { ...updatedData[targetIdx], [fieldName]: val1 };
      const [removed] = updatedData.splice(srcIdx, 1);
      updatedData.splice(targetIdx, 0, removed);
    } else {
      const targetVal = rawData[targetIdx][fieldName];
      updatedData[srcIdx] = { ...updatedData[srcIdx], [fieldName]: targetVal };
      const [removed] = updatedData.splice(srcIdx, 1);
      updatedData.splice(targetIdx, 0, removed);
    }

    if (rememberReorderRule) {
      localStorage.setItem(
        `table_reorder_rule_${table.id}`,
        JSON.stringify({ field: fieldName, method })
      );
    }

    onTableChange({ ...table, data: updatedData });
    setPendingReorder(null);
  };

  const handleRowReorder = (srcIdx: number, targetIdx: number) => {
    if (srcIdx === targetIdx) return;

    const savedRuleStr = localStorage.getItem(`table_reorder_rule_${table.id}`);
    if (savedRuleStr) {
      try {
        const rule = JSON.parse(savedRuleStr);
        if (table.fields.some((f) => f.name === rule.field)) {
          executeReorder(srcIdx, targetIdx, rule.field, rule.method);
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }

    const numericFields = table.fields.filter(
      (f) => f.type === 'INTEGER' || f.type === 'DECIMAL' || f.type === 'REAL'
    );
    const candidate =
      numericFields.find((f) => {
        const n = f.name.toLowerCase();
        return (
          n.includes('order') ||
          n.includes('pos') ||
          n.includes('seq') ||
          n.includes('sort') ||
          n.includes('reihenfolge') ||
          n.includes('nr')
        );
      }) || numericFields[0];

    setSelectedSortField(candidate ? candidate.name : '');
    setPendingReorder({ srcIdx, targetIdx });
  };

  const createNewSortOrderField = () => {
    const newField: Field = {
      id: 'f-' + Math.random().toString(36).substring(2, 9),
      name: 'SortOrder',
      type: 'INTEGER',
      allowNull: true,
      defaultValue: '1',
      comment: 'Automatisch generierte Spalte für Zeilenreihenfolge',
    };
    const updatedData = rawData.map((row, idx) => ({ ...row, SortOrder: idx + 1 }));
    onTableChange({ ...table, fields: [...table.fields, newField], data: updatedData });
    setSelectedSortField('SortOrder');
  };

  const updateParamValue = (id: string, newVal: string) => {
    if (!table.apiConfig || !table.apiConfig.queryParams) return;
    const newParams = table.apiConfig.queryParams.map((p) => (p.id === id ? { ...p, value: newVal } : p));
    onTableChange({ ...table, apiConfig: { ...table.apiConfig, queryParams: newParams } });
  };

  const handleDataChange = (rowToUpdate: any, header: string, value: any) => {
    const originalIndex = rawData.indexOf(rowToUpdate);
    if (originalIndex === -1) return;
    const newData = [...rawData];
    newData[originalIndex] = { ...newData[originalIndex], [header]: value };
    onTableChange({ ...table, data: newData });
  };

  const addRow = () => {
    const newRow = headers.reduce((acc, header) => {
      const field = table.fields.find((f) => f.name === header);
      if (field?.sequenceConfig?.enabled) {
        acc[header] = generateNextSequenceValue(field, rawData);
      } else if (field?.isAutoIncrement && field.type === 'INTEGER') {
        const maxVal = rawData.reduce((max, row) => {
          const val = parseInt(row[header], 10);
          return !isNaN(val) && val > max ? val : max;
        }, 0);
        acc[header] = maxVal + 1;
      } else if (field?.defaultValue !== undefined && field?.defaultValue !== null && field?.defaultValue !== '') {
        const defStr = String(field.defaultValue).trim();
        if (field.type === 'BOOLEAN') {
          acc[header] = defStr.toLowerCase() === 'true' || defStr === '1';
        } else if (
          (field.type === 'DATE' ||
            field.type === 'TIME' ||
            field.type === 'DATETIME' ||
            field.type === 'TIMESTAMP') &&
          defStr.toUpperCase() === 'NOW'
        ) {
          acc[header] = new Date().toISOString();
        } else {
          acc[header] = field.defaultValue;
        }
      } else {
        acc[header] = '';
      }
      return acc;
    }, {} as Record<string, any>);

    onTableChange({ ...table, data: [...rawData, newRow] });
  };

  const deleteRow = (rowToDelete: any) => {
    const rels = relationships.filter((r) => r.fromTableId === table.id);
    if (rels.length > 0) {
      setRecordForDelete(rowToDelete);
      setShowCascadeDeleteModal(true);
      return;
    }

    showConfirmation(i18n.t('dialogText.confirm.deleteRow'), i18n.t('dialogText.confirm.deleteRowPrompt'), () => {
      onTableChange({ ...table, data: rawData.filter((r) => r !== rowToDelete) });
    });
  };

  const handleCascadeDeleteConfirm = (mode: 'cascade' | 'set_null' | 'restrict') => {
    if (!recordForDelete) return;
    const res = executeCascadeDeleteOnTables(
      table,
      allTables,
      relationships,
      rawData,
      recordForDelete,
      mode,
      updateTable,
      onTableChange
    );

    setShowCascadeDeleteModal(false);
    setRecordForDelete(null);

    if (res.blocked) {
      alert(i18n.t('dialogText.confirm.restricted'));
      return;
    }
    if (res.childRowsAffected > 0) {
      alert(
        mode === 'cascade'
          ? i18n.t('dialogText.confirm.cascade', { rows: res.childRowsAffected, tables: res.childTablesUpdated })
          : i18n.t('dialogText.confirm.clearKeys', { rows: res.childRowsAffected, tables: res.childTablesUpdated })
      );
    } else {
      alert(i18n.t('dialogText.confirm.recordDeleted'));
    }
  };

  const handleApiRefresh = async () => {
    if (!table.apiConfig) return;
    setIsRefreshing(true);
    const result = await fetchApiData(
      table.apiConfig.url,
      table.apiConfig.method,
      table.apiConfig.headers,
      table.apiConfig.queryParams
    );
    if (result.error) {
      alert('Fehler beim Aktualisieren: ' + result.error);
    } else {
      onTableChange({ ...table, data: result.data });
    }
    setIsRefreshing(false);
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;
      const newRows = parseCsvRowsForTable(text, table, rawData);
      if (newRows.length > 0) {
        onTableChange({ ...table, data: [...rawData, ...newRows] });
        alert(`${newRows.length} Zeilen erfolgreich importiert.`);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return {
    isRefreshing,
    pendingReorder,
    setPendingReorder,
    selectedSortField,
    setSelectedSortField,
    reorderMethod,
    setReorderMethod,
    rememberReorderRule,
    setRememberReorderRule,
    executeReorder,
    handleRowReorder,
    createNewSortOrderField,
    updateParamValue,
    handleDataChange,
    addRow,
    deleteRow,
    handleCascadeDeleteConfirm,
    handleApiRefresh,
    handleImportCSV,
  };
};
