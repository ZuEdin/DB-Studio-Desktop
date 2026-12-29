

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas } from '../../components/Canvas';
import { QueryGrid } from './components/QueryGrid';
import { TableNode, Table, Relationship, Query, QueryColumn, SelectQuery, DbType, Form, QueryParameter } from '../../types/index';
import { Calculator, Sigma, Sparkles, Play, Database, Wand2, Loader2, Check, HelpCircle, X, Terminal, Code, GitCommit, Sliders, FileCode, PlayCircle, Table as TableIcon, TableProperties, Eye, EyeOff, CheckCircle2, ChevronRight, Layers } from 'lucide-react';
import { generateSqlSelect } from '../../utils/sqlHelper';
import { hasQueryCycle, isSelectableSourceQuery, resolveTablesWithQuerySources } from './utils/querySources';
import { AccessSqlConverterModal } from '../tools/AccessSqlConverterModal';
import { useUIStore } from '../../stores/useUIStore';
import { useProjectStore } from '../../stores/useProjectStore';
import { areFieldTypesCompatibleForRelationship, formatIncompatibleRelationshipModal } from '../../utils/relationshipValidation';
import { JoinPropertiesModal } from './components/JoinPropertiesModal';
import { QueryParametersModal } from './components/QueryParametersModal';
import { ParameterPromptModal } from './components/ParameterPromptModal';
import { QueryExportModal } from './components/QueryExportModal';
import { CrosstabWizardModal } from './components/CrosstabWizardModal';
import { extractCrosstabConfigFromQuery, generateCrosstabSql, CrosstabConfig } from './utils/crosstabGenerator';
import { ActionQueryRunner } from './components/ActionQueryRunner';
import { WindowFunctionModal } from './components/WindowFunctionModal';
import { CteQueryBuilderModal } from './components/CteQueryBuilderModal';
import { SetOperationsModal } from './components/SetOperationsModal';
import { VisualExplainCostTreeModal } from './components/VisualExplainCostTreeModal';
import { generateMultiDialectSql, SupportedSqlDialect } from './utils/multiDialectSqlGenerator';
import { executeQueryInWasmSandbox } from './services/queryWasmSandboxService';
import { LiveQueryDataPreview } from './components/LiveQueryDataPreview';

interface QueryDesignerViewProps {
  query: Query;
  onQueryChange: (query: Query) => void;
  tables: Table[];
  forms?: Form[];
  queries?: Query[];
  relationships: Relationship[];
  dbType: DbType;
}

