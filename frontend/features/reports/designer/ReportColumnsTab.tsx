import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Columns, Eye, EyeOff, GripVertical, Palette } from 'lucide-react';
import { Field, ReportColumn } from '../../../types/index';

interface ReportColumnsTabProps {
  columns: ReportColumn[];
  sourceFields: Field[];
  onSyncColumns: (cols: ReportColumn[]) => void;
  onUpdateColumnLabel: (index: number, label: string) => void;
  onChangeRenderType: (index: number, renderType: any) => void;
  onOpenFormatting: (index: number) => void;
}

export const ReportColumnsTab: React.FC<ReportColumnsTabProps> = ({
  columns,
  sourceFields,
  onSyncColumns,
  onUpdateColumnLabel,
  onChangeRenderType,
  onOpenFormatting,
}) => {
  const { t } = useTranslation();
  const [draggedColIndex, setDraggedColIndex] = useState<number | null>(null);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedColIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedColIndex === null || draggedColIndex === dropIndex) return;

    const newCols = columns.map((c) => ({ ...c }));
    const [movedCol] = newCols.splice(draggedColIndex, 1);
    newCols.splice(dropIndex, 0, movedCol);
    newCols.forEach((col, idx) => {
      col.order = idx;
    });

    onSyncColumns(newCols);
    setDraggedColIndex(null);
  };

  const toggleVisibility = (index: number) => {
    const newCols = columns.map((c, i) => (i === index ? { ...c, visible: !c.visible } : c));
    onSyncColumns(newCols);
  };

  return (
    <div>
      <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1">
        <Columns size={14} /> {t('reports.columnsTab.title')}
      </h3>
      <div className="space-y-2">
        {columns.map((col, idx) => (
          <div
            key={col.fieldId}
            draggable
            onDragStart={(e) => handleDragStart(e, idx)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => handleDrop(e, idx)}
            className={`flex items-center gap-2 p-2 rounded border transition-all ${
              col.visible ? 'bg-white border-slate-300' : 'bg-slate-50 border-slate-200 opacity-70'
            } ${draggedColIndex === idx ? 'opacity-50 border-blue-400 border-dashed' : ''}`}
          >
            <div className="cursor-move text-slate-400 hover:text-slate-600 p-1">
              <GripVertical size={14} />
            </div>
            <div className="flex-1 grid grid-cols-1 gap-1">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span className="truncate">
                  {sourceFields.find((f) => f.id === col.fieldId)?.name || '???'}
                </span>
                <select
                  value={col.renderType || 'text'}
                  onChange={(e) => onChangeRenderType(idx, e.target.value)}
                  className="bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 text-[10px] text-slate-700 font-sans"
                >
                  <option value="text">{t('reports.columnsTab.renderText')}</option>
                  <option value="currency">{t('reports.columnsTab.renderCurrency')}</option>
                  <option value="date">{t('reports.columnsTab.renderDate')}</option>
                  <option value="badge">{t('reports.columnsTab.renderBadge')}</option>
                  <option value="qrcode">{t('reports.columnsTab.renderQr')}</option>
                  <option value="barcode">{t('reports.columnsTab.renderBarcode')}</option>
                  <option value="image">{t('reports.columnsTab.renderImage')}</option>
                </select>
              </div>
              <input
                type="text"
                value={col.label}
                onChange={(e) => onUpdateColumnLabel(idx, e.target.value)}
                className="text-xs font-semibold px-2 py-1 border border-slate-200 rounded bg-white"
                placeholder={t('reports.columnsTab.labelPlaceholder')}
              />
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => toggleVisibility(idx)}
                className={`p-1.5 rounded transition-colors ${
                  col.visible ? 'text-blue-600 hover:bg-blue-50' : 'text-slate-400 hover:bg-slate-200'
                }`}
                title={col.visible ? t('reports.columnsTab.visibleTitle') : t('reports.columnsTab.hiddenTitle')}
              >
                {col.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
              <button
                onClick={() => onOpenFormatting(idx)}
                className={`p-1.5 rounded transition-colors ${
                  col.formattingRules && col.formattingRules.length > 0
                    ? 'text-amber-600 bg-amber-50'
                    : 'text-slate-400 hover:bg-slate-100'
                }`}
                title={t('reports.columnsTab.formattingTitle')}
              >
                <Palette size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
