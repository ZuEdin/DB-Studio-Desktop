import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Settings2 } from 'lucide-react';
import { FormElement } from '../../../../types/index';
import { parseBg, parseBorder, parseGap, parsePadding, updateContainerClass } from './propertyUtils';

interface ContainerLayoutSectionProps {
  selectedElement: FormElement;
  onPropertyChange: (key: keyof FormElement, value: any) => void;
}

const GRID_COLUMNS = [
  { col: 1, val: '1/12' },
  { col: 2, val: '1/6' },
  { col: 3, val: '1/4' },
  { col: 4, val: '1/3' },
  { col: 5, val: '5/12' },
  { col: 6, val: '1/2' },
  { col: 7, val: '7/12' },
  { col: 8, val: '2/3' },
  { col: 9, val: '3/4' },
  { col: 10, val: '5/6' },
  { col: 11, val: '11/12' },
  { col: 12, val: 'full' },
];

const WIDTH_PRESETS = [
  { label: '1/4 (25%)', val: '1/4' },
  { label: '1/3 (33%)', val: '1/3' },
  { label: '1/2 (50%)', val: '1/2' },
  { label: '2/3 (66%)', val: '2/3' },
  { label: '3/4 (75%)', val: '3/4' },
  { label: '100%', val: 'full' },
];

