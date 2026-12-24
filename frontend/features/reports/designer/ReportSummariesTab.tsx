import React from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, Plus, Trash2 } from 'lucide-react';
import { Field, ReportSummary } from '../../../types/index';

interface ReportSummariesTabProps {
  sourceFields: Field[];
  summaries: ReportSummary[];
  onAddSummary: (fieldId: string, calc: 'SUM' | 'COUNT' | 'AVG' | 'MIN' | 'MAX') => void;
  onRemoveSummary: (index: number) => void;
}

export const ReportSummariesTab: React.FC<ReportSummariesTabProps> = ({
  sourceFields,
  summaries,
  onAddSummary,
  onRemoveSummary,
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
          <Calculator size={14} /> {t('reports.summariesTab.title')}
        </h3>
        <p className="text-[11px] text-slate-500 mb-3">
          {t('reports.summariesTab.description')}
        </p>

        <div className="grid grid-cols-12 gap-2 mb-4 bg-slate-50 p-2.5 rounded border border-slate-200">
          <div className="col-span-6">
            <label className="block text-[10px] text-slate-500 mb-1 font-semibold">{t('reports.summariesTab.columnLabel')}</label>
            <select
              id="summary-field-select"
              className="w-full border border-slate-300 rounded p-1.5 text-xs bg-white"
            >
              {sourceFields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-4">
            <label className="block text-[10px] text-slate-500 mb-1 font-semibold">{t('reports.summariesTab.functionLabel')}</label>
            <select
              id="summary-calc-select"
              className="w-full border border-slate-300 rounded p-1.5 text-xs bg-white font-mono"
            >
              <option value="SUM">{t('reports.summariesTab.sumOption')}</option>
              <option value="COUNT">{t('reports.summariesTab.countOption')}</option>
              <option value="AVG">{t('reports.summariesTab.avgOption')}</option>
              <option value="MIN">{t('reports.summariesTab.minOption')}</option>
              <option value="MAX">{t('reports.summariesTab.maxOption')}</option>
            </select>
          </div>
          <div className="col-span-2 flex items-end">
            <button title={t('reports.add')}
              onClick={() => {
                const fieldEl = document.getElementById('summary-field-select') as HTMLSelectElement;
                const calcEl = document.getElementById('summary-calc-select') as HTMLSelectElement;
                if (fieldEl && fieldEl.value && calcEl) {
                  onAddSummary(fieldEl.value, calcEl.value as any);
                }
              }}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white p-1.5 rounded text-xs font-bold flex items-center justify-center"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {summaries.map((sum, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between shadow-2xs"
            >
              <div>
                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-bold rounded font-mono mr-2">
                  {sum.calculation}
                </span>
                <span className="text-xs font-bold text-slate-800">{sum.fieldName}</span>
              </div>
              <button title={t('reports.delete')}
                onClick={() => onRemoveSummary(idx)}
                className="p-1 text-red-500 hover:bg-red-50 rounded"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}

          {summaries.length === 0 && (
            <div className="p-4 border-2 border-dashed border-slate-200 text-center text-slate-400 text-xs rounded-lg">
              {t('reports.summariesTab.empty')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
