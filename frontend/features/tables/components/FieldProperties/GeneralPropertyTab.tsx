import { TypeOptions } from '../TypeOptions';
import { canUseMax, isInteger, sqlType, timePrecision, typeHint } from '../../../../config/sqlTypes';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Field, FieldType } from '../../../../types';
import { DATA_TYPES } from '../../../../config/dataTypes';

interface GeneralPropertyTabProps {
  db: string;
  strict?: boolean;
  field: Field;
  isReadOnly: boolean;
  onUpdate: (updates: Partial<Field>) => void;
}

export const GeneralPropertyTab: React.FC<GeneralPropertyTabProps> = ({
  db, strict, field,
  isReadOnly,
  onUpdate,
}) => {
  const { t } = useTranslation();
  const typeConfig = DATA_TYPES[field.type];
  const hint = typeHint(field.type,db);
  let declaration = '', problem = '';
  try { declaration = sqlType(field,db,strict); }
  catch (error) { problem = (error as Error).message; }

  return (
    <div className="p-4 space-y-4 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Field Name */}
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.field_name')}</label>
          <input
            type="text"
            value={field.name}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ name: e.target.value })}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Datatype Selection */}
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.data_type')}</label>
          <select
            value={field.type}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ type: e.target.value as FieldType })}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:ring-1 focus:ring-blue-500"
          >
            <TypeOptions db={db} strict={strict} current={field.type} />
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        {problem ? <span role="alert" className="text-red-700">{problem}</span> :
          <code className="rounded bg-slate-100 px-2 py-1 text-slate-800 break-all">{declaration}</code>}
        {hint && <span className="text-slate-600">{hint}</span>}
        {((db === 'MySQL' && isInteger(field.type)) || field.unsigned) &&
          <label><input type="checkbox" disabled={isReadOnly} checked={!!field.unsigned}
            onChange={e => onUpdate({ unsigned:e.target.checked })} /> UNSIGNED</label>}
        {(canUseMax(field.type,db) || field.maxLength) &&
          <label><input type="checkbox" disabled={isReadOnly} checked={!!field.maxLength}
            onChange={e => onUpdate({ maxLength:e.target.checked })} /> MAX</label>}
        {timePrecision(field.type,db) &&
          <label>Sekundenbruchteile <input className="w-16 border rounded p-1" type="number" min={0} max={db === 'MySQL' ? 6 : 7}
            disabled={isReadOnly} value={field.timePrecision ?? ''} placeholder="Auto"
            onChange={e => onUpdate({timePrecision: e.target.value === '' ? undefined : e.target.valueAsNumber})}/></label>}
        {field.type === 'FLOAT' && <label>Binärpräzision <input className="w-16 border rounded p-1" type="number" min={1} max={53}
          disabled={isReadOnly} value={field.precision ?? ''} placeholder="Auto"
          onChange={e => onUpdate({precision: e.target.value === '' ? undefined : e.target.valueAsNumber})}/></label>}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {!field.maxLength && (typeConfig?.hasLength || (db === 'MySQL' && field.type === 'BIT')) && (
          <div>
            <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.field_length')}</label>
            <input
              type="number"
              value={field.length ?? typeConfig.defaultLength ?? 1}
              disabled={isReadOnly}
              onChange={(e) => onUpdate({ length: parseInt(e.target.value, 10) || undefined })}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            />
          </div>
        )}

        {typeConfig?.hasPrecision && (
          <>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.precision')}</label>
              <input
                type="number"
                value={field.precision ?? typeConfig.defaultPrecision ?? 18}
                disabled={isReadOnly}
                onChange={(e) => onUpdate({ precision: parseInt(e.target.value, 10) || undefined })}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.scale')}</label>
              <input
                type="number"
                value={field.scale ?? typeConfig.defaultScale ?? 2}
                disabled={isReadOnly}
                onChange={(e) => onUpdate({ scale: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
              />
            </div>
          </>
        )}
      </div>

      {/* Default Value & Comment */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.default_value')}</label>
          <input
            type="text"
            value={field.defaultValue || ''}
            disabled={isReadOnly || field.isAutoIncrement || field.type === 'ROWVERSION'}
            onChange={(e) => onUpdate({ defaultValue: e.target.value })}
            placeholder={t('tables.field_props.default_placeholder')}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">{t('tables.field_props.comment_label')}</label>
          <input
            type="text"
            value={field.comment || ''}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ comment: e.target.value })}
            placeholder={t('tables.field_props.comment_placeholder')}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />
        </div>
      </div>

      {/* Constraints */}
      <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-200">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={field.isPrimaryKey || false}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ isPrimaryKey: e.target.checked, allowNull: !e.target.checked })}
            className="rounded text-blue-600"
          />
          <span className="font-medium text-slate-700">{t('tables.field_props.primary_key')}</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={field.allowNull !== false}
            disabled={isReadOnly || field.isPrimaryKey}
            onChange={(e) => onUpdate({ allowNull: e.target.checked })}
            className="rounded text-blue-600"
          />
          <span className="font-medium text-slate-700">{t('tables.field_props.allow_null')}</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={field.isUnique || false}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ isUnique: e.target.checked })}
            className="rounded text-blue-600"
          />
          <span className="font-medium text-slate-700">{t('tables.field_props.unique')}</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={field.isIndexed || false}
            disabled={isReadOnly}
            onChange={(e) => onUpdate({ isIndexed: e.target.checked })}
            className="rounded text-blue-600"
          />
          <span className="font-medium text-slate-700">{t('tables.field_props.indexed')}</span>
        </label>
      </div>
    </div>
  );
};
