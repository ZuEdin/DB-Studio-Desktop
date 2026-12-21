import React from 'react';
import { useTranslation } from 'react-i18next';
import { Shield } from 'lucide-react';
import { Form, Table } from '../../../../types/index';
import { CommaSeparatedInput } from './propertyUtils';

interface FormOptionsSectionProps {
  form: Form;
  sourceTable?: Table;
  onFormPropertyChange: (key: keyof Form, value: any) => void;
  onToggleFullScreen: () => void;
  onToggleEditButton: () => void;
  onToggleTableSplitView: () => void;
}

export const FormOptionsSection: React.FC<FormOptionsSectionProps> = ({
  form,
  sourceTable,
  onFormPropertyChange,
  onToggleFullScreen,
  onToggleEditButton,
  onToggleTableSplitView,
}) => {
  const { t } = useTranslation();
  return (
    <div className="text-slate-500 text-sm space-y-4">
      <p className="italic">Kein Element ausgewählt.</p>
      <div className="pt-4 border-t border-slate-200">
        <p className="font-bold text-slate-700 mb-2">{t('forms.properties.formOptions')}</p>
        <label className="flex items-center gap-2 cursor-pointer mb-2">
          <input
            type="checkbox"
            checked={form.settings?.isFullScreen || false}
            onChange={onToggleFullScreen}
            className="rounded"
          />
          <span>Vollbild-Modus</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer mb-2">
          <input
            type="checkbox"
            checked={form.settings?.showEditToggle || false}
            onChange={onToggleEditButton}
            className="rounded"
          />
          <span>Bearbeiten-Toggle anzeigen</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer mb-2">
          <input
            type="checkbox"
            checked={form.settings?.showTableSplitView || false}
            onChange={onToggleTableSplitView}
            className="rounded"
          />
          <span>Tabelle &amp; Formular (Split View)</span>
        </label>

        {form.settings?.showTableSplitView && sourceTable && (
          <div className="mb-4 pl-4 py-2 bg-slate-50 border-l-2 border-slate-300 rounded-r-md space-y-2 text-xs">
            <div>
              <label className="block text-slate-600 font-bold mb-1">Anzeigefeld (Haupttitel)</label>
              <select
                value={form.settings?.splitViewDisplayFieldId || ''}
                onChange={(e) =>
                  onFormPropertyChange('settings', { ...form.settings, splitViewDisplayFieldId: e.target.value })
                }
                className="w-full border border-slate-300 rounded p-1.5 bg-white text-slate-700 font-medium"
              >
                <option value="">(Automatisch)</option>
                {sourceTable.fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 font-bold mb-1">Anzeigefeld (Untertitel)</label>
              <select
                value={form.settings?.splitViewSubtitleFieldId || ''}
                onChange={(e) =>
                  onFormPropertyChange('settings', { ...form.settings, splitViewSubtitleFieldId: e.target.value })
                }
                className="w-full border border-slate-300 rounded p-1.5 bg-white text-slate-700 font-medium"
              >
                <option value="">(Automatisch / Primärschlüssel)</option>
                {sourceTable.fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 cursor-pointer mb-4">
          <input
            type="checkbox"
            checked={form.settings?.hideNavigation || false}
            onChange={(e) =>
              onFormPropertyChange('settings', { ...form.settings, hideNavigation: e.target.checked })
            }
            className="rounded"
          />
          <span>Datensatznavigation ausblenden</span>
        </label>

        <div className="border border-indigo-200 bg-indigo-50 rounded p-2 text-xs space-y-2">
          <div className="font-bold text-indigo-800 flex items-center gap-1">
            <Shield size={12} /> Formular-Sichtbarkeit (Rollen)
          </div>
          <CommaSeparatedInput
            placeholder="admin, user (kommagetrennt)"
            value={form.allowedRoles || []}
            onChange={(roles) => {
              onFormPropertyChange('allowedRoles', roles.length > 0 ? roles : undefined);
            }}
            className="w-full border p-1 rounded bg-white text-xs"
          />
        </div>
      </div>
    </div>
  );
};