export const ContainerLayoutSection: React.FC<ContainerLayoutSectionProps> = ({
  selectedElement,
  onPropertyChange,
}) => {
  const { t } = useTranslation();
  const cls = selectedElement.className || '';
  const widthOrder = GRID_COLUMNS.map((c) => c.val);
  const currentIdx = selectedElement.width ? widthOrder.indexOf(selectedElement.width) : -1;

  return (
    <>
      {selectedElement.type === 'container' && (
        <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-3">
          <div className="font-bold text-slate-800 flex items-center gap-1 text-xs">
            <Settings2 size={12} /> Container Layout-Typ
          </div>
          <select
            value={
              cls.includes('grid-cols-12')
                ? 'grid-12'
                : cls.includes('grid-cols-3')
                  ? 'grid-3'
                  : cls.includes('grid-cols-2')
                    ? 'grid-2'
                    : cls.includes('flex-row')
                      ? 'flex-row'
                      : 'vertical'
            }
            onChange={(e) => {
              const val = e.target.value;
              let newClass = cls
                .replace(/grid\s+grid-cols-\d+/g, '')
                .replace(/flex\s+flex-row[^\s]*/g, '')
                .replace(/gap-\d+/g, '')
                .replace(/flex-wrap/g, '')
                .replace(/items-end/g, '')
                .trim();

              if (val === 'grid-12') newClass = `grid grid-cols-12 gap-4 ${newClass}`.trim();
              else if (val === 'grid-3') newClass = `grid grid-cols-3 gap-4 ${newClass}`.trim();
              else if (val === 'grid-2') newClass = `grid grid-cols-2 gap-4 ${newClass}`.trim();
              else if (val === 'flex-row') newClass = `flex flex-row gap-4 flex-wrap items-end ${newClass}`.trim();

              onPropertyChange('className', newClass);
            }}
            className="w-full border border-slate-300 rounded p-1.5 bg-white text-xs font-semibold"
          >
            <option value="vertical">Einspaltig (Vertikal gestapelt)</option>
            <option value="grid-12">Mehrspaltig (12-Spalten Grid)</option>
            <option value="grid-3">Mehrspaltig (3-Spalten Grid)</option>
            <option value="grid-2">Mehrspaltig (2-Spalten Grid)</option>
            <option value="flex-row">Flex-Reihe (Horizontal fließend)</option>
          </select>
          <p className="text-[10px] text-slate-400">
            Bestimmt, wie die Kind-Elemente innerhalb dieses Containers angeordnet werden.
          </p>

          <div className="border-t border-slate-200/80 my-2 pt-2.5 space-y-2">
            <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wider mb-1">
              Container-Styling (Optik)
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Hintergrund</label>
              <select
                value={parseBg(cls)}
                onChange={(e) =>
                  onPropertyChange(
                    'className',
                    updateContainerClass(cls, parseBorder(cls), e.target.value, parsePadding(cls), parseGap(cls))
                  )
                }
                className="w-full border border-slate-300 rounded p-1 bg-white text-xs font-medium text-slate-700"
              >
                <option value="none">Standard (Grau)</option>
                <option value="transparent">Transparent (Kein Hintergrund)</option>
                <option value="white">Weiß (White)</option>
                <option value="slate-50">Hellgrau (Slate)</option>
                <option value="indigo-50">Hellblau (Indigo)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Rahmen (Border)</label>
              <select
                value={parseBorder(cls)}
                onChange={(e) =>
                  onPropertyChange(
                    'className',
                    updateContainerClass(cls, e.target.value, parseBg(cls), parsePadding(cls), parseGap(cls))
                  )
                }
                className="w-full border border-slate-300 rounded p-1 bg-white text-xs font-medium text-slate-700"
              >
                <option value="none">Kein Rahmen (Rahmenlos)</option>
                <option value="dashed">Gestrichelt (Dashed)</option>
                <option value="solid">Durchgezogen (Solid)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Innenabstand (Padding)</label>
              <select
                value={parsePadding(cls)}
                onChange={(e) =>
                  onPropertyChange(
                    'className',
                    updateContainerClass(cls, parseBorder(cls), parseBg(cls), e.target.value, parseGap(cls))
                  )
                }
                className="w-full border border-slate-300 rounded p-1 bg-white text-xs font-medium text-slate-700"
              >
                <option value="p-0">Keiner (p-0)</option>
                <option value="p-1">Sehr klein (p-1)</option>
                <option value="p-2">Klein (p-2)</option>
                <option value="p-3">Mittel-klein (p-3)</option>
                <option value="p-4">Standard (p-4)</option>
                <option value="p-6">Groß (p-6)</option>
              </select>
            </div>

            {(cls.includes('grid') || cls.includes('flex')) && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Abstand (Spaltengröße / Gap)
                </label>
                <select
                  value={parseGap(cls)}
                  onChange={(e) =>
                    onPropertyChange(
                      'className',
                      updateContainerClass(cls, parseBorder(cls), parseBg(cls), parsePadding(cls), e.target.value)
                    )
                  }
                  className="w-full border border-slate-300 rounded p-1 bg-white text-xs font-medium text-slate-700"
                >
                  <option value="gap-0">Keiner (gap-0)</option>
                  <option value="gap-1">Sehr klein (gap-1 / 4px)</option>
                  <option value="gap-2">Klein (gap-2 / 8px)</option>
                  <option value="gap-3">Mittel (gap-3 / 12px)</option>
                  <option value="gap-4">Standard (gap-4 / 16px)</option>
                  <option value="gap-6">Groß (gap-6 / 24px)</option>
                </select>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
        <div className="flex items-center justify-between">
          <label className="block font-bold text-slate-700 text-xs flex items-center gap-1.5">
            <LayoutGrid size={13} className="text-indigo-600" />
            Spaltenbreite (Raster / Grid)
          </label>
          <span className="text-[10px] font-mono font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded">
            {selectedElement.width || 'auto'}
          </span>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] text-slate-500 font-medium">12-Spalten Raster:</div>
          <div className="grid grid-cols-12 gap-0.5 bg-slate-200 p-1 rounded border border-slate-300">
            {GRID_COLUMNS.map((item) => {
              const isActive = currentIdx !== -1 && item.col <= currentIdx + 1;
              return (
                <button
                  key={item.col}
                  type="button"
                  onClick={() => onPropertyChange('width', item.val)}
                  title={t('formButtons.span', { value: item.val, col: item.col })}
                  className={`h-6 rounded-xs text-[9px] font-bold transition-all flex items-center justify-center ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700'
                      : 'bg-white hover:bg-indigo-100 text-slate-500'
                  }`}
                >
                  {item.col}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] text-slate-500 font-medium">Schnellauswahl:</div>
          <div className="grid grid-cols-3 gap-1">
            {WIDTH_PRESETS.map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => onPropertyChange('width', preset.val)}
                className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors border ${
                  selectedElement.width === preset.val
                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200'
                }`}
              >
                {preset.val === 'full' ? t('formButtons.fullWidth') : preset.label}
              </button>
            ))}
          </div>
        </div>

        <select
          value={selectedElement.width || ''}
          onChange={(e) => onPropertyChange('width', e.target.value || undefined)}
          className="w-full border border-slate-300 rounded p-1.5 bg-white text-slate-700 font-medium text-xs mt-1"
        >
          <option value="">Standard (Automatisch)</option>
          <option value="full">Volle Breite (100% / col-span-12)</option>
          <option value="11/12">11/12 Breite (92% / col-span-11)</option>
          <option value="5/6">5/6 Breite (83% / col-span-10)</option>
          <option value="3/4">3/4 Breite (75% / col-span-9)</option>
          <option value="2/3">2/3 Breite (66% / col-span-8)</option>
          <option value="7/12">7/12 Breite (58% / col-span-7)</option>
          <option value="1/2">Hälfte (50% / col-span-6)</option>
          <option value="5/12">5/12 Breite (42% / col-span-5)</option>
          <option value="1/3">Ein Drittel (33% / col-span-4)</option>
          <option value="1/4">Ein Viertel (25% / col-span-3)</option>
          <option value="1/6">Ein Sechstel (16% / col-span-2)</option>
          <option value="1/12">Ein Zwölftel (8% / col-span-1)</option>
        </select>
      </div>
    </>
  );
};
