import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Layers, Plus, Trash2 } from 'lucide-react';
import { Field, GroupLevel } from '../../../types/index';

interface ReportGroupingTabProps {
  sourceFields: Field[];
  groupLevels: GroupLevel[];
  onAddGroupLevel: (fieldId: string) => void;
  onRemoveGroupLevel: (index: number) => void;
  onToggleGroupHeader: (index: number) => void;
  onToggleGroupFooter: (index: number) => void;
  onMoveGroupLevel: (index: number, direction: 'up' | 'down') => void;
}

export const ReportGroupingTab: React.FC<ReportGroupingTabProps> = ({
  sourceFields,
  groupLevels,
  onAddGroupLevel,
  onRemoveGroupLevel,
  onToggleGroupHeader,
  onToggleGroupFooter,
  onMoveGroupLevel,
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
          <Layers size={14} /> {t('reports.groupingTab.title')}
        </h3>
        <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
          {t('reports.groupingTab.description')}
        </p>

        <div className="flex gap-2 mb-4">
          <select
            id="add-group-select"
            className="flex-1 border border-slate-300 rounded p-1.5 text-xs bg-white"
            defaultValue=""
          >
            <option value="" disabled>
              {t('reports.groupingTab.selectPlaceholder')}
            </option>
            {sourceFields
              .filter((f) => !groupLevels.some((g) => g.fieldId === f.id))
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
          </select>
          <button
            onClick={() => {
              const el = document.getElementById('add-group-select') as HTMLSelectElement;
              if (el && el.value) {
                onAddGroupLevel(el.value);
                el.value = '';
              }
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1"
          >
            <Plus size={14} /> {t('reports.add')}
          </button>
        </div>

        <div className="space-y-2">
          {groupLevels.map((group, idx) => (
            <div
              key={group.fieldId}
              className="p-3 bg-white border border-slate-200 rounded-lg shadow-2xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded font-mono">
                    {t('reports.levelN', { level: idx + 1 })}
                  </span>
                  <span className="font-bold text-slate-800 text-xs">{group.fieldName}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button title={t('reports.wizard.moveUp')}
                    onClick={() => onMoveGroupLevel(idx, 'up')}
                    disabled={idx === 0}
                    className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button title={t('reports.wizard.moveDown')}
                    onClick={() => onMoveGroupLevel(idx, 'down')}
                    disabled={idx === groupLevels.length - 1}
                    className="p-1 text-slate-400 hover:text-slate-600 disabled:opacity-30"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button title={t('reports.delete')}
                    onClick={() => onRemoveGroupLevel(idx)}
                    className="p-1 text-red-500 hover:bg-red-50 rounded"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="flex gap-4 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={group.showHeader !== false}
                    onChange={() => onToggleGroupHeader(idx)}
                    className="rounded text-blue-600"
                  />
                  <span>{t('reports.groupingTab.groupHeader')}</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={group.showFooter !== false}
                    onChange={() => onToggleGroupFooter(idx)}
                    className="rounded text-blue-600"
                  />
                  <span>{t('reports.groupingTab.groupFooter')}</span>
                </label>
              </div>
            </div>
          ))}

          {groupLevels.length === 0 && (
            <div className="p-4 border-2 border-dashed border-slate-200 text-center text-slate-400 text-xs rounded-lg">
              {t('reports.groupingTab.empty')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
