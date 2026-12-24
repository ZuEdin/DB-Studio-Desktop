import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Zap } from 'lucide-react';
import { Form, FormElement } from '../../../../types/index';
import { getSavedMacros } from '../../../logic/MacroEngine';

interface DropdownButtonSectionProps {
  selectedElement: FormElement;
  allForms: Form[];
  onPropertyChange: (key: keyof FormElement, value: any) => void;
}

export const DropdownButtonSection: React.FC<DropdownButtonSectionProps> = ({
  selectedElement,
  allForms,
  onPropertyChange,
}) => {
  const { t } = useTranslation();
  return (
    <div className="border border-indigo-200 bg-indigo-50/70 rounded-lg p-3 text-xs space-y-3">
      <div className="flex items-center justify-between border-b border-indigo-200 pb-2">
        <div className="flex items-center gap-1.5 font-bold text-indigo-900">
          <Zap size={15} className="text-indigo-600 fill-indigo-400" />
          <span>Dropdown-Schaltfläche (Menü)</span>
        </div>
      </div>

      <div>
        <label className="block font-bold text-slate-700 mb-1">Haupt-Beschriftung (Label)</label>
        <input
          type="text"
          value={selectedElement.label || ''}
          onChange={(e) => onPropertyChange('label', e.target.value)}
          placeholder="z.B. Aktionen"
          className="w-full border border-slate-300 rounded p-1.5 bg-white font-medium"
        />
      </div>

      <div className="border-t border-indigo-200 pt-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-indigo-900 text-xs uppercase tracking-wider">
            Unter-Buttons ({selectedElement.dropdownItems?.length || 0})
          </span>
          <button
            onClick={() => {
              const currentItems = selectedElement.dropdownItems || [];
              const newItem = {
                id: crypto.randomUUID(),
                label: `Aktion ${currentItems.length + 1}`,
                actions: [{ id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' }],
              };
              onPropertyChange('dropdownItems', [...currentItems, newItem]);
            }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-2 py-1 rounded text-[11px] flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
          >
            <Plus size={12} /> {t('backstage.addins.add_button')}
          </button>
        </div>

        {(!selectedElement.dropdownItems || selectedElement.dropdownItems.length === 0) && (
          <div className="p-3 bg-white border border-dashed border-indigo-200 rounded text-center text-slate-400 italic text-xs">
            Keine Unter-Buttons definiert. Klicken Sie oben auf &quot;Button hinzufügen&quot;.
          </div>
        )}

        {(selectedElement.dropdownItems || []).map((item, itemIdx) => (
          <div key={item.id} className="bg-white border border-indigo-200 rounded-lg p-2.5 shadow-2xs space-y-2">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-bold text-slate-700 text-xs flex items-center gap-1">
                <span className="w-4 h-4 bg-indigo-100 text-indigo-700 rounded-full inline-flex items-center justify-center text-[10px]">
                  {itemIdx + 1}
                </span>
                Unter-Button
              </span>
              <button
                onClick={() => {
                  const updated = (selectedElement.dropdownItems || []).filter((i) => i.id !== item.id);
                  onPropertyChange('dropdownItems', updated);
                }}
                className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors text-[11px] font-bold flex items-center gap-0.5"
                title={t('formButtons.deleteSubButton')}
              >
                <Trash2 size={13} /> {t('sharedBtns.remove')}
              </button>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Titel / Name</label>
              <input
                type="text"
                value={item.label || ''}
                onChange={(e) => {
                  const updated = [...(selectedElement.dropdownItems || [])];
                  updated[itemIdx] = { ...updated[itemIdx], label: e.target.value };
                  onPropertyChange('dropdownItems', updated);
                }}
                placeholder="z.B. Bericht drucken"
                className="w-full border border-slate-300 rounded p-1 text-xs font-semibold bg-white"
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-bold text-indigo-800 uppercase tracking-wider flex items-center justify-between">
                <span>Befehle &amp; Makros</span>
                <button
                  onClick={() => {
                    const updated = [...(selectedElement.dropdownItems || [])];
                    const currentActions = updated[itemIdx].actions || [];
                    updated[itemIdx] = {
                      ...updated[itemIdx],
                      actions: [
                        ...currentActions,
                        { id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' },
                      ],
                    };
                    onPropertyChange('dropdownItems', updated);
                  }}
                  className="text-indigo-600 hover:text-indigo-800 text-[10px] font-bold underline"
                >
                  {t('formButtons.addCommand')}
                </button>
              </div>

              {(item.actions || []).map((action, actIdx) => (
                <div key={action.id} className="bg-slate-50 border border-indigo-100 rounded p-1.5 space-y-1.5">
                  <div className="flex gap-1">
                    <select
                      value={action.actionType}
                      onChange={(e) => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = [...(updated[itemIdx].actions || [])];
                        actions[actIdx] = { ...actions[actIdx], actionType: e.target.value as any };
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="w-full border border-slate-300 rounded p-1 text-xs font-bold text-purple-800 bg-white"
                    >
                      <option value="RunMacro">⚡ Makro ausführen</option>
                      <option value="ShowToast">🔔 Toast anzeigen</option>
                      <option value="OpenModal">📋 Formular öffnen</option>
                      <option value="Navigate">↗️ Navigieren</option>
                    </select>
                    <button
                      onClick={() => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = (updated[itemIdx].actions || []).filter((a) => a.id !== action.id);
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="text-red-500 hover:bg-red-100 p-1 rounded"
                      title={t('formButtons.deleteCommand')}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {action.actionType === 'RunMacro' && (
                    <select
                      value={action.macroId || ''}
                      onChange={(e) => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = [...(updated[itemIdx].actions || [])];
                        actions[actIdx] = { ...actions[actIdx], macroId: e.target.value };
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="w-full border border-amber-300 rounded p-1 text-xs font-bold bg-amber-50 text-amber-950"
                    >
                      <option value="">-- Makro wählen --</option>
                      {getSavedMacros().map((m) => (
                        <option key={m.id} value={m.id}>
                          ⚡ {m.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {action.actionType === 'ShowToast' && (
                    <input
                      type="text"
                      placeholder="Nachricht..."
                      value={action.toastMessage || ''}
                      onChange={(e) => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = [...(updated[itemIdx].actions || [])];
                        actions[actIdx] = { ...actions[actIdx], toastMessage: e.target.value };
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="w-full border p-1 rounded text-xs bg-white"
                    />
                  )}

                  {action.actionType === 'OpenModal' && (
                    <select
                      value={action.modalId || ''}
                      onChange={(e) => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = [...(updated[itemIdx].actions || [])];
                        actions[actIdx] = { ...actions[actIdx], modalId: e.target.value };
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="w-full border p-1 rounded text-xs bg-white"
                    >
                      <option value="">Formular wählen...</option>
                      {allForms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {action.actionType === 'Navigate' && (
                    <input
                      type="text"
                      placeholder="/route/path"
                      value={action.routeUrl || ''}
                      onChange={(e) => {
                        const updated = [...(selectedElement.dropdownItems || [])];
                        const actions = [...(updated[itemIdx].actions || [])];
                        actions[actIdx] = { ...actions[actIdx], routeUrl: e.target.value };
                        updated[itemIdx] = { ...updated[itemIdx], actions };
                        onPropertyChange('dropdownItems', updated);
                      }}
                      className="w-full border p-1 rounded text-xs bg-white"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
