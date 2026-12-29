import { Query, SelectQuery, QueryColumn } from '../../types/index';
import { generateSqlSelect } from '../../utils/sqlHelper';

export interface QueryActionContext {
  action: string;
  payload?: any;
  currentView: any;
  activeObject: any;
  store: any;
  ui: any;
  setActiveObject: (obj: any) => void;
  setIsDirty: (dirty: boolean) => void;
  handleSetView: (view: any) => void;
}

const getTargetQuery = (activeObject: any, currentView: any, store: any): Query | null => {
  return (
    (activeObject && 'columns' in activeObject ? (activeObject as Query) : null) ||
    (currentView.type === 'query_designer' || currentView.type === 'query_results'
      ? store.queries.find((q: Query) => q.id === currentView.queryId)
      : store.queries[0]) ||
    null
  );
};

export const handleQueryRibbonActions = (ctx: QueryActionContext): boolean => {
  const { action, currentView, activeObject, store, ui, setActiveObject, setIsDirty, handleSetView } = ctx;

  switch (action) {
    case 'query_run': {
      const targetQuery = getTargetQuery(activeObject, currentView, store);
      if (targetQuery) {
        handleSetView({ type: 'query_results', queryId: targetQuery.id });
        if (!('targetTableId' in targetQuery)) ui.addToast(`Abfrage "${targetQuery.name}" ausgeführt.`, 'success');
      }
      return true;
    }

    case 'query_toggle_totals': {
      const rawQuery = getTargetQuery(activeObject, currentView, store);
      if (rawQuery && rawQuery.type === 'SELECT') {
        const selectQ = rawQuery as SelectQuery;
        const hasTotals = selectQ.columns.some((c) => c.aggregate);
        const updatedCols: QueryColumn[] = selectQ.columns.map((c) => ({
          ...c,
          aggregate: hasTotals ? null : c.aggregate || 'GROUP_BY'
        }));
        const updatedQuery: SelectQuery = { ...selectQ, columns: updatedCols };
        store.setQueries(store.queries.map((q: Query) => (q.id === updatedQuery.id ? updatedQuery : q)));
        setActiveObject(updatedQuery);
        setIsDirty(true);
        ui.addToast(hasTotals ? 'Summenzeile ausgeblendet.' : 'Summenzeile (GROUP BY) eingeblendet.', 'info');
      }
      return true;
    }

    case 'query_set_type_select':
      ui.addToast('Abfragetyp ist auf Standard-Auswahl (SELECT) eingestellt.', 'info');
      return true;

    case 'query_open_crosstab_wizard':
      window.dispatchEvent(new CustomEvent('query-designer-action', { detail: { action: 'open_crosstab_modal' } }));
      return true;

    case 'query_open_access_converter':
      window.dispatchEvent(new CustomEvent('query-designer-action', { detail: { action: 'open_access_converter' } }));
      return true;

    case 'query_open_sql_view':
      window.dispatchEvent(new CustomEvent('query-designer-action', { detail: { action: 'open_sql_view' } }));
      return true;

    case 'query_add_table_node': {
      const rawQuery = getTargetQuery(activeObject, currentView, store);
      if (rawQuery && rawQuery.type === 'SELECT') {
        const selectQ = rawQuery as SelectQuery;
        const unusedTable = store.tables.find((t: any) => !selectQ.nodes.some((n) => n.tableId === t.id)) || store.tables[0];
        if (unusedTable) {
          const newNode = {
            id: 'node_' + unusedTable.id + '_' + Date.now(),
            tableId: unusedTable.id,
            x: 100 + selectQ.nodes.length * 200,
            y: 50
          };
          const updatedQuery: SelectQuery = { ...selectQ, nodes: [...selectQ.nodes, newNode] };
          store.setQueries(store.queries.map((q: Query) => (q.id === updatedQuery.id ? updatedQuery : q)));
          setActiveObject(updatedQuery);
          setIsDirty(true);
          ui.addToast(`Tabelle "${unusedTable.name}" zur Abfrage hinzugefügt.`, 'success');
        }
      }
      return true;
    }

    case 'query_open_join_props':
    case 'query_open_parameters_modal':
    case 'query_open_export_modal':
    case 'query_open_criteria_helper':
    case 'query_add_calculated_field':
    case 'query_open_window_functions':
    case 'query_open_cte_builder':
    case 'query_open_set_operations':
    case 'query_open_explain_plan': {
      const targetQuery = getTargetQuery(activeObject, currentView, store);
      if (currentView.type !== 'query_designer' && targetQuery) {
        handleSetView({ type: 'query_designer', queryId: targetQuery.id });
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('query-designer-action', { detail: { action } }));
        }, 120);
      } else {
        window.dispatchEvent(new CustomEvent('query-designer-action', { detail: { action } }));
      }
      return true;
    }

    case 'query_toggle_distinct': {
      const rawQuery = getTargetQuery(activeObject, currentView, store);
      if (rawQuery && rawQuery.type === 'SELECT') {
        const selectQ = rawQuery as SelectQuery;
        const newDistinct = !selectQ.distinct;
        const updatedQuery: SelectQuery = { ...selectQ, distinct: newDistinct };
        store.setQueries(store.queries.map((q: Query) => (q.id === updatedQuery.id ? updatedQuery : q)));
        setActiveObject(updatedQuery);
        setIsDirty(true);
        ui.addToast(
          newDistinct ? 'Eindeutige Werte (DISTINCT) aktiviert.' : 'Eindeutige Werte (DISTINCT) deaktiviert.',
          'info'
        );
      }
      return true;
    }

    case 'query_export_as_view': {
      const targetQuery = getTargetQuery(activeObject, currentView, store);
      if (targetQuery) {
        let selectBody = 'SELECT 1';
        if (targetQuery.type === 'SELECT') {
          const sq = targetQuery as SelectQuery;
          selectBody = generateSqlSelect(
            sq.nodes || [],
            sq.columns || [],
            store.tables || [],
            store.relationships || [],
            store.backendConfig?.dbType,
            false,
            undefined,
            Boolean(sq.distinct)
          );
        }
        const safeViewName = targetQuery.name.replace(/[^a-zA-Z0-9_]/g, '_');
        const viewSql = `CREATE OR REPLACE VIEW "vw_${safeViewName}" AS\n${selectBody};`;
        try {
          void navigator.clipboard.writeText(viewSql);
          ui.addToast(`CREATE VIEW Skript für "${targetQuery.name}" in die Zwischenablage kopiert!`, 'success');
        } catch {
          ui.showMessage('SQL View Skript', viewSql, 'info');
        }
      }
      return true;
    }

    default:
      return false;
  }
};
