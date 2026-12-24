import React from 'react';
import { useTranslation } from 'react-i18next';
import { Settings2, Shield, Trash2 } from 'lucide-react';
import { FormElement, Table } from '../../../../types/index';
import { RegexRuleBuilder } from '../RegexRuleBuilder';
import { CommaSeparatedInput } from './propertyUtils';

interface ElementRulesSectionProps {
  selectedElement: FormElement;
  sourceTable?: Table;
  onPropertyChange: (key: keyof FormElement, value: any) => void;
}

export const ElementRulesSection: React.FC<ElementRulesSectionProps> = ({
  selectedElement,
  sourceTable,
  onPropertyChange,
}) => {
  const { t } = useTranslation();
  return (
    <>
      <div>
        <label className="block font-bold text-slate-700 mb-1">CSS Klassen (Tailwind)</label>
        <textarea
          value={selectedElement.className || ''}
          onChange={(e) => onPropertyChange('className', e.target.value)}
          className="w-full border border-slate-300 rounded p-1.5 h-20 font-mono text-xs"
          placeholder="z.B. p-4 bg-gray-100"
        />
      </div>

      <div className="border border-indigo-200 bg-indigo-50 rounded p-2 text-xs space-y-2">
        <div className="font-bold text-indigo-800 flex items-center gap-1">
          <Shield size={12} /> Sichtbarkeit (Rollen)
        </div>
        <CommaSeparatedInput
          placeholder="admin, user (kommagetrennt)"
          value={selectedElement.allowedRoles || []}
          onChange={(roles) => onPropertyChange('allowedRoles', roles.length > 0 ? roles : undefined)}
          className="w-full border p-1 rounded bg-white text-xs"
        />
      </div>

      <div className="border border-emerald-200 bg-emerald-50/50 rounded p-2 text-xs space-y-2">
        <div className="font-bold text-emerald-800 flex items-center gap-1">
          <Shield size={12} /> Validierungsregeln
        </div>
        <div className="space-y-2">
          {(selectedElement.validationRules || []).map((rule, rIdx) => (
            <div key={rule.id || rIdx} className="bg-white p-2.5 rounded border border-emerald-200 space-y-2 shadow-2xs">
              <div className="flex justify-between items-center font-bold text-[11px] text-slate-700">
                <span className="text-emerald-800 font-mono">Regel #{rIdx + 1}</span>
                <button
                  onClick={() => {
                    const updated = (selectedElement.validationRules || []).filter((_, i) => i !== rIdx);
                    onPropertyChange('validationRules', updated);
                  }}
                  className="text-rose-500 hover:text-rose-700 p-0.5 rounded hover:bg-rose-50"
                  title={t('tables.kanban.delete_rule')}
                >
                  <Trash2 size={12} />
                </button>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-600">Regel-Typ:</label>
                <select
                  value={rule.type}
                  onChange={(e) => {
                    const updated = [...(selectedElement.validationRules || [])];
                    updated[rIdx] = { ...updated[rIdx], type: e.target.value as any };
                    onPropertyChange('validationRules', updated);
                  }}
                  className="w-full border border-slate-300 rounded p-1 text-[11px] bg-white text-slate-800 font-medium"
                >
                  <option value="required">Pflichtfeld (Required)</option>
                  <option value="min">Mindestwert (Min Value)</option>
                  <option value="max">Höchstwert (Max Value)</option>
                  <option value="regex">Regulärer Ausdruck (RegEx)</option>
                  <option value="custom_js">Benutzerdefiniertes JS (Custom JS)</option>
                </select>
              </div>

              {rule.type === 'min' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Mindestwert:</label>
                  <input
                    type="number"
                    placeholder="z.B. 0 oder 18"
                    value={rule.minValue !== undefined ? rule.minValue : ''}
                    onChange={(e) => {
                      const updated = [...(selectedElement.validationRules || [])];
                      updated[rIdx] = {
                        ...updated[rIdx],
                        minValue: e.target.value === '' ? undefined : Number(e.target.value),
                      };
                      onPropertyChange('validationRules', updated);
                    }}
                    className="w-full border border-slate-300 p-1 rounded text-[11px]"
                  />
                </div>
              )}

              {rule.type === 'max' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Höchstwert:</label>
                  <input
                    type="number"
                    placeholder="z.B. 100 oder 9999"
                    value={rule.maxValue !== undefined ? rule.maxValue : ''}
                    onChange={(e) => {
                      const updated = [...(selectedElement.validationRules || [])];
                      updated[rIdx] = {
                        ...updated[rIdx],
                        maxValue: e.target.value === '' ? undefined : Number(e.target.value),
                      };
                      onPropertyChange('validationRules', updated);
                    }}
                    className="w-full border border-slate-300 p-1 rounded text-[11px]"
                  />
                </div>
              )}

              {rule.type === 'regex' && (
                <RegexRuleBuilder
                  rule={rule}
                  onUpdate={(updates) => {
                    const updated = [...(selectedElement.validationRules || [])];
                    updated[rIdx] = { ...updated[rIdx], ...updates };
                    onPropertyChange('validationRules', updated);
                  }}
                />
              )}

              {rule.type === 'custom_js' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                    JS-Prüfcode (return true/false):
                  </label>
                  <textarea
                    rows={2}
                    placeholder="return value && value.length >= 5;"
                    value={rule.customJsCode || ''}
                    onChange={(e) => {
                      const updated = [...(selectedElement.validationRules || [])];
                      updated[rIdx] = { ...updated[rIdx], customJsCode: e.target.value };
                      onPropertyChange('validationRules', updated);
                    }}
                    className="w-full border border-slate-300 p-1 rounded text-[11px] font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Fehlermeldung:</label>
                <input
                  type="text"
                  placeholder="Benutzerdefinierte Fehlermeldung"
                  value={rule.errorMessage || ''}
                  onChange={(e) => {
                    const updated = [...(selectedElement.validationRules || [])];
                    updated[rIdx] = { ...updated[rIdx], errorMessage: e.target.value };
                    onPropertyChange('validationRules', updated);
                  }}
                  className="w-full border border-slate-300 p-1 rounded text-[11px]"
                />
              </div>
            </div>
          ))}
          <button
            onClick={() => {
              const newRule = {
                id: crypto.randomUUID(),
                fieldId: selectedElement.fieldId || selectedElement.id,
                type: 'required' as const,
                errorMessage: 'Dieses Feld darf nicht leer sein.',
              };
              onPropertyChange('validationRules', [...(selectedElement.validationRules || []), newRule]);
            }}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded p-1.5 text-[11px] font-bold shadow-2xs transition-colors"
          >
            {t('formButtons.addValidationRule')}
          </button>
        </div>
      </div>

      <div className="border border-amber-200 bg-amber-50 rounded p-2 text-xs space-y-2">
        <div className="font-bold text-amber-800 flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Settings2 size={12} /> Bedingte Anzeige (Sichtbarkeit)
          </span>
          {selectedElement.visibilityCondition && (
            <button
              onClick={() => onPropertyChange('visibilityCondition', undefined)}
              className="text-rose-500 hover:text-rose-700 font-normal text-[10px]"
            >
              {t('ribbonButtons.reset')}
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          <div>
            <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Abhängiges Quellfeld:</label>
            <select
              value={selectedElement.visibilityCondition?.fieldId || ''}
              onChange={(e) =>
                onPropertyChange('visibilityCondition', {
                  fieldId: e.target.value,
                  operator: selectedElement.visibilityCondition?.operator || 'eq',
                  value: selectedElement.visibilityCondition?.value || '',
                })
              }
              className="w-full border border-amber-300 rounded p-1 text-[11px] bg-white text-slate-800"
            >
              <option value="">-- Kein abhängiges Feld --</option>
              {sourceTable?.fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.type})
                </option>
              ))}
            </select>
          </div>

          {selectedElement.visibilityCondition?.fieldId && (
            <>
              <div>
                <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Bedingung / Operator:</label>
                <select
                  value={selectedElement.visibilityCondition?.operator || 'eq'}
                  onChange={(e) =>
                    onPropertyChange('visibilityCondition', {
                      ...selectedElement.visibilityCondition,
                      operator: e.target.value as any,
                      fieldId: selectedElement.visibilityCondition?.fieldId || '',
                      value: selectedElement.visibilityCondition?.value || '',
                    })
                  }
                  className="w-full border border-amber-300 p-1 rounded text-[11px] bg-white text-slate-800"
                >
                  <option value="eq">Gleich (=)</option>
                  <option value="neq">Ungleich (!=)</option>
                  <option value="contains">Enthält Text</option>
                  <option value="gt">Größer als (&gt;)</option>
                  <option value="gte">Größer oder gleich (&gt;=)</option>
                  <option value="lt">Kleiner als (&lt;)</option>
                  <option value="lte">Kleiner oder gleich (&lt;=)</option>
                  <option value="empty">Ist leer (NULL/leer)</option>
                  <option value="not_empty">Ist nicht leer</option>
                </select>
              </div>

              {selectedElement.visibilityCondition?.operator !== 'empty' &&
                selectedElement.visibilityCondition?.operator !== 'not_empty' && (
                  <div>
                    <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Vergleichswert:</label>
                    <input
                      type="text"
                      placeholder="z.B. Ja, Aktiv, 100, etc."
                      value={selectedElement.visibilityCondition?.value || ''}
                      onChange={(e) =>
                        onPropertyChange('visibilityCondition', {
                          ...selectedElement.visibilityCondition,
                          value: e.target.value,
                          fieldId: selectedElement.visibilityCondition?.fieldId || '',
                          operator: selectedElement.visibilityCondition?.operator || 'eq',
                        })
                      }
                      className="w-full border border-amber-300 p-1 rounded text-[11px] bg-white"
                    />
                  </div>
                )}
            </>
          )}
        </div>
      </div>
    </>
  );
};
