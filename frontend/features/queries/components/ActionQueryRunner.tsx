import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionQuery, Table, DbType } from '../../../types';
import { Zap, Play, ShieldAlert, Check, X, ArrowRight, Database, AlertCircle, RefreshCw, PlusCircle, Trash2 } from 'lucide-react';
import { executeActionQuery } from '../utils/queryExecution';
import { useProjectStore } from '../../../stores/useProjectStore';

interface ActionQueryRunnerProps {
  query: ActionQuery;
  tables: Table[];
  dbType: DbType;
  onClose?: () => void;
}

export const ActionQueryRunner: React.FC<ActionQueryRunnerProps> = ({
  query,
  tables,
  dbType,
  onClose,
}) => {
  const { t } = useTranslation();
  const setTables = useProjectStore((state) => state.setTables);

  const [preview, setPreview] = useState<{
    tables: Table[];
    query: ActionQuery;
    result: ReturnType<typeof executeActionQuery>;
  } | null>(null);
  const [message, setMessage] = useState('');
  const current = preview?.tables === tables && preview.query === query ? preview.result : null;
  const dryRunDone = !!current && !current.error && current.affectedRows > 0;
  const executionMessage = current
    ? current.error || t('queries.action_runner.dry_run_msg', { count: current.affectedRows })
    : message;

  const targetTable = tables.find((t) => t.id === query.targetTableId);
  const sourceTable = query.type === 'INSERT' ? tables.find((t) => t.id === query.sourceTableId) : null;

  const handleDryRun = () => {
    setMessage('');
    setPreview({ query, tables, result: executeActionQuery(query, tables, []) });
  };

  const handleCommit = () => {
    if (!dryRunDone || !current || useProjectStore.getState().tables !== tables) return;
    setPreview(null);
    setTables(current.updatedTables);
    setMessage(t('queries.action_runner.commit_msg', { message: current.message }));
  };

  const getQueryTitle = () => {
    if (query.type === 'UPDATE') return t('queries.action_runner.title_update');
    if (query.type === 'INSERT') return t('queries.action_runner.title_insert');
    if (query.type === 'DELETE') return t('queries.action_runner.title_delete');
    return t('queries.action_runner.title_default');
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-white max-w-3xl mx-auto shadow-2xl my-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-lg">
            <Zap size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold">{getQueryTitle()}</h3>
            <p className="text-xs text-slate-400">{t('queries.action_runner.query_label')} <span className="text-white font-mono">{query.name}</span></p>
          </div>
        </div>
        {onClose && (
          <button title={t('tables.common.close')} onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg">
            <X size={18} />
          </button>
        )}
      </div>

      {/* Target Details */}
      <div className="grid grid-cols-2 gap-3 mb-5 text-xs">
        <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700">
          <span className="text-slate-400 font-semibold block mb-1">{t('queries.action_runner.target_table')}</span>
          <span className="font-mono text-emerald-400 font-bold text-sm">
            {targetTable?.name || query.targetTableId}
          </span>
          <span className="text-slate-500 block mt-0.5">{t('queries.action_runner.existing_records', { count: (targetTable?.data || []).length })}</span>
        </div>

        {query.type === 'INSERT' && (
          <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700">
            <span className="text-slate-400 font-semibold block mb-1">{t('queries.action_runner.source_table')}</span>
            <span className="font-mono text-indigo-400 font-bold text-sm">
              {sourceTable?.name || query.sourceTableId}
            </span>
            <span className="text-slate-500 block mt-0.5">{t('queries.action_runner.source_records', { count: (sourceTable?.data || []).length })}</span>
          </div>
        )}

        {query.type === 'UPDATE' && (
          <div className="bg-slate-800/80 p-3 rounded-lg border border-slate-700">
            <span className="text-slate-400 font-semibold block mb-1">{t('queries.action_runner.modifications')}</span>
            <span className="text-amber-400 font-mono">
              {t('queries.action_runner.field_assignments', { count: Object.keys(query.updateMap || {}).length })}
            </span>
          </div>
        )}
      </div>

      {/* Action Plan & Safety Guard */}
      <div className="bg-amber-950/40 border border-amber-800/60 rounded-lg p-3.5 mb-5 flex items-start gap-3 text-xs text-amber-200">
        <ShieldAlert size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-amber-300">{t('queries.action_runner.guard_title')}</p>
          <p className="text-amber-200/80 mt-0.5 leading-relaxed">
            {t('queries.action_runner.guard_desc_prefix')} <b>{t('queries.action_runner.guard_desc_bold')}</b> {t('queries.action_runner.guard_desc_suffix')}
          </p>
        </div>
      </div>

      {/* Execution Feedback */}
      {executionMessage && (
        <div role="status" className={current?.error ? "text-red-300 mb-5" : "text-emerald-300 mb-5 flex gap-2"}>
          {!current?.error && <Check size={16} />}
          <span>{executionMessage}</span>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex justify-between items-center pt-2 border-t border-slate-800">
        <button
          onClick={handleDryRun}
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-700 transition-colors"
        >
          <RefreshCw size={14} className="text-indigo-400" />
          {t('queries.action_runner.run_dry_run')}
        </button>

        <div className="flex gap-2">
          <button
            onClick={handleCommit}
            disabled={!dryRunDone}
            className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-bold text-white transition-all shadow-md ${
              dryRunDone
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-slate-700 opacity-50 cursor-not-allowed'
            }`}
          >
            <Play size={14} />
            {t('queries.action_runner.apply_now')}
          </button>
        </div>
      </div>
    </div>
  );
};
