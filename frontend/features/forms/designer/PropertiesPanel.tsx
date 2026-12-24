import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Edit3, Shield, Trash2 } from 'lucide-react';
import { Form, FormElement, Table } from '../../../types/index';
import { ButtonActionsSection } from './properties/ButtonActionsSection';
import { ContainerLayoutSection } from './properties/ContainerLayoutSection';
import { DropdownButtonSection } from './properties/DropdownButtonSection';
import { ElementRulesSection } from './properties/ElementRulesSection';
import { FieldWidgetSection } from './properties/FieldWidgetSection';
import { FormOptionsSection } from './properties/FormOptionsSection';

interface PropertiesPanelProps {
  form: Form;
  selectedElement: FormElement | null;
  allTables: Table[];
  allForms: Form[];
  onPropertyChange: (key: keyof FormElement, value: any) => void;
  onFormPropertyChange: (key: keyof Form, value: any) => void;
  onLookupPropertyChange: (key: string, value: any) => void;
  onSubformPermissionChange: (perm: string, val: boolean) => void;
  onDeleteSelected: () => void;
  onMoveElement?: (direction: 'up' | 'down') => void;
  onShowLookupModal: () => void;
  onToggleFullScreen: () => void;
  onToggleEditButton: () => void;
  onToggleTableSplitView: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  form,
  selectedElement,
  allTables,
  allForms,
  onPropertyChange,
  onFormPropertyChange,
  onLookupPropertyChange,
  onSubformPermissionChange,
  onDeleteSelected,
  onMoveElement,
  onShowLookupModal,
  onToggleFullScreen,
  onToggleEditButton,
  onToggleTableSplitView,
}) => {
  const { t } = useTranslation();
  const sourceTable = allTables.find((t) => t.id === form.sourceId);

  const availableSubforms = useMemo(() => {
    const list: { name: string; formId: string; table?: Table; elementId: string }[] = [];
    const walk = (el: FormElement) => {
      if (el.type === 'subform' && el.subform) {
        const subFormDef = allForms.find((f) => f.id === el.subform?.formId);
        const subTable = allTables.find((t) => t.id === subFormDef?.sourceId);
        list.push({
          name: el.label || subFormDef?.name || 'Subform',
          formId: el.subform.formId,
          table: subTable,
          elementId: el.id,
        });
      }
      if (el.children) el.children.forEach(walk);
    };
    if (form.layout) walk(form.layout);
    return list;
  }, [form.layout, allForms, allTables]);

  const targetLookupTable = useMemo(() => {
    if (!selectedElement?.lookup?.tableId) return null;
    return allTables.find((t) => t.id === selectedElement.lookup?.tableId) || null;
  }, [selectedElement?.lookup?.tableId, allTables]);

  const showLabelEditor =
    selectedElement &&
    (selectedElement.type === 'field' ||
      selectedElement.type === 'label' ||
      selectedElement.type === 'subform' ||
      selectedElement.type === 'tab_page');

  return (
    <div className="w-72 bg-white border-l border-slate-300 flex flex-col h-full overflow-y-auto">
      <div className="p-4 border-b border-slate-200 bg-slate-50">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Edit3 size={16} /> {t('forms.properties.propertiesTitle')}
        </h3>
      </div>

      <div className="p-4">
        {selectedElement ? (
          <div className="space-y-4 text-sm">
            <div className="font-mono text-xs text-slate-400">ID: {selectedElement.id.substring(0, 8)}...</div>

            {showLabelEditor && (
              <div className="space-y-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {selectedElement.type === 'label'
                      ? 'Text'
                      : selectedElement.type === 'tab_page'
                        ? 'Tab-Titel / Name'
                        : 'Beschriftung'}
                  </label>
                  <input
                    type="text"
                    value={selectedElement.label || ''}
                    onChange={(e) => onPropertyChange('label', e.target.value)}
                    className="w-full border border-slate-300 rounded p-1.5"
                  />
                </div>
                {selectedElement.type === 'field' && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      id="hide-label-checkbox"
                      type="checkbox"
                      checked={!!selectedElement.hideLabel}
                      onChange={(e) => onPropertyChange('hideLabel', e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                    />
                    <label htmlFor="hide-label-checkbox" className="text-xs font-semibold text-slate-700 cursor-pointer">
                      Beschriftung ausblenden (verbergen)
                    </label>
                  </div>
                )}
              </div>
            )}

            {selectedElement.type === 'field' && (
              <FieldWidgetSection
                form={form}
                selectedElement={selectedElement}
                allTables={allTables}
                allForms={allForms}
                sourceTable={sourceTable}
                availableSubforms={availableSubforms}
                targetLookupTable={targetLookupTable}
                onPropertyChange={onPropertyChange}
                onLookupPropertyChange={onLookupPropertyChange}
                onShowLookupModal={onShowLookupModal}
              />
            )}

            {selectedElement.type === 'subform' && selectedElement.subform && (
              <div className="border border-indigo-200 bg-indigo-50 rounded p-2 text-xs space-y-2">
                <div className="font-bold text-indigo-800 flex items-center gap-1">
                  <Shield size={12} /> Rechte
                </div>
                {['canAdd', 'canEdit', 'canDelete'].map((perm) => (
                  <label key={perm} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(selectedElement.subform as any)[perm] !== false}
                      onChange={(e) => onSubformPermissionChange(perm, e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span>{perm.replace('can', '')} erlauben</span>
                  </label>
                ))}
              </div>
            )}

            {selectedElement.type === 'button' && (
              <ButtonActionsSection
                selectedElement={selectedElement}
                allForms={allForms}
                onPropertyChange={onPropertyChange}
              />
            )}

            {selectedElement.type === 'dropdown_button' && (
              <DropdownButtonSection
                selectedElement={selectedElement}
                allForms={allForms}
                onPropertyChange={onPropertyChange}
              />
            )}

            <ContainerLayoutSection selectedElement={selectedElement} onPropertyChange={onPropertyChange} />

            <ElementRulesSection
              selectedElement={selectedElement}
              sourceTable={sourceTable}
              onPropertyChange={onPropertyChange}
            />

            {onMoveElement && (
              <div className="grid grid-cols-2 gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => onMoveElement('up')}
                  className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 p-2 rounded flex items-center justify-center gap-1 font-bold text-xs shadow-xs transition-colors"
                >
                  <ArrowUp size={14} /> {t('navigation.tree.move_up')}
                </button>
                <button
                  type="button"
                  onClick={() => onMoveElement('down')}
                  className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 p-2 rounded flex items-center justify-center gap-1 font-bold text-xs shadow-xs transition-colors"
                >
                  <ArrowDown size={14} /> {t('navigation.tree.move_down')}
                </button>
              </div>
            )}

            <button
              onClick={onDeleteSelected}
              className="w-full mt-4 bg-red-50 text-red-600 border border-red-200 p-2 rounded hover:bg-red-100 flex items-center justify-center gap-2"
            >
              <Trash2 size={14} /> {t('reports.freeformManager.deleteElement')}
            </button>
          </div>
        ) : (
          <FormOptionsSection
            form={form}
            sourceTable={sourceTable}
            onFormPropertyChange={onFormPropertyChange}
            onToggleFullScreen={onToggleFullScreen}
            onToggleEditButton={onToggleEditButton}
            onToggleTableSplitView={onToggleTableSplitView}
          />
        )}
      </div>
    </div>
  );
};
