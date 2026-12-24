import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Play,
  Eye,
  Code,
  Plus,
  Table as TableIcon,
  TableProperties,
  Sigma,
  Sliders,
  Sparkles,
  RefreshCw,
  FileSpreadsheet,
  FileCode,
  Layers,
  ArrowRightLeft,
  Filter,
  CheckSquare,
  HelpCircle,
  Database,
  Trash2,
  Calculator,
  Bot
} from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { useUIStore } from '../../../stores/useUIStore';
import { useProjectStore } from '../../../stores/useProjectStore';
import { Query } from '../../../types';

interface QueryDesignTabProps {
  onAction: (action: string, payload?: any) => void;
}

export const QueryDesignTab: React.FC<QueryDesignTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const store = useProjectStore();

  const { currentView, activeObject } = ui;
  const isQueryResults = currentView.type === 'query_results';
  const isQueryDesigner = currentView.type === 'query_designer';

  const query = (activeObject && 'type' in activeObject && 'columns' in activeObject ? activeObject as Query : null) ||
    (currentView.type === 'query_designer' || currentView.type === 'query_results'
      ? store.queries.find(q => q.id === currentView.queryId) || null
      : null);

  const isSelectQuery = query?.type === 'SELECT';

  return (
    <div className="flex gap-2 h-full items-stretch">
      {/* 1. Ergebnisse & Ansichten */}
      <RibbonGroup label={t('query_design_ribbon.group_results')}>
        <RibbonButton
          icon={<Play className="text-emerald-600 fill-emerald-500" />}
          label={t('query_design_ribbon.run')}
          onClick={() => onAction('query_run')}
          size="large"
          title={t('ribbonButtons.runTheQueryAndDisplayResults')}
        />

        <div className="flex flex-col gap-1 justify-center h-full min-w-[120px]">
          <button
            onClick={() => {
              if (query) {
                ui.setCurrentView({ type: 'query_designer', queryId: query.id });
              } else if (store.queries.length > 0) {
                ui.setCurrentView({ type: 'query_designer', queryId: store.queries[0].id });
              }
            }}
            className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs transition-colors text-left font-medium cursor-pointer ${
              isQueryDesigner
                ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 font-semibold'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={t('ribbonButtons.visualQueryDesignerWithQbeGrid')}
          >
            <Eye size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.design_view')}</span>
          </button>
          <button
            onClick={() => {
              if (query) {
                ui.setCurrentView({ type: 'query_results', queryId: query.id });
              } else if (store.queries.length > 0) {
                ui.setCurrentView({ type: 'query_results', queryId: store.queries[0].id });
              }
            }}
            className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs transition-colors text-left font-medium cursor-pointer ${
              isQueryResults
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 font-semibold'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={t('ribbonButtons.showLiveResults')}
          >
            <TableIcon size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.datasheet_view')}</span>
          </button>
          <button
            onClick={() => onAction('query_open_sql_view')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.viewOrEditGeneratedSql')}
          >
            <Code size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.sql_view')}</span>
          </button>
        </div>
      </RibbonGroup>

      {/* 2. Abfragetyp (Access Query Types & Make-Table) */}
      <RibbonGroup label={t('query_design_ribbon.group_type')}>
        <RibbonButton
          icon={<TableIcon className="text-blue-600 dark:text-blue-400" />}
          label={t('query_design_ribbon.select')}
          active={isSelectQuery}
          onClick={() => onAction('query_set_type_select')}
          size="large"
          title={t('ribbonButtons.selectRecordsForDisplay')}
        />

        <RibbonButton
          icon={<TableProperties className="text-teal-600 dark:text-teal-400" />}
          label={t('query_design_ribbon.make_table')}
          onClick={() => ui.setActiveWizard('maketable')}
          size="large"
          title={t('ribbonButtons.createAPermanentOrTemporaryTable')}
        />

        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[130px] border-r border-slate-200/50 dark:border-slate-700/60 pr-2">
          <button
            onClick={() => onAction('query_open_crosstab_wizard')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.crosstabWizardForMatrixAndPivot')}
          >
            <FileSpreadsheet size={13} className="text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.crosstab')}</span>
          </button>
          <button
            onClick={() => ui.setActiveWizard('append')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.appendQueryWizardInsertInto')}
          >
            <Plus size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.append')}</span>
          </button>
          <button
            onClick={() => ui.setActiveWizard('update')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.updateQueryWizardUpdate')}
          >
            <RefreshCw size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.update')}</span>
          </button>
        </div>

        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[125px]">
          <button
            onClick={() => ui.setActiveWizard('delete')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-800 dark:hover:text-rose-300 transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.deleteQueryWizardDeleteFrom')}
          >
            <Trash2 size={13} className="text-rose-500 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.delete')}</span>
          </button>
          <button
            onClick={() => ui.setActiveWizard('duplicate')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.findDuplicatesWizard')}
          >
            <Layers size={13} className="text-blue-500 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.duplicates')}</span>
          </button>
          <button
            onClick={() => ui.setActiveWizard('inconsistency')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.findOrphanedRecords')}
          >
            <HelpCircle size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.inconsistency')}</span>
          </button>
        </div>
      </RibbonGroup>

      {/* 3. Abfrage-Setup & Entwurf */}
      <RibbonGroup label={t('query_design_ribbon.group_setup')}>
        <RibbonButton
          icon={<Sigma className="text-indigo-600 dark:text-indigo-400" />}
          label={t('query_design_ribbon.totals')}
          onClick={() => onAction('query_toggle_totals')}
          size="large"
          title={t('ribbonButtons.toggleTheTotalsRowInThe')}
        />

        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[130px] border-r border-slate-200/50 dark:border-slate-700/60 pr-2">
          <button
            onClick={() => onAction('query_add_table_node')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.addATableToTheVisual')}
          >
            <Plus size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.add_table')}</span>
          </button>
          <button
            onClick={() => onAction('query_add_calculated_field')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.insertACalculatedFieldInThe')}
          >
            <Calculator size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.calc_field')}</span>
          </button>
          <button
            onClick={() => onAction('query_open_join_props')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.configureJoinsInnerLeftRight')}
          >
            <ArrowRightLeft size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.join_types')}</span>
          </button>
        </div>

        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[130px]">
          <button
            onClick={() => onAction('query_open_parameters_modal')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.defineParametersSuchAsEnterCustomer')}
          >
            <Sliders size={13} className="text-amber-500 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.parameters')}</span>
          </button>
          <button
            onClick={() => onAction('query_toggle_distinct')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.excludeDuplicatesSelectDistinct')}
          >
            <CheckSquare size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.distinct')}</span>
          </button>
          <button
            onClick={() => onAction('query_open_criteria_helper')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.expressionWizardForWhereConditions')}
          >
            <Sparkles size={13} className="text-purple-500 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.criteria_helper')}</span>
          </button>
        </div>
      </RibbonGroup>

      {/* 4. Analytik & SQL-Mächtigkeit */}
      <RibbonGroup label={t('query_design_ribbon.group_analytics')}>
        <RibbonButton
          icon={<Sliders className="text-blue-600 dark:text-blue-400" />}
          label={t('query_design_ribbon.window_fn')}
          onClick={() => onAction('query_open_window_functions')}
          title={t('ribbonButtons.overPartitionByOrderByRow')}
        />
        <RibbonButton
          icon={<Layers className="text-purple-600 dark:text-purple-400" />}
          label={t('query_design_ribbon.cte_recursion')}
          onClick={() => onAction('query_open_cte_builder')}
          title={t('ribbonButtons.withClausesAndRecursiveUnionAll')}
        />
        <RibbonButton
          icon={<ArrowRightLeft className="text-teal-600 dark:text-teal-400" />}
          label={t('query_design_ribbon.union_sets')}
          onClick={() => onAction('query_open_set_operations')}
          title={t('ribbonButtons.setOperators')}
        />
        <RibbonButton
          icon={<Filter className="text-amber-500" />}
          label={t('query_design_ribbon.explain_plan')}
          onClick={() => onAction('query_open_explain_plan')}
          title={t('ribbonButtons.showQueryCostsAndMissingIndex')}
        />
      </RibbonGroup>

      {/* 5. Konvertierung, KI & Export */}
      <RibbonGroup label={t('query_design_ribbon.group_export')} isLast>
        <RibbonButton
          icon={<FileCode className="text-purple-600 dark:text-purple-400" />}
          label={t('query_design_ribbon.access_sql')}
          onClick={() => onAction('query_open_access_converter')}
          size="large"
          title={t('ribbonButtons.convertAccessSqlToPostgresqlSqlite')}
        />

        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[130px]">
          <button
            onClick={() => onAction('query_export_as_view')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.generateACreateViewScriptFrom')}
          >
            <Database size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.as_view')}</span>
          </button>
          <button
            onClick={() => onAction('query_open_export_modal')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.exportQueryAsJsonSqlReact')}
          >
            <FileSpreadsheet size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.export_btn')}</span>
          </button>
          <button
            onClick={() => {
              ui.setAiCopilotTab('query');
              ui.setShowAiCopilotModal(true);
            }}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 font-semibold transition-colors text-left cursor-pointer"
            title={t('ribbonButtons.openAiQueryAssistant')}
          >
            <Bot size={13} className="text-indigo-500 shrink-0" />
            <span className="truncate">{t('query_design_ribbon.ai_copilot')}</span>
          </button>
        </div>
      </RibbonGroup>
    </div>
  );
};

