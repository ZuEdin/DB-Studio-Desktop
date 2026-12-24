import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal, Plus, Trash2, Filter, X, Check, RotateCcw } from 'lucide-react';
import { Field } from '../../../types/index';
import { AdvancedFilterRule, MatchMode, FilterOperator } from '../../../hooks/useDataFilter';

interface AdvancedFilterModalProps {
  fields: Field[];
  totalRecordsCount: number;
  filteredRecordsCount: number;
  rules: AdvancedFilterRule[];
  matchMode: MatchMode;
  onApply: (rules: AdvancedFilterRule[], mode: MatchMode) => void;
  onClose: () => void;
  onReset: () => void;
}

const OPERATOR_OPTIONS: { labelKey: string; value: FilterOperator; needsValue: boolean }[] = [
  { labelKey: 'tables_ex.adv_filter.op_contains', value: 'contains', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_equals', value: 'equals', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_not_equals', value: 'not_equals', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_starts_with', value: 'starts_with', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_ends_with', value: 'ends_with', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_greater_than', value: 'greater_than', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_greater_equal', value: 'greater_equal', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_less_than', value: 'less_than', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_less_equal', value: 'less_equal', needsValue: true },
  { labelKey: 'tables_ex.adv_filter.op_is_empty', value: 'is_empty', needsValue: false },
  { labelKey: 'tables_ex.adv_filter.op_is_not_empty', value: 'is_not_empty', needsValue: false },
];

export const AdvancedFilterModal: React.FC<AdvancedFilterModalProps> = ({
  fields,
  totalRecordsCount,
  filteredRecordsCount,
  rules: initialRules,
  matchMode: initialMatchMode,
  onApply,
  onClose,
  onReset
}) => {
  const { t } = useTranslation();
  const [localRules, setLocalRules] = useState<AdvancedFilterRule[]>(
    initialRules.length > 0 
      ? initialRules 
      : [{ id: crypto.randomUUID(), field: fields[0]?.name || '', operator: 'contains', value: '' }]
  );
  const [localMatchMode, setLocalMatchMode] = useState<MatchMode>(initialMatchMode);

  const handleAddRule = () => {
    setLocalRules(prev => [
      ...prev,
      { id: crypto.randomUUID(), field: fields[0]?.name || '', operator: 'contains', value: '' }
    ]);
  };

  const handleRemoveRule = (id: string) => {
    setLocalRules(prev => prev.filter(r => r.id !== id));
  };

  const handleUpdateRule = (id: string, updates: Partial<AdvancedFilterRule>) => {
    setLocalRules(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));
  };

  const handleSave = () => {
    // Filter out rules with empty values unless operator doesn't need value
    const validRules = localRules.filter(r => {
      const opConfig = OPERATOR_OPTIONS.find(o => o.value === r.operator);
      if (!opConfig?.needsValue) return true;
      return r.field && r.value.trim() !== '';
    });
    onApply(validRules, localMatchMode);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in-25">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600/30 rounded-lg border border-indigo-400/30">
              <SlidersHorizontal className="text-indigo-400" size={20} />
            </div>
            <div>
              <h2 className="font-bold text-base">{t('tables_ex.adv_filter.title')}</h2>
              <p className="text-xs text-slate-400">{t('tables_ex.adv_filter.subtitle')}</p>
            </div>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50">
          
          {/* Match Mode Toggle */}
          <div className="bg-white p-4 rounded-lg border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">{t('tables_ex.adv_filter.match_mode_label')}</span>
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setLocalMatchMode('AND')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                  localMatchMode === 'AND'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('tables_ex.adv_filter.mode_and')}
              </button>
              <button
                type="button"
                onClick={() => setLocalMatchMode('OR')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                  localMatchMode === 'OR'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('tables_ex.adv_filter.mode_or')}
              </button>
            </div>
          </div>

          {/* Filter Rules List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
              <span>{t('tables_ex.adv_filter.conditions_label')}</span>
              <span>{t('tables_ex.adv_filter.rules_count', { count: localRules.length })}</span>
            </div>

            {localRules.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-lg border border-dashed border-slate-300 text-slate-400 text-sm">
                {t('tables_ex.adv_filter.empty_hint')}
              </div>
            ) : (
              localRules.map((rule, idx) => {
                const opConfig = OPERATOR_OPTIONS.find(o => o.value === rule.operator);
                const needsValue = opConfig ? opConfig.needsValue : true;

                return (
                  <div key={rule.id} className="bg-white p-3 rounded-lg border border-slate-200 flex items-center gap-2 shadow-xs group animate-in fade-in-25">
                    <span className="text-xs font-mono font-bold text-slate-400 w-6 text-center">{idx + 1}.</span>
                    
                    {/* Spalte */}
                    <select
                      value={rule.field}
                      onChange={(e) => handleUpdateRule(rule.id, { field: e.target.value })}
                      className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-1"
                    >
                      {fields.map(f => (
                        <option key={f.id || f.name} value={f.name}>
                          {f.name} ({f.type})
                        </option>
                      ))}
                    </select>

                    {/* Operator */}
                    <select
                      value={rule.operator}
                      onChange={(e) => handleUpdateRule(rule.id, { operator: e.target.value as FilterOperator })}
                      className="text-xs bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-1"
                    >
                      {OPERATOR_OPTIONS.map(op => (
                        <option key={op.value} value={op.value}>{t(op.labelKey)}</option>
                      ))}
                    </select>

                    {/* Wert Input */}
                    {needsValue ? (
                      <input
                        type="text"
                        value={rule.value}
                        placeholder={t('tables_ex.adv_filter.value_placeholder')}
                        onChange={(e) => handleUpdateRule(rule.id, { value: e.target.value })}
                        className="text-xs bg-white border border-slate-300 rounded px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-1"
                      />
                    ) : (
                      <div className="flex-1 text-xs text-slate-400 italic px-2 py-1 bg-slate-100 rounded border border-slate-200">
                        {t('tables_ex.adv_filter.no_value_needed')}
                      </div>
                    )}

                    {/* Delete Rule */}
                    <button
                      type="button"
                      onClick={() => handleRemoveRule(rule.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                      title={t('tables_ex.adv_filter.remove_rule_tooltip')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })
            )}

            <button
              type="button"
              onClick={handleAddRule}
              className="w-full py-2.5 border-2 border-dashed border-indigo-200 hover:border-indigo-500 text-indigo-600 bg-indigo-50/50 hover:bg-indigo-50 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all"
            >
              <Plus size={14} /> {t('tables_ex.adv_filter.add_condition')}
            </button>
          </div>

          {/* Wildcard Info Tip */}
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-xs text-indigo-900 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-indigo-950">
              <span>{t('tables_ex.adv_filter.wildcard_title')}</span>
            </div>
            <p className="text-2xs text-indigo-800 leading-relaxed">
              {t('tables_ex.adv_filter.wildcard_desc')}
            </p>
          </div>

          {/* Summary Preview */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter size={15} className="text-amber-600" />
              <span>
                {t('tables_ex.adv_filter.base_count_prefix')} <strong>{totalRecordsCount}</strong> {t('tables_ex.adv_filter.base_count_suffix')}
              </span>
            </div>
            <span className="font-semibold text-indigo-900">
              {t('tables_ex.adv_filter.criteria_ready', { count: localRules.length })}
            </span>
          </div>

        </div>

        {/* Footer */}
        <div className="bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw size={14} /> {t('tables_ex.adv_filter.reset_filter')}
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              {t('tables.common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-md flex items-center gap-2 transition-colors"
            >
              <Check size={14} /> {t('tables_ex.adv_filter.apply_filter')}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
