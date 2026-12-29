import React from 'react';
import { useTranslation } from 'react-i18next';
import { Zap } from 'lucide-react';
import { Form, FormElement } from '../../../../types/index';
import { getSavedMacros } from '../../../logic/MacroEngine';
import { useProjectStore } from '../../../../stores/useProjectStore';

interface ButtonActionsSectionProps {
  selectedElement: FormElement;
  allForms: Form[];
  onPropertyChange: (key: keyof FormElement, value: any) => void;
}

export const ButtonActionsSection: React.FC<ButtonActionsSectionProps> = ({
  selectedElement,
  allForms,
  onPropertyChange,
}) => {
  const { t } = useTranslation();
  const actionQueries = useProjectStore((s) =>
    s.queries.filter((q) => q.type === 'MAKE_TABLE' || q.type === 'INSERT' || q.type === 'UPDATE' || q.type === 'DELETE')
  );
  return (
    <div className="border border-purple-200 bg-purple-50/70 rounded-lg p-3 text-xs space-y-3">
      <div className="flex items-center gap-1.5 font-bold text-purple-900 border-b border-purple-200 pb-2">
        <Zap size={15} className="text-amber-500 fill-amber-400" />
        <span>Schaltfläche / Makro Steuerelement</span>
      </div>

      <div>
        <label className="block font-bold text-slate-700 mb-1">Beschriftung (Label)</label>
        <input
          type="text"
          value={selectedElement.label || ''}
          onChange={(e) => onPropertyChange('label', e.target.value)}
          placeholder="z.B. Makro ausführen"
          className="w-full border border-slate-300 rounded p-1.5 bg-white font-medium"
        />
      </div>

      <div className="font-bold text-purple-800 text-[11px] uppercase tracking-wider">Aktionen &amp; Flows</div>
      {(selectedElement.actions || []).map((action, actionIdx) => (
        <div key={action.id} className="bg-white border border-purple-200 rounded-md p-2 shadow-xs space-y-2">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Ereignis (Trigger)</label>
            <select
              value={action.trigger}
              onChange={(e) => {
                const newActions = [...(selectedElement.actions || [])];
                newActions[actionIdx] = { ...newActions[actionIdx], trigger: e.target.value as any };
                onPropertyChange('actions', newActions);
              }}
              className="w-full border border-slate-300 rounded p-1 text-xs font-semibold bg-slate-50"
            >
              <option value="OnClick">Bei Klick (OnClick)</option>
              <option value="OnChange">Bei Änderung (OnChange)</option>
              <option value="OnPageLoad">Beim Laden (OnPageLoad)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Aktions-Typ</label>
            <select
              value={action.actionType}
              onChange={(e) => {
                const newActions = [...(selectedElement.actions || [])];
                newActions[actionIdx] = { ...newActions[actionIdx], actionType: e.target.value as any };
                onPropertyChange('actions', newActions);
              }}
              className="w-full border border-slate-300 rounded p-1 text-xs font-bold text-purple-700 bg-white"
            >
              <option value="RunMacro">⚡ Makro ausführen</option>
              <option value="RunActionQuery">🛠️ Aktions- / Tabellenerstellungsabfrage ausführen</option>
              <option value="ShowToast">🔔 Toast / Nachricht anzeigen</option>
              <option value="OpenModal">📋 Formular / Modal öffnen</option>
              <option value="Navigate">↗️ Navigieren zu Route</option>
              <option value="ExecuteAPI">🌐 API Call ausführen</option>
              <option value="SetState">⚙️ Global State setzen</option>
            </select>
          </div>

          {action.actionType === 'RunActionQuery' && (
            <div className="p-2 bg-teal-50/80 rounded border border-teal-200 space-y-1.5">
              <label className="block text-[10px] font-bold text-teal-900">Auszuführende Abfrage:</label>
              <select
                value={action.queryId || ''}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], queryId: e.target.value };
                  onPropertyChange('actions', newActions);
                }}
                className="w-full border border-teal-300 rounded p-1 text-xs font-bold bg-white text-slate-800"
              >
                <option value="">-- Abfrage auswählen --</option>
                {actionQueries.map((aq) => (
                  <option key={aq.id} value={aq.id}>
                    [{aq.type}] {aq.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {action.actionType === 'RunMacro' && (
            <div className="p-2 bg-amber-50/80 rounded border border-amber-200 space-y-1.5">
              <label className="block text-[10px] font-bold text-amber-900">Auszuführendes Makro:</label>
              <select
                value={action.macroId || ''}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], macroId: e.target.value };
                  onPropertyChange('actions', newActions);
                }}
                className="w-full border border-amber-300 rounded p-1 text-xs font-bold bg-white text-slate-800"
              >
                <option value="">-- Makro auswählen --</option>
                {getSavedMacros().map((m) => (
                  <option key={m.id} value={m.id}>
                    ⚡ {m.name}
                  </option>
                ))}
              </select>
              {getSavedMacros().length === 0 && (
                <p className="text-[10px] text-amber-700 italic">
                  Keine Makros gefunden. Erstellen Sie Makros im Reiter &quot;Makros &amp; Logik&quot;.
                </p>
              )}
            </div>
          )}

          {action.actionType === 'ShowToast' && (
            <div className="space-y-1">
              <input
                type="text"
                placeholder="Nachricht..."
                value={action.toastMessage || ''}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], toastMessage: e.target.value };
                  onPropertyChange('actions', newActions);
                }}
                className="w-full border p-1 rounded"
              />
              <select
                value={action.toastType || 'success'}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], toastType: e.target.value as any };
                  onPropertyChange('actions', newActions);
                }}
                className="w-full border p-1 rounded"
              >
                <option value="success">Erfolg (Grün)</option>
                <option value="error">Fehler (Rot)</option>
                <option value="info">Info (Blau)</option>
              </select>
            </div>
          )}

          {action.actionType === 'OpenModal' && (
            <select
              value={action.modalId || ''}
              onChange={(e) => {
                const newActions = [...(selectedElement.actions || [])];
                newActions[actionIdx] = { ...newActions[actionIdx], modalId: e.target.value };
                onPropertyChange('actions', newActions);
              }}
              className="w-full border p-1 rounded"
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
                const newActions = [...(selectedElement.actions || [])];
                newActions[actionIdx] = { ...newActions[actionIdx], routeUrl: e.target.value };
                onPropertyChange('actions', newActions);
              }}
              className="w-full border p-1 rounded"
            />
          )}

          {action.actionType === 'SetState' && (
            <div className="flex gap-1">
              <input
                type="text"
                placeholder="State ID"
                value={action.stateVariableId || ''}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], stateVariableId: e.target.value };
                  onPropertyChange('actions', newActions);
                }}
                className="w-1/2 border p-1 rounded"
              />
              <input
                type="text"
                placeholder="Wert"
                value={action.stateValue || ''}
                onChange={(e) => {
                  const newActions = [...(selectedElement.actions || [])];
                  newActions[actionIdx] = { ...newActions[actionIdx], stateValue: e.target.value };
                  onPropertyChange('actions', newActions);
                }}
                className="w-1/2 border p-1 rounded"
              />
            </div>
          )}

          <button
            onClick={() => {
              const newActions = (selectedElement.actions || []).filter((a) => a.id !== action.id);
              onPropertyChange('actions', newActions);
            }}
            className="text-red-500 hover:bg-red-50 py-0.5 rounded text-[11px] font-bold w-full text-center"
          >
            {t('formButtons.removeAction')}
          </button>
        </div>
      ))}

      <button
        onClick={() => {
          const newActions = [
            ...(selectedElement.actions || []),
            { id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' },
          ];
          onPropertyChange('actions', newActions);
        }}
        className="text-purple-700 bg-purple-100 hover:bg-purple-200 w-full rounded-md py-1.5 font-bold shadow-2xs flex items-center justify-center gap-1 transition-colors"
      >
        <Zap size={14} /> {t('formButtons.addActionOrMacro')}
      </button>
    </div>
  );
};