export const QueryDesignerView: React.FC<QueryDesignerViewProps> = ({
  query,
  onQueryChange,
  tables,
  forms = [],
  queries = [],
  relationships,
  dbType,
}) => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const setRelationships = useProjectStore((state) => state.setRelationships);

  const [selectedRelForJoin, setSelectedRelForJoin] = useState<Relationship | null>(null);
  const [showParamsModal, setShowParamsModal] = useState(false);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showCrosstabModal, setShowCrosstabModal] = useState(false);
  const [showWindowModal, setShowWindowModal] = useState(false);
  const [showCteModal, setShowCteModal] = useState(false);
  const [showSetModal, setShowSetModal] = useState(false);
  const [showExplainModal, setShowExplainModal] = useState(false);
  const [selectedDialect, setSelectedDialect] = useState<SupportedSqlDialect>('SQLITE');

  if (query.type !== 'SELECT' && query.type !== 'CROSSTAB') {
    const actionQuery = query as any;
    return (
      <div className="flex-1 flex flex-col bg-slate-950 p-6 overflow-y-auto items-center justify-center">
        <ActionQueryRunner
          query={actionQuery}
          tables={tables}
          dbType={dbType}
        />
      </div>
    );
  }

  const selectQuery = query as SelectQuery;
  const isCrosstabInitial = query.type === 'CROSSTAB' || (query.columns && query.columns.some(c => c.crosstab));
  const [showTotals, setShowTotals] = useState(query.columns.some(c => c.aggregate) || isCrosstabInitial);
  const [showCrosstab, setShowCrosstab] = useState(isCrosstabInitial);
  const [showCanvas, setShowCanvas] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showBottomPane, setShowBottomPane] = useState(true);
  const [generatedSql, setGeneratedSql] = useState('');

  const togglePanel = (panel: 'canvas' | 'grid' | 'bottom') => {
    const nextCanvas = panel === 'canvas' ? !showCanvas : showCanvas;
    const nextGrid = panel === 'grid' ? !showGrid : showGrid;
    const nextBottom = panel === 'bottom' ? !showBottomPane : showBottomPane;
    if (!nextCanvas && !nextGrid && !nextBottom) return; // keep at least one panel visible
    setShowCanvas(nextCanvas);
    setShowGrid(nextGrid);
    setShowBottomPane(nextBottom);
  };
  const { nodes, columns: queryColumns } = query;

  // A1: Include saved SELECT/CROSSTAB queries referenced as canvas nodes (cycle-safe) as virtual tables
  const allProjectQueries = queries.length > 0 ? queries : (useProjectStore.getState().queries || []);
  const selectableSourceQueries = React.useMemo(
    () =>
      allProjectQueries.filter(
        (q): q is SelectQuery =>
          isSelectableSourceQuery(q) &&
          q.id !== selectQuery.id &&
          !hasQueryCycle(selectQuery.id, q.id, allProjectQueries)
      ),
    [allProjectQueries, selectQuery.id]
  );
  const effectiveTables = React.useMemo(() => {
    const referencedIds = new Set(nodes.map((n) => n.tableId || (n as any).data?.tableId || n.id));
    return resolveTablesWithQuerySources(selectQuery.id, tables, allProjectQueries, referencedIds);
  }, [selectQuery.id, tables, allProjectQueries, nodes]);

  const addQueryAsSource = (sourceQueryId: string, x = 80, y = 80) => {
    const src = allProjectQueries.find((q) => q.id === sourceQueryId);
    if (!src || !isSelectableSourceQuery(src)) return;
    if (hasQueryCycle(selectQuery.id, src.id, allProjectQueries)) {
      ui.addToast(t('dialogText.runnerJsConsole.querySourceCycleError', { name: src.name }), 'error');
      return;
    }
    if (!nodes.some((n) => n.tableId === src.id)) {
      setNodes([...nodes, { id: `node_${Date.now()}`, tableId: src.id, x, y }]);
      ui.addToast(t('dialogText.runnerJsConsole.querySourceAdded', { name: src.name }), 'success');
    }
  };

  // A4: Persistent RAW_SQL / Pass-Through SQL override synced with SelectQuery
  const overrideSql = selectQuery.useRawSql ? (selectQuery.rawSql || '') : '';
  const setOverrideSql = (sql: string) => {
    const trimmed = sql.trim();
    if (!trimmed) {
      onQueryChange({ ...selectQuery, useRawSql: false, rawSql: '' });
    } else {
      onQueryChange({ ...selectQuery, useRawSql: true, rawSql: sql });
    }
  };
  
  useEffect(() => {
    if (queryColumns.length === 0 || nodes.length === 0) {
      setGeneratedSql(t('queries.designer.drag_fields_hint'));
    } else {
      const sqlOpts = { limit: selectQuery.limit, offset: selectQuery.offset, queries: allProjectQueries };
      const crosstabConfig = extractCrosstabConfigFromQuery(selectQuery, effectiveTables);
      if (selectQuery.type === 'CROSSTAB' || crosstabConfig) {
        if (crosstabConfig) {
          const sql = generateCrosstabSql(crosstabConfig, effectiveTables, dbType);
          setGeneratedSql(sql);
        } else {
          const sql = generateSqlSelect(nodes, queryColumns, effectiveTables, relationships, dbType, false, undefined, Boolean(selectQuery.distinct), false, false, sqlOpts);
          setGeneratedSql(sql + ';');
        }
      } else {
        const sql = generateSqlSelect(nodes, queryColumns, effectiveTables, relationships, dbType, false, undefined, Boolean(selectQuery.distinct), false, false, sqlOpts);
        setGeneratedSql(sql + ';');
      }
    }
  }, [query, relationships, effectiveTables, allProjectQueries, dbType, selectQuery.distinct, selectQuery.limit, selectQuery.offset, selectQuery.type, selectQuery.crosstabConfig]);

  useEffect(() => {
    const handleDesignerAction = (e: Event) => {
      const customEvent = e as CustomEvent<{ action: string }>;
      const action = customEvent.detail?.action;
      if (!action) return;

      switch (action) {
        case 'open_crosstab_modal':
        case 'query_open_crosstab_wizard':
          setShowCrosstabModal(true);
          break;
        case 'open_access_converter':
        case 'query_open_access_converter':
          setShowAccessSqlModal(true);
          break;
        case 'open_sql_view':
        case 'query_open_sql_view': {
          const sqlSection = document.getElementById('query-sql-terminal-pane');
          if (sqlSection) {
            sqlSection.scrollIntoView({ behavior: 'smooth' });
          }
          ui.addToast(t('queries.designer.sql_view_active'), "info");
          break;
        }
        case 'query_open_join_props': {
          if (relationships && relationships.length > 0) {
            setSelectedRelForJoin(relationships[0]);
          } else {
            ui.addToast(t('queries.designer.no_rel_toast'), "info");
          }
          break;
        }
        case 'query_open_parameters_modal':
          setShowParamsModal(true);
          break;
        case 'query_open_export_modal':
          setShowExportModal(true);
          break;
        case 'query_open_criteria_helper':
        case 'query_add_calculated_field':
          addCalculatedColumn();
          ui.addToast(t('queries.designer.calc_field_added'), "success");
          break;
        case 'query_toggle_totals':
          toggleTotals();
          break;
        case 'query_open_window_functions':
          setShowWindowModal(true);
          break;
        case 'query_open_cte_builder':
          setShowCteModal(true);
          break;
        case 'query_open_set_operations':
          setShowSetModal(true);
          break;
        case 'query_open_explain_plan':
          setShowExplainModal(true);
          break;
        default:
          break;
      }
    };

    window.addEventListener('query-designer-action', handleDesignerAction);
    return () => {
      window.removeEventListener('query-designer-action', handleDesignerAction);
    };
  }, [relationships, queryColumns, nodes]);

  const autoResolveAliases = (cols: QueryColumn[]): QueryColumn[] => {
    const countMap: Record<string, number> = {};
    cols.forEach(col => {
      const name = col.isCalculated ? 'calculated' : (col.alias || col.fieldName).toLowerCase();
      countMap[name] = (countMap[name] || 0) + 1;
    });

    return cols.map(col => {
      if (col.isCalculated) return col;
      const name = (col.alias || col.fieldName).toLowerCase();
      if (countMap[name] > 1 && (!col.alias || col.alias.trim() === '')) {
        return {
          ...col,
          alias: `${col.tableName}_${col.fieldName}`
        };
      }
      return col;
    });
  };

  const setNodes = (nodes: TableNode[]) => {
    onQueryChange({ ...query, nodes });
  };

  const setQueryColumns = (columns: QueryColumn[]) => {
    const resolved = autoResolveAliases(columns);
    onQueryChange({ ...query, columns: resolved });
  };

  const toggleTotals = () => {
    const newState = !showTotals;
    setShowTotals(newState);
    if (!newState) {
       setQueryColumns(queryColumns.map(c => ({...c, aggregate: null})));
    } else {
       setQueryColumns(queryColumns.map(c => ({...c, aggregate: 'GROUP_BY'})));
    }
  };

  const addCalculatedColumn = () => {
     const newCol: QueryColumn = {
         id: crypto.randomUUID(),
         tableId: '',
         fieldId: 'calculated',
         tableName: '',
         fieldName: t('queries.designer.default_calc_field'),
         alias: t('queries.designer.default_calc_alias'),
         isCalculated: true,
         expression: '',
         sort: '',
         show: true,
         criteria: ['']
     };
     setQueryColumns([...queryColumns, newCol]);
  };
  
  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    try {
      const json = e.dataTransfer.getData('application/json');
      if (!json) return;
      const data = JSON.parse(json);
      if (data.type === 'table') {
        const table = tables.find(t => t.id === data.id);
        if (table && !nodes.some(n => n.tableId === table.id)) {
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          setNodes([...nodes, { id: `node_${Date.now()}`, tableId: table.id, x, y }]);
        }
      } else if (data.type === 'query') {
        const allQueries = useProjectStore.getState().queries || [];
        const droppedQuery = allQueries.find((q) => q.id === data.id);
        if (!droppedQuery) return;
        if (!isSelectableSourceQuery(droppedQuery)) {
          ui.addToast('Nur Auswahl- und Kreuztabellenabfragen können übernommen werden.', 'warning');
          return;
        }
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = Math.max(20, e.clientX - rect.left);
        const y = Math.max(20, e.clientY - rect.top);
        addQueryAsSource(droppedQuery.id, x, y);
      }
    } catch (err) {
      console.error("Drop error", err);
    }
  };
  
  const [bottomPaneTab, setBottomPaneTab] = useState<'preview' | 'sql' | 'dialect'>('preview');

  const handleConnect = (t1: string, f1: string, t2: string, f2: string) => {
    const fromTable = tables.find(t => t.id === t1);
    const toTable = tables.find(t => t.id === t2);
    if (!fromTable || !toTable) return;
    const fromField = fromTable.fields.find(f => f.id === f1);
    const toField = toTable.fields.find(f => f.id === f2);
    if (!fromField || !toField) return;
    if (!areFieldTypesCompatibleForRelationship(fromField.type, toField.type)) {
      const modal = formatIncompatibleRelationshipModal(
        `${fromTable.name}.${fromField.name}`,
        fromField.type,
        `${toTable.name}.${toField.name}`,
        toField.type
      );
      ui.showMessage(modal.title, modal.message, 'error');
      return;
    }
    const type = fromField?.isPrimaryKey && !toField?.isPrimaryKey ? '1:n' : '1:1';
    
    // Check if relationship already exists
    const existing = relationships.find(
      r => (r.fromTableId === t1 && r.fromFieldId === f1 && r.toTableId === t2 && r.toFieldId === f2) ||
           (r.fromTableId === t2 && r.fromFieldId === f2 && r.toTableId === t1 && r.toFieldId === f1)
    );

    if (!existing) {
      const newRel: Relationship = {
        id: crypto.randomUUID(),
        fromTableId: t1,
        fromFieldId: f1,
        toTableId: t2,
        toFieldId: f2,
        type: type,
        joinType: 'INNER',
        referentialIntegrity: false
      };
      setRelationships([...relationships, newRel]);
      ui.addToast(t('queries.designer.join_created', { from: `${fromTable.name}.${fromField?.name}`, to: `${toTable.name}.${toField?.name}` }), 'success');
      setSelectedRelForJoin(newRel);
    }
  };

  const handleMoveNode = (id: string, x: number, y: number) => {
    setNodes(nodes.map(n => n.id === id ? { ...n, x, y } : n));
  };
  
  const handleRemoveNode = (id: string) => {
    setNodes(nodes.filter(n => n.id !== id));
  };

  const handleRelationshipClick = (_event: React.MouseEvent, relId: string) => {
    const rel = relationships.find((r) => r.id === relId);
    if (rel) {
      setSelectedRelForJoin(rel);
    }
  };

  const handleSaveRelationship = (updatedRel: Relationship) => {
    const updated = relationships.map((r) => (r.id === updatedRel.id ? updatedRel : r));
    setRelationships(updated);
  };

  const handleSaveParameters = (parameters: QueryParameter[]) => {
    onQueryChange({
      ...query,
      parameters,
    } as SelectQuery);
  };

  const handleRunQuery = () => {
    if (selectQuery.parameters && selectQuery.parameters.length > 0) {
      setShowPromptModal(true);
    } else {
      ui.setCurrentView({ type: 'query_results', queryId: query.id });
    }
  };

  const handleExecuteWithParams = (paramValues: Record<string, any>) => {
    ui.setCurrentView({ type: 'query_results', queryId: query.id });
  };

  const handleGridDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const json = e.dataTransfer.getData('application/json');
      if (!json) return;

      const data = JSON.parse(json);
      if (data.type === 'query_field') {
        const table = tables.find(t => t.id === data.tableId);
        if (!table) return;

        if (data.fieldId === '*') {
          const newColumns = table.fields.map(field => ({ id: crypto.randomUUID(), tableId: table.id, fieldId: field.id, tableName: table.name, fieldName: field.name, sort: '' as const, show: true, criteria: [''] }));
          setQueryColumns([...queryColumns, ...newColumns]);
        } else {
          const field = table.fields.find(f => f.id === data.fieldId);
          if (field) {
            const newColumn: QueryColumn = { id: crypto.randomUUID(), tableId: table.id, fieldId: field.id, tableName: table.name, fieldName: field.name, sort: '' as const, show: true, criteria: [''] };
            setQueryColumns([...queryColumns, newColumn]);
          }
        }
      }
    } catch (err) { console.error('Grid drop error', err); }
  };

  const handleApplyCrosstabFromWizard = (crosstabCfg: CrosstabConfig, sql: string) => {
    const table = tables.find(t => t.id === crosstabCfg.sourceTableId || t.name === crosstabCfg.sourceTableId) || tables[0];
    if (!table) return;

    let currentNodes = [...nodes];
    let existingNode = currentNodes.find(n => n.tableId === table.id || (n as any).data?.tableId === table.id);
    if (!existingNode) {
      existingNode = {
        id: `node_${Date.now()}`,
        tableId: table.id,
        x: 80,
        y: 80,
      };
      currentNodes.push(existingNode);
    }

    const newCols: QueryColumn[] = [];

    // Row headers
    crosstabCfg.rowHeaders.forEach((r, idx) => {
      newCols.push({
        id: `col_row_${idx}_${Date.now()}`,
        tableId: table.id,
        nodeId: existingNode!.id,
        fieldId: r.fieldId,
        tableName: table.name,
        fieldName: r.fieldName,
        alias: r.alias || r.fieldName,
        show: true,
        criteria: [],
        aggregate: 'GROUP_BY',
        crosstab: 'ROW_HEADING',
      });
    });

    // Column header
    newCols.push({
      id: `col_col_${Date.now()}`,
      tableId: table.id,
      nodeId: existingNode.id,
      fieldId: crosstabCfg.columnHeader.fieldId,
      tableName: table.name,
      fieldName: crosstabCfg.columnHeader.fieldName,
      alias: crosstabCfg.columnHeader.alias || crosstabCfg.columnHeader.fieldName,
      show: true,
      criteria: [],
      aggregate: 'GROUP_BY',
      crosstab: 'COLUMN_HEADING',
    });

    // Value field
    newCols.push({
      id: `col_val_${Date.now()}`,
      tableId: table.id,
      nodeId: existingNode.id,
      fieldId: crosstabCfg.valueField.fieldId,
      tableName: table.name,
      fieldName: crosstabCfg.valueField.fieldName,
      alias: crosstabCfg.valueField.alias || crosstabCfg.valueField.fieldName,
      show: true,
      criteria: [],
      aggregate: crosstabCfg.valueField.aggregate,
      crosstab: 'VALUE',
    });

    const updatedQuery: SelectQuery = {
      ...selectQuery,
      type: 'CROSSTAB',
      nodes: currentNodes,
      columns: newCols,
      crosstabConfig: {
        rowHeaders: crosstabCfg.rowHeaders.map(r => r.fieldName),
        columnHeader: crosstabCfg.columnHeader.fieldName,
        valueField: crosstabCfg.valueField.fieldName,
        aggregate: crosstabCfg.valueField.aggregate,
        showRowTotals: true,
        showColTotals: true,
      }
    };

    onQueryChange(updatedQuery);
    setShowTotals(true);
    setShowCrosstab(true);
    setOverrideSql('');
    ui.addToast(t('queries.designer.crosstab_applied'), "success");
  };

  const [showAccessSqlModal, setShowAccessSqlModal] = useState(false);

  return (
    <div className="w-full h-full flex flex-col relative">
      {/* Top Toolbar */}
      <div className="bg-slate-100 border-b border-slate-300 p-1 flex gap-2 items-center flex-wrap">
         <button onClick={toggleTotals} className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs border font-medium ${showTotals ? 'bg-slate-300 border-slate-400 font-bold text-slate-900' : 'bg-white border-slate-300 hover:bg-slate-50'}`}>
            <Sigma size={14}/> {showTotals ? t('queries.designer.agg_off') : t('queries.designer.agg_on')}
         </button>
         
         <button 
           onClick={() => {
             const nextVal = !showCrosstab;
             setShowCrosstab(nextVal);
             if (nextVal) {
               setShowTotals(true);
               onQueryChange({ ...selectQuery, type: 'CROSSTAB' });
             } else {
               onQueryChange({ ...selectQuery, type: 'SELECT' });
             }
           }} 
           className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border font-medium transition-colors ${
             showCrosstab || selectQuery.type === 'CROSSTAB' 
               ? 'bg-purple-100 border-purple-400 text-purple-900 font-bold shadow-2xs' 
               : 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
           }`}
           title={t('queries.designer.crosstab_tooltip')}
         >
            <TableIcon size={14} className={showCrosstab ? 'text-purple-700' : 'text-slate-600'} />
            <span>{t('queries.designer.crosstab_label')} {showCrosstab ? t('queries.designer.active_suffix') : ''}</span>
         </button>

         <button 
           onClick={() => setShowCrosstabModal(true)} 
           className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-purple-50 border-purple-200 text-purple-800 hover:bg-purple-100 font-bold transition shadow-2xs"
           title={t('queries.designer.pivot_wizard_tooltip')}
         >
            <Sparkles size={13} className="text-purple-600" />
            <span>{t('queries.designer.pivot_wizard_label')}</span>
         </button>

         <button onClick={addCalculatedColumn} className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border bg-white border-slate-300 hover:bg-slate-50 font-medium">
            <Calculator size={14}/> {t('queries.designer.calc_field_btn')}
         </button>

         <button 
           onClick={() => setShowParamsModal(true)} 
           className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-white border-slate-300 hover:bg-slate-50 font-medium"
           title={t('queries.designer.params_tooltip')}
         >
            <Sliders size={14} className="text-slate-600" />
            <span>{t('queries.designer.params_label')} {selectQuery.parameters && selectQuery.parameters.length > 0 ? `(${selectQuery.parameters.length})` : ''}</span>
         </button>

         <button 
           onClick={() => ui.setActiveWizard('maketable')} 
           className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100 font-semibold transition shadow-2xs cursor-pointer"
           title={t('queries.designer.make_table_tooltip')}
         >
            <TableProperties size={14} className="text-teal-600" />
            <span>{t('queries.designer.make_table_label')}</span>
         </button>

         <button 
           onClick={() => setShowExportModal(true)} 
           className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-white border-slate-300 hover:bg-slate-50 font-medium text-slate-700"
           title={t('queries.designer.export_tooltip')}
         >
            <FileCode size={14} className="text-indigo-600" />
            <span>{t('queries.designer.export_label')}</span>
         </button>

         {/* A2: TOP N / LIMIT Auswahl */}
         <select
           aria-label="TOP / LIMIT"
           value={selectQuery.limit ?? ''}
           onChange={(e) => {
             const raw = e.target.value;
             const nextLimit = raw ? Number(raw) : undefined;
             onQueryChange({ ...selectQuery, limit: nextLimit });
           }}
           className="px-2 py-1 rounded text-xs border bg-white border-slate-300 text-slate-700 font-medium cursor-pointer"
         >
           <option value="">{t('dialogText.runnerJsConsole.queryLimitAll')}</option>
           {[5, 10, 25, 50, 100, 250].map((n) => (
             <option key={n} value={n}>{t('dialogText.runnerJsConsole.queryLimitTop', { n })}</option>
           ))}
         </select>

         {/* A1: Gespeicherte Abfrage als Datenquelle hinzufügen */}
         {selectableSourceQueries.length > 0 && (
           <select
             aria-label={t('dialogText.runnerJsConsole.queryAddSourcePlaceholder')}
             value=""
             onChange={(e) => {
               if (e.target.value) addQueryAsSource(e.target.value, 60 + nodes.length * 40, 60 + nodes.length * 25);
             }}
             className="px-2 py-1 rounded text-xs border bg-indigo-50 border-indigo-200 text-indigo-800 font-medium cursor-pointer max-w-[180px]"
           >
             <option value="">{t('dialogText.runnerJsConsole.queryAddSourcePlaceholder')}</option>
             {selectableSourceQueries.map((sq) => (
               <option key={sq.id} value={sq.id} disabled={nodes.some((n) => n.tableId === sq.id)}>
                 {sq.name}
               </option>
             ))}
           </select>
         )}

         <button 
           onClick={handleRunQuery} 
           className="flex items-center gap-1.5 px-3 py-1 rounded text-xs bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-2xs transition-colors ml-1"
         >
            <PlayCircle size={14} />
            <span>{t('queries.designer.run_btn')}</span>
         </button>

         {/* Ein-/Ausblenden der 3 Designer-Bereiche */}
         <div className="flex items-center gap-1 ml-2 pl-2 border-l border-slate-300">
           <button
             type="button"
             onClick={() => togglePanel('canvas')}
             className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors flex items-center gap-1 ${
               showCanvas
                 ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                 : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
             }`}
           >
             {showCanvas ? <Eye size={12} /> : <EyeOff size={12} />}
             <span>Diagramm</span>
           </button>
           <button
             type="button"
             onClick={() => togglePanel('grid')}
             className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors flex items-center gap-1 ${
               showGrid
                 ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                 : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
             }`}
           >
             {showGrid ? <Eye size={12} /> : <EyeOff size={12} />}
             <span>Spalten-Grid</span>
           </button>
           <button
             type="button"
             onClick={() => togglePanel('bottom')}
             className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors flex items-center gap-1 ${
               showBottomPane
                 ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                 : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600'
             }`}
           >
             {showBottomPane ? <Eye size={12} /> : <EyeOff size={12} />}
             <span>Vorschau / SQL</span>
           </button>
         </div>
         
         <button 
           onClick={() => setShowAccessSqlModal(true)}
           className="flex items-center gap-1 px-2.5 py-1 rounded text-xs border bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 font-bold transition ml-auto shrink-0 shadow-2xs"
         >
            <Code size={13} className="text-blue-600" />
            <span>{t('queries.designer.dialect_converter')}</span>
         </button>

         <button 
           onClick={() => {
             ui.setAiCopilotTab('query');
             ui.setShowAiCopilotModal(true);
           }}
           className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs border bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-bold transition shrink-0 shadow-2xs"
           title={t('queries.designer.ai_copilot_tooltip')}
         >
            <Sparkles size={13} className="text-indigo-500" /> 
            <span>{t('queries.designer.ai_copilot_label')}</span>
         </button>
      </div>

      {showAccessSqlModal && (
        <AccessSqlConverterModal 
          onClose={() => setShowAccessSqlModal(false)} 
          onApplySql={(convertedSql) => {
            setOverrideSql(convertedSql);
          }}
        />
      )}

      {selectedRelForJoin && (
        <JoinPropertiesModal
          isOpen={Boolean(selectedRelForJoin)}
          onClose={() => setSelectedRelForJoin(null)}
          relationship={selectedRelForJoin}
          tables={tables}
          onSave={handleSaveRelationship}
        />
      )}

      {showParamsModal && (
        <QueryParametersModal
          isOpen={showParamsModal}
          onClose={() => setShowParamsModal(false)}
          parameters={selectQuery.parameters || []}
          onSave={handleSaveParameters}
        />
      )}

      {showPromptModal && (
        <ParameterPromptModal
          isOpen={showPromptModal}
          onClose={() => setShowPromptModal(false)}
          parameters={selectQuery.parameters || []}
          onExecute={handleExecuteWithParams}
        />
      )}

      {showExportModal && (
        <QueryExportModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          query={selectQuery}
          sql={overrideSql || generatedSql}
        />
      )}

      {showCrosstabModal && (
        <CrosstabWizardModal
          isOpen={showCrosstabModal}
          onClose={() => setShowCrosstabModal(false)}
          tables={tables}
          dbType={dbType}
          onApplySql={(sql) => {
            setOverrideSql(sql);
          }}
          onApplyCrosstab={handleApplyCrosstabFromWizard}
        />
      )}

      {showWindowModal && (
        <WindowFunctionModal
          isOpen={showWindowModal}
          onClose={() => setShowWindowModal(false)}
          tables={effectiveTables}
          onApplySql={(sql) => {
            const aliasMatch = sql.match(/\bAS\s+"?([^"\s]+)"?\s*$/i);
            const alias = aliasMatch ? aliasMatch[1] : `window_${(selectQuery.windowFunctions?.length ?? 0) + 1}`;
            const exprOnly = aliasMatch ? sql.slice(0, aliasMatch.index).trim() : sql.trim();
            const newWin = { id: `win_${Date.now()}`, alias, sql: exprOnly };
            const newCol: QueryColumn = {
              id: `col_${Date.now()}`,
              tableId: '',
              fieldId: 'calculated',
              tableName: '',
              fieldName: alias,
              alias,
              isCalculated: true,
              expression: exprOnly,
              sort: '',
              show: true,
              criteria: [''],
            };
            onQueryChange({
              ...selectQuery,
              columns: [...queryColumns, newCol],
              windowFunctions: [...(selectQuery.windowFunctions ?? []), newWin],
            });
            ui.addToast(t('queries.designer.window_fn_added'), "success");
          }}
        />
      )}

      {showCteModal && (
        <CteQueryBuilderModal
          isOpen={showCteModal}
          onClose={() => setShowCteModal(false)}
          tables={effectiveTables}
          initialCtes={selectQuery.cteBlocks}
          initialMainSql={selectQuery.cteMainSql}
          onApplyCteSql={(sql, blocks, mainSql) => {
            onQueryChange({
              ...selectQuery,
              useRawSql: true,
              rawSql: sql,
              cteBlocks: blocks,
              cteMainSql: mainSql,
            });
          }}
        />
      )}

      {showSetModal && (
        <SetOperationsModal
          isOpen={showSetModal}
          onClose={() => setShowSetModal(false)}
          queries={allProjectQueries}
          tables={effectiveTables}
          initialSetOp={selectQuery.setOperation}
          onApplySql={(sql, setOp) => {
            onQueryChange({
              ...selectQuery,
              useRawSql: true,
              rawSql: sql,
              setOperation: setOp,
            });
          }}
        />
      )}

      {showExplainModal && (
        <VisualExplainCostTreeModal
          isOpen={showExplainModal}
          onClose={() => setShowExplainModal(false)}
          selectQuery={selectQuery}
          tables={tables}
          relationships={relationships}
        />
      )}

      {/* Canvas */}
      {showCanvas && (
        <div className="flex-1 min-h-[160px] relative bg-slate-200" onDragOver={(e) => e.preventDefault()} onDrop={handleDropOnCanvas}>
          <Canvas 
            nodes={nodes} 
            tables={effectiveTables} 
            relationships={relationships} 
            onMoveNode={handleMoveNode} 
            onRemoveNode={handleRemoveNode} 
            onConnect={handleConnect}
            onRelationshipClick={handleRelationshipClick}
            isInteractive={true} 
          />
          {nodes.length === 0 && ( 
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none"> 
              <div className="bg-white/90 p-5 rounded-xl border border-slate-300 text-slate-600 text-sm shadow-md text-center max-w-sm"> 
                <p className="font-bold text-slate-800 text-base mb-1">{t('queries.designer.empty_canvas_title')}</p> 
                <p className="text-xs text-slate-500 mb-2">{t('queries.designer.empty_canvas_desc')}</p> 
              </div> 
            </div> 
          )}
        </div>
      )}
      
      {/* Query Grid (ausreichende Höhe & eigener horizontaler Scrollbalken, nie verdeckt!) */}
      {showGrid && (
        <div
          className={`${
            !showCanvas || !showBottomPane ? 'flex-1 min-h-[220px]' : 'h-[240px] shrink-0'
          } flex flex-col bg-white border-t border-slate-300 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.08)] z-10 overflow-hidden`}
          onDragOver={e => e.preventDefault()}
          onDrop={handleGridDrop}
        >
           <QueryGrid 
             columns={queryColumns} 
             tables={effectiveTables} 
             forms={forms}
             queries={queries}
             onUpdateColumns={setQueryColumns} 
             showTotals={showTotals}
             showCrosstab={showCrosstab || Boolean(selectQuery.crosstabConfig)}
           />
        </div>
      )}

      {/* Terminal / Live Preview Tabs & Pane */}
      {showBottomPane && (
        <div
          id="query-sql-terminal-pane"
          className={`flex flex-col bg-slate-950 border-t border-slate-800 ${
            !showCanvas && !showGrid ? 'flex-1' : 'shrink-0 h-44'
          }`}
        >
          {/* Bottom Tabs */}
          <div className="flex items-center justify-between bg-slate-900 border-b border-slate-800 px-2 py-0.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setBottomPaneTab('preview')}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-t transition-colors ${
                  bottomPaneTab === 'preview'
                    ? 'bg-slate-950 text-emerald-400 border-t-2 border-emerald-500'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <CheckCircle2 size={12} className="text-emerald-400" />
                <span>{t('queries.designer.tab_preview')}</span>
              </button>

              <button
                type="button"
                onClick={() => setBottomPaneTab('sql')}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-t transition-colors ${
                  bottomPaneTab === 'sql'
                    ? 'bg-slate-950 text-blue-400 border-t-2 border-blue-500'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Terminal size={12} className="text-blue-400" />
                <span>{t('queries.designer.tab_sql')}</span>
              </button>

              <button
                type="button"
                onClick={() => setBottomPaneTab('dialect')}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-t transition-colors ${
                  bottomPaneTab === 'dialect'
                    ? 'bg-slate-950 text-indigo-400 border-t-2 border-indigo-500'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Code size={12} className="text-indigo-400" />
                <span>{t('queries.designer.tab_dialect', { dialect: selectedDialect })}</span>
              </button>
            </div>

            {bottomPaneTab === 'dialect' && (
              <div className="flex items-center gap-1">
                {(['SQLITE', 'POSTGRESQL', 'MYSQL', 'MSSQL', 'ORACLE'] as SupportedSqlDialect[]).map(d => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDialect(d)}
                    className={`px-1.5 py-0.5 text-[10px] rounded font-bold transition-colors ${
                      selectedDialect === d
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pane Content */}
          <div className="flex-1 overflow-hidden relative">
            {bottomPaneTab === 'preview' && (
              <LiveQueryDataPreview
                selectQuery={selectQuery}
                tables={tables}
                relationships={relationships}
                generatedSql={overrideSql || generatedSql}
              />
            )}

            {bottomPaneTab === 'sql' && (
              <div className="h-full flex flex-col">
                <div className={`border-b px-3 py-1 flex justify-between items-center text-[10px] ${overrideSql ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
                  <span className="flex items-center gap-1 font-bold">
                    <Terminal size={11} />
                    {overrideSql
                      ? t('dialogText.runnerJsConsole.rawSqlActiveBadge')
                      : t('dialogText.runnerJsConsole.rawSqlGeneratedBadge')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!overrideSql ? (
                      <button
                        type="button"
                        onClick={() => setOverrideSql(generatedSql.replace(/;\s*$/, ''))}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-0.5 rounded font-semibold cursor-pointer"
                      >
                        {t('dialogText.runnerJsConsole.rawSqlEnableBtn')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOverrideSql('')}
                        className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-2 py-0.5 rounded font-extrabold cursor-pointer"
                      >
                        {t('queries.designer.reactivate_designer')}
                      </button>
                    )}
                  </div>
                </div>
                <div className="p-2.5 text-white font-mono text-xs overflow-x-auto overflow-y-auto flex-1">
                  {overrideSql ? (
                    <textarea
                      aria-label={t('dialogText.runnerJsConsole.rawSqlActiveBadge')}
                      value={overrideSql}
                      onChange={(e) => onQueryChange({ ...selectQuery, useRawSql: true, rawSql: e.target.value })}
                      className="w-full h-full min-h-[110px] bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed p-2 rounded border border-amber-500/40 outline-none focus:border-amber-400 resize-none"
                      spellCheck={false}
                    />
                  ) : (
                    <pre className="text-emerald-400 font-mono leading-relaxed whitespace-pre min-w-max">{generatedSql}</pre>
                  )}
                </div>
              </div>
            )}

            {bottomPaneTab === 'dialect' && (
              <div className="p-2.5 text-white font-mono text-xs overflow-x-auto overflow-y-auto h-full">
                <pre className="text-indigo-300 font-mono leading-relaxed whitespace-pre min-w-max">
                  {generateMultiDialectSql(selectQuery, tables, relationships, selectedDialect)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
