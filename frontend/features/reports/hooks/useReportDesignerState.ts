import { useEffect, useMemo, useState } from 'react';
import { Field, GroupLevel, Query, QueryParameter, Relationship, Report, ReportColumn, ReportSummary, Table } from '../../../types/index';
import { executeSelectQuery, extractQueryParameters } from '../../queries/utils/queryExecution';
import { useProjectStore } from '../../../stores/useProjectStore';

interface UseReportDesignerStateProps {
  report: Report;
  tables: Table[];
  queries: Query[];
  relationships: Relationship[];
  onReportChange: (report: Report) => void;
}

export const useReportDesignerState = ({
  report,
  tables,
  queries,
  relationships,
  onReportChange,
}: UseReportDesignerStateProps) => {
  const [columns, setColumns] = useState<ReportColumn[]>([]);
  const [sourceFields, setSourceFields] = useState<Field[]>([]);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [parameterValues, setParameterValues] = useState<Record<string, any>>({});

  const sourceQuery = useMemo(
    () => (report.sourceType === 'query' ? queries.find((q) => q.id === report.sourceId) : undefined),
    [report.sourceType, report.sourceId, queries]
  );

  const requiredParameters = useMemo<QueryParameter[]>(() => {
    if (!sourceQuery || (sourceQuery.type !== 'SELECT' && sourceQuery.type !== 'CROSSTAB')) return [];
    const byName = new Map<string, QueryParameter>();
    for (const p of sourceQuery.parameters ?? []) {
      byName.set(p.name.replace(/^\[|\]$/g, '').toLowerCase(), p);
    }
    for (const raw of extractQueryParameters(sourceQuery)) {
      const clean = raw.replace(/^\[|\]$/g, '');
      if (!byName.has(clean.toLowerCase())) {
        byName.set(clean.toLowerCase(), { id: raw, name: raw, type: 'STRING', required: true });
      }
    }
    return Array.from(byName.values());
  }, [sourceQuery]);

  useEffect(() => {
    let fields: Field[] = [];
    let data: any[] = [];

    if (report.sourceType === 'table') {
      const table = tables.find((t) => t.id === report.sourceId);
      fields = table?.fields || [];
      data = table?.data || [];
    } else if (sourceQuery && (sourceQuery.type === 'SELECT' || sourceQuery.type === 'CROSSTAB')) {
      const ctx = Object.keys(parameterValues).length > 0 ? { parameters: parameterValues } : undefined;
      if (sourceQuery.useRawSql && sourceQuery.rawSql?.trim()) {
        data = useProjectStore.getState().executeQuery(sourceQuery, ctx);
      } else {
        data = executeSelectQuery(sourceQuery, tables, relationships, ctx, queries);
      }

      const fieldMap = new Map<string, Field>();
      sourceQuery.columns.forEach((col) => {
        if (col.show === false || col.aggregate === 'WHERE') return;
        const table = tables.find((t) => t.id === col.tableId);
        const field = table?.fields.find((f) => f.id === col.fieldId);
        const displayName = col.alias?.trim() || col.fieldName;
        if (field && !fieldMap.has(displayName)) {
          fieldMap.set(displayName, { ...field, name: displayName });
        } else if (displayName && !fieldMap.has(displayName)) {
          fieldMap.set(displayName, { id: col.id, name: displayName, type: 'VARCHAR' });
        }
      });
      if (fieldMap.size === 0 && data.length > 0) {
        Object.keys(data[0]).forEach((k) => {
          fieldMap.set(k, { id: `dyn_${k}`, name: k, type: 'VARCHAR' });
        });
      }
      fields = Array.from(fieldMap.values());
    }
    setSourceFields(fields);
    setPreviewData(data);

    const currentCols = report.columns || [];
    if (currentCols.length === 0) {
      const initialCols = fields.map((f, i) => ({
        fieldId: f.id,
        label: f.name,
        visible: true,
        order: i,
      }));
      setColumns(initialCols);
      onReportChange({ ...report, columns: initialCols });
    } else {
      setColumns(JSON.parse(JSON.stringify(currentCols)));
    }
  }, [report.id, report.sourceId, report.sourceType, sourceQuery, tables, queries, relationships, parameterValues]);

  const syncToReport = (newCols: ReportColumn[]) => {
    setColumns(newCols);
    onReportChange({ ...report, columns: newCols });
  };

  const handleLabelChange = (index: number, val: string) => {
    syncToReport(columns.map((c, i) => (i === index ? { ...c, label: val } : c)));
  };

  const updateSingleColumn = (index: number, updates: Partial<ReportColumn>) => {
    syncToReport(columns.map((c, i) => (i === index ? { ...c, ...updates } : c)));
  };

  const handleRenderTypeChange = (index: number, renderType: any) => {
    const updated = [...columns];
    updated[index] = { ...updated[index], renderType };
    syncToReport(updated);
  };

  const groupLevels =
    report.groupingFields ||
    (report.groupingFieldId
      ? [{ fieldId: report.groupingFieldId, fieldName: sourceFields.find((f) => f.id === report.groupingFieldId)?.name }]
      : []);

  const handleAddGroupLevel = (fieldId: string) => {
    if (!fieldId) return;
    const field = sourceFields.find((f) => f.id === fieldId);
    const newGroup: GroupLevel = {
      fieldId,
      fieldName: field?.name || '',
      sortOrder: 'asc',
      showHeader: true,
      showFooter: true,
    };
    const updated = [...groupLevels, newGroup];
    onReportChange({ ...report, groupingFields: updated, groupingFieldId: updated[0]?.fieldId });
  };

  const handleRemoveGroupLevel = (index: number) => {
    const updated = groupLevels.filter((_, i) => i !== index);
    onReportChange({ ...report, groupingFields: updated, groupingFieldId: updated[0]?.fieldId || undefined });
  };

  const handleToggleGroupHeader = (index: number) => {
    const updated = groupLevels.map((g, i) => (i === index ? { ...g, showHeader: !g.showHeader } : g));
    onReportChange({ ...report, groupingFields: updated });
  };

  const handleToggleGroupFooter = (index: number) => {
    const updated = groupLevels.map((g, i) => (i === index ? { ...g, showFooter: !g.showFooter } : g));
    onReportChange({ ...report, groupingFields: updated });
  };

  const handleMoveGroupLevel = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= groupLevels.length) return;
    const updated = [...groupLevels];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIndex, 0, moved);
    onReportChange({ ...report, groupingFields: updated, groupingFieldId: updated[0]?.fieldId });
  };

  const handleAddSummary = (fieldId: string, calc: 'SUM' | 'COUNT' | 'AVG' | 'MIN' | 'MAX') => {
    const field = sourceFields.find((f) => f.id === fieldId);
    if (!field) return;
    const newSummary: ReportSummary = { fieldId, fieldName: field.name, calculation: calc };
    onReportChange({ ...report, summaries: [...report.summaries, newSummary] });
  };

  const handleRemoveSummary = (index: number) => {
    onReportChange({ ...report, summaries: report.summaries.filter((_, i) => i !== index) });
  };

  const updateSettings = (key: string, value: any) => {
    onReportChange({ ...report, settings: { ...report.settings, [key]: value } });
  };

  return {
    columns,
    sourceFields,
    previewData,
    requiredParameters,
    parameterValues,
    setParameterValues,
    groupLevels,
    syncToReport,
    handleLabelChange,
    updateSingleColumn,
    handleRenderTypeChange,
    handleAddGroupLevel,
    handleRemoveGroupLevel,
    handleToggleGroupHeader,
    handleToggleGroupFooter,
    handleMoveGroupLevel,
    handleAddSummary,
    handleRemoveSummary,
    updateSettings,
  };
};
