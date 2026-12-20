import React from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../types';

interface DisplayPropertyTabProps {
  field: Field;
  isReadOnly: boolean;
  onUpdate: (updates: Partial<Field>) => void;
}

export const DisplayPropertyTab: React.FC<DisplayPropertyTabProps> = ({
  field,
  isReadOnly,
  onUpdate,
}) => {
  const { t } = useTranslation();
  return (
    <div className="p-4 space-y-4 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Renderer Type */}
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.renderer_label')}</label>
          <select
            value={field.rendererType || 'text'}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ rendererType: e.target.value as any })}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:ring-1 focus:ring-blue-500"
          >
            <option value="text">{t('tables.field_props.renderer_text')}</option>
            <option value="currency">{t('tables.field_props.renderer_currency')}</option>
            <option value="status_pill">{t('tables.field_props.renderer_status_pill')}</option>
            <option value="progress">{t('tables.field_props.renderer_progress')}</option>
            <option value="date">{t('tables.field_props.renderer_date')}</option>
            <option value="avatar">{t('tables.field_props.renderer_avatar')}</option>
            <option value="markdown">{t('tables.field_props.renderer_markdown')}</option>
          </select>
        </div>

        {/* Display Format Mask */}
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.format_mask')}</label>
          <input
            type="text"
            value={field.displayFormat || ''}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ displayFormat: e.target.value })}
            placeholder={t('tables.field_props.format_placeholder')}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono"
          />
        </div>
      </div>

      {/* Unit and Currency */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.unit_label')}</label>
          <input
            type="text"
            value={field.unit || ''}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ unit: e.target.value })}
            placeholder={t('tables.field_props.unit_placeholder')}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />
        </div>

        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.currency_label')}</label>
          <select
            value={field.currencySymbol || '€'}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ currencySymbol: e.target.value })}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          >
            <option value="€">{t('tables.field_props.currency_eur')}</option>
            <option value="$">{t('tables.field_props.currency_usd')}</option>
            <option value="CHF">{t('tables.field_props.currency_chf')}</option>
            <option value="£">{t('tables.field_props.currency_gbp')}</option>
          </select>
        </div>
      </div>

      {/* Inline Editing Toggle */}
      <div className="pt-2 border-t border-slate-200">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={field.inlineEditable !== false}
            disabled={isReadOnly || field.isPrimaryKey || field.isCalculated}
            onChange={(e) => onUpdate({ inlineEditable: e.target.checked })}
            className="rounded text-blue-600"
          />
          <span className="font-medium text-slate-700">
            {t('tables.field_props.inline_editable')}
          </span>
        </label>
      </div>
    </div>
  );
};
