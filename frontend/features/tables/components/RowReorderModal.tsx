import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown, HelpCircle } from 'lucide-react';
import { Table } from '../../../types/index';

interface RowReorderModalProps {
  table: Table;
  pendingReorder: { srcIdx: number; targetIdx: number };
  selectedSortField: string;
  setSelectedSortField: (field: string) => void;
  reorderMethod: 'cascade' | 'swap' | 'only_this';
  setReorderMethod: (method: 'cascade' | 'swap' | 'only_this') => void;
  rememberReorderRule: boolean;
  setRememberReorderRule: (v: boolean) => void;
  onCreateSortOrderField: () => void;
  onExecuteReorder: (srcIdx: number, targetIdx: number, fieldName: string, method: 'cascade' | 'swap' | 'only_this') => void;
  onCancel: () => void;
}

export const RowReorderModal: React.FC<RowReorderModalProps> = ({
  table,
  pendingReorder,
  selectedSortField,
  setSelectedSortField,
  reorderMethod,
  setReorderMethod,
  rememberReorderRule,
  setRememberReorderRule,
  onCreateSortOrderField,
  onExecuteReorder,
  onCancel,
}) => {
  const { t } = useTranslation();
  const numericFields = table.fields.filter(
    (f) => f.type === 'INTEGER' || f.type === 'DECIMAL' || f.type === 'REAL'
  );

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center backdrop-blur-sm animate-in fade-in-30">
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-indigo-600 text-white p-5 flex items-center gap-3">
          <div className="p-2.5 bg-white/10 rounded-xl">
            <ArrowUpDown size={20} className="text-white" />
          </div>
          <div>
            <h3 className="text-base font-bold">{t('tables_ex.row_reorder.title')}</h3>
            <p className="text-xs text-indigo-100 mt-0.5">{t('tables_ex.row_reorder.subtitle')}</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-600 leading-relaxed">
            {t('tables_ex.row_reorder.moved_prefix')} <span className="font-bold text-slate-800">#{pendingReorder.srcIdx + 1}</span> {t('tables_ex.row_reorder.moved_mid')}{' '}
            <span className="font-bold text-slate-800">#{pendingReorder.targetIdx + 1}</span> {t('tables_ex.row_reorder.moved_suffix')}
          </p>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              {t('tables_ex.row_reorder.step1_label')}
            </label>

            {numericFields.length === 0 ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <HelpCircle size={14} /> {t('tables_ex.row_reorder.no_numeric_title')}
                </div>
                <p>{t('tables_ex.row_reorder.no_numeric_desc')}</p>
                <button
                  type="button"
                  onClick={onCreateSortOrderField}
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-1.5 px-3 rounded-lg transition-colors shadow-xs"
                >
                  {t('tables_ex.row_reorder.create_sort_order')}
                </button>
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <select
                  value={selectedSortField}
                  onChange={(e) => setSelectedSortField(e.target.value)}
                  className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                >
                  <option value="">{t('tables_ex.row_reorder.no_column_update')}</option>
                  {numericFields.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name} ({f.type})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onCreateSortOrderField}
                  className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl transition-colors"
                  title={t('tables_ex.row_reorder.new_column_tooltip')}
                >
                  {t('tables_ex.row_reorder.new_column_btn')}
                </button>
              </div>
            )}
          </div>

          {selectedSortField && (
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                {t('tables_ex.row_reorder.step2_label')}
              </label>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'cascade' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="cascade"
                    checked={reorderMethod === 'cascade'}
                    onChange={() => setReorderMethod('cascade')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">
                      {t('tables_ex.row_reorder.cascade_title')}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {t('tables_ex.row_reorder.cascade_desc')}
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'swap' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="swap"
                    checked={reorderMethod === 'swap'}
                    onChange={() => setReorderMethod('swap')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">{t('tables_ex.row_reorder.swap_title')}</span>
                    <span className="text-[10px] text-slate-500">
                      {t('tables_ex.row_reorder.swap_desc')}
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    reorderMethod === 'only_this' ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="reorder_method"
                    value="only_this"
                    checked={reorderMethod === 'only_this'}
                    onChange={() => setReorderMethod('only_this')}
                    className="mt-1 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">{t('tables_ex.row_reorder.only_this_title')}</span>
                    <span className="text-[10px] text-slate-500">
                      {t('tables_ex.row_reorder.only_this_desc')}
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
            <input
              type="checkbox"
              id="remember_reorder"
              checked={rememberReorderRule}
              onChange={(e) => setRememberReorderRule(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <label htmlFor="remember_reorder" className="text-xs text-slate-600 font-medium select-none cursor-pointer">
              {t('tables_ex.row_reorder.remember_label')}
            </label>
          </div>
        </div>

        <div className="bg-slate-50 px-6 py-4 flex justify-between items-center border-t border-slate-100 shrink-0">
          {localStorage.getItem(`table_reorder_rule_${table.id}`) && (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(`table_reorder_rule_${table.id}`);
                alert(t('tables_ex.row_reorder.rule_deleted_alert'));
              }}
              className="text-xs text-red-600 hover:text-red-800 underline font-medium"
            >
              {t('tables_ex.row_reorder.reset_rule')}
            </button>
          )}
          <div className="flex gap-2 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
            >
              {t('tables.common.cancel')}
            </button>
            <button
              type="button"
              onClick={() =>
                onExecuteReorder(
                  pendingReorder.srcIdx,
                  pendingReorder.targetIdx,
                  selectedSortField,
                  selectedSortField ? reorderMethod : 'cascade'
                )
              }
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors shadow-sm"
            >
              {t('tables_ex.row_reorder.save_apply')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
