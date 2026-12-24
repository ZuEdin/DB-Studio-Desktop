import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Form, Table, Query, FormElement, Relationship } from '../../types/index';
import { Code2, Grid3X3, Monitor, Redo2, Smartphone, Tablet, Undo2 } from 'lucide-react';
import { LinkSubformModal } from './components/LinkSubformModal';
import { LookupConfigModal } from './components/LookupConfigModal';
import { PropertiesPanel } from './designer/PropertiesPanel';
import { FormCodeExportModal } from './components/FormCodeExportModal';
import { FormPrintModal } from './components/FormPrintModal';
import { ConditionRulesBuilderModal } from './components/ConditionRulesBuilderModal';
import { FormulaEditorModal } from './components/FormulaEditorModal';
import { FieldRbacModal } from './components/FieldRbacModal';
import { FormEventRulesBuilderModal } from './components/FormEventRulesBuilderModal';
import { findElement, updateFormLayout, handleMoveElementDirect, handleDuplicateElement, handleWidthStep, deleteElementById } from './designer/formLayoutUtils';
import { useFormDragAndDrop } from './designer/useFormDragAndDrop';
import { FormCanvasElement } from './designer/FormCanvasElement';
import { FormToolboxSidebar } from './designer/FormToolboxSidebar';
import { FormUxLogicTab } from './designer/FormUxLogicTab';

interface FormDesignerViewProps {
  form: Form;
  allForms: Form[];
  allTables: Table[];
  queries: Query[];
  relationships: Relationship[];
  onFormChange: (form: Form) => void;
  actionTrigger?: { action: string; timestamp: number };
}

export const FormDesignerView: React.FC<FormDesignerViewProps> = ({
  form,
  allForms,
  allTables,
  queries,
  relationships,
  onFormChange,
  actionTrigger
}) => {
  const { t } = useTranslation();
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [showLookupModal, setShowLookupModal] = useState(false);
  const [showCodeExport, setShowCodeExport] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showFormulaModal, setShowFormulaModal] = useState(false);
  const [showRbacModal, setShowRbacModal] = useState(false);
  const [showLifecycleModal, setShowLifecycleModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'layout' | 'validation' | 'access_html'>('layout');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [showGridOverlay, setShowGridOverlay] = useState(false);
  const [undoStack, setUndoStack] = useState<Form[]>([]);
  const [redoStack, setRedoStack] = useState<Form[]>([]);
  const [activeDesignerTabs, setActiveDesignerTabs] = useState<Record<string, string>>({});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const applyFormChange = (nextForm: Form) => {
    setUndoStack((prev) => [...prev.slice(-29), form]);
    setRedoStack([]);
    onFormChange(nextForm);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, form]);
    onFormChange(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, form]);
    onFormChange(next);
  };

  const accessCustomHtml = (form as any).customHtml as string | undefined;

  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, [form.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedElementId) {
        e.preventDefault();
        handleDuplicateElement(form, selectedElementId, applyFormChange, setSelectedElementId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const mainFormTable = allTables.find((t) => t.id === form.sourceId);

  const displayedFields = useMemo(() => {
    if (!mainFormTable) return form.fields || [];
    const tableFields = mainFormTable.fields || [];
    const currentFields = form.fields || [];
    const existingFieldIds = new Set(currentFields.map((f) => f.fieldId));
    const missing = tableFields.filter((f) => !existingFieldIds.has(f.id));
    if (missing.length === 0) return currentFields;
    return [...currentFields, ...missing.map((f) => ({ fieldId: f.id, label: f.name }))];
  }, [form.fields, mainFormTable?.fields]);

  const tableFieldIdsString = JSON.stringify(mainFormTable?.fields?.map((f) => f.id) || []);
  const formFieldIdsString = JSON.stringify(form.fields?.map((f) => f.fieldId) || []);

  useEffect(() => {
    if (!mainFormTable) return;
    const tableFields = mainFormTable.fields || [];
    const currentFields = form.fields || [];
    const existingFieldIds = new Set(currentFields.map((f) => f.fieldId));
    const missing = tableFields.filter((f) => !existingFieldIds.has(f.id));
    if (missing.length > 0) {
      const merged = [...currentFields, ...missing.map((f) => ({ fieldId: f.id, label: f.name }))];
      onFormChange({ ...form, fields: merged });
    }
  }, [tableFieldIdsString, formFieldIdsString, form.id]);

  const {
    draggedElementId, dragOverTargetId, setDragOverTargetId,
    dropPosition, setDropPosition, linkingSubform, setLinkingSubform,
    handleDragStart, handleDropOnContainer, handleDropOnElement, handleLinkSubform
  } = useFormDragAndDrop({
    form,
    allForms,
    mainFormTable,
    activeDesignerTabs,
    onFormChange: applyFormChange
  });

  const handlePropertyChange = (key: keyof FormElement, value: any) => {
    if (!selectedElementId) return;
    updateFormLayout(
      form,
      (layout) => {
        const el = findElement(layout, selectedElementId);
        if (el) {
          (el as any)[key] = value;
          if (key === 'widgetType' && value === 'select' && !el.lookup) {
            const defaultTable = allTables.find((t) => t.id !== form.sourceId) || allTables[0];
            const pk = defaultTable?.fields.find((f) => f.isPrimaryKey) || defaultTable?.fields[0];
            const label = defaultTable?.fields.find((f) => !f.isPrimaryKey) || defaultTable?.fields[0];
            el.lookup = {
              tableId: defaultTable?.id || '',
              valueFieldId: pk?.id || '',
              labelFields: label ? [label.id] : []
            };
          }
        }
      },
      onFormChange
    );
  };

  const handleLookupSave = (newLookup: any) => {
    if (!selectedElementId) return;
    updateFormLayout(
      form,
      (layout) => {
        const el = findElement(layout, selectedElementId);
        if (el) {
          const defaultTable = allTables.find((t) => t.id !== form.sourceId) || allTables[0];
          const defaultLookup = {
            tableId: defaultTable?.id || '',
            valueFieldId: defaultTable?.fields.find((f) => f.isPrimaryKey)?.id || defaultTable?.fields[0]?.id || '',
            labelFields: []
          };
          el.lookup = { ...(el.lookup || defaultLookup), ...newLookup };
        }
      },
      onFormChange
    );
  };

  const deleteSelected = () => {
    if (!selectedElementId) return;
    deleteElementById(form, selectedElementId, onFormChange);
    setSelectedElementId(null);
  };

  useEffect(() => {
    if (!actionTrigger) return;
    const act = actionTrigger.action;
    if (act === 'form_rules_builder') { setShowRulesModal(true); return; }
    if (act === 'form_formula_editor') { setShowFormulaModal(true); return; }
    if (act === 'form_field_rbac') { setShowRbacModal(true); return; }
    if (act === 'form_lifecycle_hooks') { setShowLifecycleModal(true); return; }
    if (act === 'export_form' || act === 'form_export_code') { setShowCodeExport(true); return; }
    if (act === 'form_open_print') { setShowPrintModal(true); return; }
    if (act === 'form_duplicate') { if (selectedElementId) handleDuplicateElement(form, selectedElementId, onFormChange, setSelectedElementId); return; }
    if (act === 'form_delete') { deleteSelected(); return; }
    if (act === 'form_align_left' || act === 'form_align_right') {
      if (selectedElementId) updateFormLayout(form, (l) => { const el = findElement(l, selectedElementId); if (el) el.width = '1/2'; }, onFormChange);
      return;
    }
    if (act === 'form_match_width') {
      if (selectedElementId) updateFormLayout(form, (l) => { const el = findElement(l, selectedElementId); if (el) el.width = 'full'; }, onFormChange);
      return;
    }

    updateFormLayout(form, (layout) => {
      let target = selectedElementId ? findElement(layout, selectedElementId) : layout;
      if (target && target.type !== 'container' && target.type !== 'tab_page' && target.type !== 'collapse_section') target = layout;
      if (!target) target = layout;

      const newId = crypto.randomUUID();
      const newEl: FormElement = { id: newId, type: 'container', children: [] };
      if (act === 'form_add_label') { newEl.type = 'label'; newEl.label = 'Neues Label'; newEl.className = 'font-bold text-lg mb-2'; }
      else if (act === 'form_add_text_input') { newEl.type = 'field'; newEl.fieldId = 'custom_text_' + Date.now(); newEl.label = 'Eingabefeld'; newEl.widgetType = 'text'; newEl.className = 'mb-3'; }
      else if (act === 'form_add_dropdown_input') { newEl.type = 'field'; newEl.fieldId = 'custom_select_' + Date.now(); newEl.label = 'Auswahlliste / Lookup'; newEl.widgetType = 'select'; newEl.className = 'mb-3'; }
      else if (act === 'form_add_checkbox_input') { newEl.type = 'field'; newEl.fieldId = 'custom_bool_' + Date.now(); newEl.label = 'Bestätigung / Checkbox'; newEl.widgetType = 'checkbox'; newEl.className = 'mb-3'; }
      else if (act === 'form_add_date_input') { newEl.type = 'field'; newEl.fieldId = 'custom_date_' + Date.now(); newEl.label = 'Datumsauswahl'; newEl.widgetType = 'date'; newEl.className = 'mb-3'; }
      else if (act === 'form_add_subform') {
        const others = allForms.filter((f) => f.id !== form.id);
        if (others.length > 0) { setLinkingSubform(others[0]); return; }
        newEl.type = 'subform'; newEl.label = 'Unterformular (Detail)';
        newEl.subform = { formId: '', masterLinkFieldId: '', childLinkFieldId: '', canAdd: true, canEdit: true, canDelete: true };
        newEl.className = 'mb-4 border border-blue-200 rounded p-3 bg-blue-50/30';
      } else if (act === 'form_add_button') {
        newEl.type = 'button'; newEl.label = '⚡ Makro ausführen';
        newEl.className = 'bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 px-4 rounded-lg shadow-sm cursor-pointer inline-flex items-center gap-2';
        newEl.actions = [{ id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' }];
      } else if (act === 'form_add_dropdown_button') {
        newEl.type = 'dropdown_button'; newEl.label = 'Aktionen';
        newEl.className = 'bg-slate-800 hover:bg-slate-900 text-white font-bold py-2 px-4 rounded-lg shadow-sm cursor-pointer inline-flex items-center gap-2 mb-4';
        newEl.dropdownItems = [
          { id: crypto.randomUUID(), label: '⚡ Makro 1 ausführen', actions: [{ id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' }] },
          { id: crypto.randomUUID(), label: '⚡ Makro 2 ausführen', actions: [{ id: crypto.randomUUID(), trigger: 'OnClick', actionType: 'RunMacro', macroId: '' }] }
        ];
      } else if (act === 'form_add_container') { newEl.type = 'container'; newEl.className = 'p-4 border border-dashed border-slate-300 rounded bg-slate-50 min-h-[60px]'; }
      else if (act === 'form_add_2col') {
        newEl.type = 'container'; newEl.className = 'grid grid-cols-12 gap-4';
        newEl.children = [
          { id: crypto.randomUUID(), type: 'container', width: '1/2', className: 'border border-dashed border-slate-300 p-2 min-h-[60px] rounded bg-slate-50/50', children: [] },
          { id: crypto.randomUUID(), type: 'container', width: '1/2', className: 'border border-dashed border-slate-300 p-2 min-h-[60px] rounded bg-slate-50/50', children: [] }
        ];
      } else if (act === 'form_add_tabs') {
        newEl.type = 'tabs'; newEl.className = 'my-4';
        newEl.children = [
          { id: 'tabpage_' + crypto.randomUUID(), type: 'tab_page', label: 'Registerkarte 1', children: [] },
          { id: 'tabpage_' + crypto.randomUUID(), type: 'tab_page', label: 'Registerkarte 2', children: [] }
        ];
      } else if (act === 'form_add_accordion') {
        newEl.type = 'accordion'; newEl.className = 'my-4 space-y-2';
        newEl.children = [
          { id: 'collapse_' + crypto.randomUUID(), type: 'collapse_section', label: '1. Allgemeine Projektdaten', isExpanded: true, children: [] },
          { id: 'collapse_' + crypto.randomUUID(), type: 'collapse_section', label: '2. Kaufmännische Vereinbarungen & VOB', isExpanded: false, children: [] }
        ];
      } else if (act === 'form_add_gaeb_picker') { newEl.type = 'field'; newEl.fieldId = 'gaeb_pos'; newEl.label = 'GAEB-Leistungskatalog & DIN 276'; newEl.widgetType = 'gaeb-picker'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_measurement_grid') { newEl.type = 'field'; newEl.fieldId = 'measurement_grid'; newEl.label = 'Aufmaß-Schnelleingabe'; newEl.widgetType = 'measurement-grid'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_four_eyes') { newEl.type = 'field'; newEl.fieldId = 'approval_status'; newEl.label = '4-Augen-Freigabe (VOB)'; newEl.widgetType = 'four-eyes-approval'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_signature') { newEl.type = 'field'; newEl.fieldId = 'signature'; newEl.label = 'Digitale Signatur'; newEl.widgetType = 'signature'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_photo_marker') { newEl.type = 'field'; newEl.fieldId = 'plan_marker'; newEl.label = 'Plan- & Mängel-Marker'; newEl.widgetType = 'photo-marker'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_din5008') { newEl.type = 'field'; newEl.fieldId = 'address_din5008'; newEl.label = 'DIN 5008 Anschrift'; newEl.widgetType = 'din5008-address'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_geolocation') { newEl.type = 'field'; newEl.fieldId = 'geo_location'; newEl.label = 'GPS-Standort'; newEl.widgetType = 'geolocation'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_barcode') { newEl.type = 'field'; newEl.fieldId = 'barcode_scan'; newEl.label = 'Barcode / QR-Code'; newEl.widgetType = 'barcode-scanner'; newEl.className = 'mb-4'; }
      else if (act === 'form_add_currency') { newEl.type = 'field'; newEl.fieldId = 'currency_calc'; newEl.label = 'Währung & Steuerrechner'; newEl.widgetType = 'currency'; newEl.className = 'mb-4'; }

      if (target && target.children) target.children.push(newEl);
    }, onFormChange);
  }, [actionTrigger]);

  const selectedEl = form.layout ? findElement(form.layout, selectedElementId || '') : null;

  return (
    <div className="h-full bg-slate-200 flex">
      {linkingSubform && (
        <LinkSubformModal mainForm={form} subForm={linkingSubform} onLink={handleLinkSubform} onClose={() => setLinkingSubform(null)} />
      )}
      {showLookupModal && selectedEl && (
        <LookupConfigModal
          allTables={allTables}
          queries={queries}
          initialConfig={selectedEl.lookup || { tableId: allTables.find((t) => t.id !== form.sourceId)?.id || allTables[0]?.id || '', valueFieldId: '', labelFields: [] }}
          onSave={(newLookup) => { handleLookupSave(newLookup); setShowLookupModal(false); }}
          onClose={() => setShowLookupModal(false)}
        />
      )}

      {/* Main Canvas */}
      <div className="flex-1 p-6 overflow-y-auto" onClick={() => setSelectedElementId(null)}>
        <div
          className={`mx-auto transition-all duration-200 ${
            previewViewport === 'mobile'
              ? 'max-w-[390px]'
              : previewViewport === 'tablet'
                ? 'max-w-[768px]'
                : 'max-w-5xl'
          }`}
        >
          <div className="bg-white min-h-[600px] shadow-lg rounded-lg overflow-hidden flex flex-col border border-slate-300">
            <div className="px-4 py-3 bg-slate-800 text-white font-bold flex justify-between items-center gap-3 flex-wrap shrink-0">
              <div className="flex gap-3 items-center flex-wrap">
                <span>{form.name}</span>
                <div className="flex bg-black/20 rounded p-1">
                  <button onClick={(e) => { e.stopPropagation(); setActiveTab('layout'); }} className={`px-3 py-1 rounded text-xs transition-colors cursor-pointer ${activeTab === 'layout' ? 'bg-white text-slate-900 font-bold' : 'text-white/70 hover:text-white'}`}>{t('forms.designer.layoutTab')}</button>
                  <button onClick={(e) => { e.stopPropagation(); setActiveTab('validation'); }} className={`px-3 py-1 rounded text-xs transition-colors flex items-center gap-1 cursor-pointer ${activeTab === 'validation' ? 'bg-white text-slate-900 font-bold' : 'text-white/70 hover:text-white'}`}><Monitor size={13} /> {t('forms.designer.uxLogicTab')}</button>
                  {accessCustomHtml && (
                    <button onClick={(e) => { e.stopPropagation(); setActiveTab('access_html'); }} className={`px-3 py-1 rounded text-xs transition-colors flex items-center gap-1 cursor-pointer ${activeTab === 'access_html' ? 'bg-white text-slate-900 font-bold' : 'text-emerald-300 hover:text-white'}`}><Code2 size={13} /> Access HTML</button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                {/* Undo / Redo */}
                <div className="flex items-center bg-black/20 rounded p-0.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    className="p-1.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                    title={t('ribbonButtons.undoCtrlZ')}
                  >
                    <Undo2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    className="p-1.5 rounded text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                    title={t('ribbonButtons.redoCtrlY')}
                  >
                    <Redo2 size={14} />
                  </button>
                </div>

                {/* Viewport Switcher */}
                <div className="flex items-center bg-black/20 rounded p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`p-1.5 rounded cursor-pointer ${previewViewport === 'desktop' ? 'bg-indigo-600 text-white' : 'text-white/70 hover:text-white'}`}
                    title={t('formButtons.desktopView100')}
                  >
                    <Monitor size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('tablet')}
                    className={`p-1.5 rounded cursor-pointer ${previewViewport === 'tablet' ? 'bg-indigo-600 text-white' : 'text-white/70 hover:text-white'}`}
                    title={t('formButtons.tabletView768Px')}
                  >
                    <Tablet size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`p-1.5 rounded cursor-pointer ${previewViewport === 'mobile' ? 'bg-indigo-600 text-white' : 'text-white/70 hover:text-white'}`}
                    title={t('formButtons.mobileView390Px')}
                  >
                    <Smartphone size={14} />
                  </button>
                </div>

                {/* Raster Overlay */}
                <button
                  type="button"
                  onClick={() => setShowGridOverlay((v) => !v)}
                  className={`p-1.5 rounded text-xs flex items-center gap-1 cursor-pointer ${showGridOverlay ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-white/80 hover:text-white'}`}
                  title={t('formButtons.toggle12ColumnGrid')}
                >
                  <Grid3X3 size={14} />
                </button>

                <button onClick={() => applyFormChange({ ...form, mode: form.mode === 'edit' ? 'readonly' : 'edit' })} className="text-xs bg-slate-700 hover:bg-slate-600 px-2.5 py-1 rounded cursor-pointer">{form.mode === 'edit' ? t('forms.designer.modeEdit') : t('forms.designer.modeRead')}</button>
              </div>
            </div>

            {selectedEl && selectedEl.id !== form.layout?.id && activeTab === 'layout' && (
              <div className="px-4 py-1.5 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between gap-2 text-xs" onClick={(e) => e.stopPropagation()}>
                <span className="font-semibold text-indigo-900 truncate">
                  Ausgewählt: <span className="font-mono">{selectedEl.label || selectedEl.type}</span>
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-indigo-700 mr-1">Breite:</span>
                  {(['1/4', '1/3', '1/2', '2/3', 'full'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() =>
                        updateFormLayout(
                          form,
                          (l) => {
                            const target = findElement(l, selectedEl.id);
                            if (target) target.width = w;
                          },
                          applyFormChange
                        )
                      }
                      className={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                        selectedEl.width === w
                          ? 'bg-indigo-600 text-white font-bold'
                          : 'bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-100'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-auto relative">
              {activeTab === 'layout' ? (
                <div className="p-6 relative">
                  {showGridOverlay && (
                    <div className="pointer-events-none absolute inset-6 grid grid-cols-12 gap-4 z-0 opacity-30">
                      {Array.from({ length: 12 }).map((_, i) => (
                        <div key={i} className="bg-indigo-200/70 border border-dashed border-indigo-400 rounded h-full" />
                      ))}
                    </div>
                  )}
                  <div className="relative z-10">
                  {form.layout ? (
                    <FormCanvasElement
                      el={form.layout}
                      selectedElementId={selectedElementId}
                      setSelectedElementId={setSelectedElementId}
                      draggedElementId={draggedElementId}
                      dragOverTargetId={dragOverTargetId}
                      dropPosition={dropPosition}
                      formLayoutRootId={form.layout.id}
                      activeDesignerTabs={activeDesignerTabs}
                      setActiveDesignerTabs={setActiveDesignerTabs}
                      expandedSections={expandedSections}
                      setExpandedSections={setExpandedSections}
                      handleDragStart={handleDragStart}
                      handleElementDragOver={(e, id) => { e.preventDefault(); e.stopPropagation(); const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); setDragOverTargetId(id); setDropPosition(e.clientY - rect.top > rect.height / 2 ? 'after' : 'before'); }}
                      handleElementDragLeave={(e, id) => { e.preventDefault(); e.stopPropagation(); if (dragOverTargetId === id) { setDragOverTargetId(null); setDropPosition(null); } }}
                      handleDropOnContainer={handleDropOnContainer}
                      handleDropOnElement={handleDropOnElement}
                      handleWidthStep={(id, delta) => handleWidthStep(form, id, delta, onFormChange)}
                      handleMoveElementDirect={(id, dir) => handleMoveElementDirect(form, id, dir, onFormChange)}
                      handleDuplicateElement={(id) => handleDuplicateElement(form, id, onFormChange, setSelectedElementId)}
                      deleteSelected={deleteSelected}
                      onAddTabPage={(tabsId) => updateFormLayout(form, (l) => { const tabs = findElement(l, tabsId); if (tabs) { if (!tabs.children) tabs.children = []; const page: FormElement = { id: 'tabpage_' + crypto.randomUUID(), type: 'tab_page', label: 'Neue Registerkarte', children: [] }; tabs.children.push(page); setActiveDesignerTabs((prev) => ({ ...prev, [tabsId]: page.id })); setSelectedElementId(page.id); } }, onFormChange)}
                      onAddAccordionSection={(accId) => updateFormLayout(form, (l) => { const acc = findElement(l, accId); if (acc) { if (!acc.children) acc.children = []; acc.children.push({ id: 'collapse_' + crypto.randomUUID(), type: 'collapse_section', label: 'Neue Sektion', isExpanded: true, children: [] }); } }, onFormChange)}
                    />
                  ) : (
                    <div className="text-slate-400 text-center mt-20">{t('forms.common.noLayout')}</div>
                  )}
                  </div>
                </div>
              ) : activeTab === 'access_html' && accessCustomHtml ? (
                <div className="p-6">
                  <iframe
                    srcDoc={accessCustomHtml}
                    title={`Access HTML: ${form.name}`}
                    sandbox="allow-scripts allow-forms"
                    className="w-full min-h-[520px] border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              ) : (
                <FormUxLogicTab form={form} displayedFields={displayedFields} onFormChange={applyFormChange} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <div className="w-72 bg-white border-l border-slate-300 flex flex-col h-full">
        <div className="h-2/3 overflow-hidden flex flex-col">
          <PropertiesPanel
            form={form}
            selectedElement={selectedEl}
            allTables={allTables}
            allForms={allForms}
            onPropertyChange={handlePropertyChange}
            onFormPropertyChange={(k, v) => onFormChange({ ...form, [k]: v })}
            onLookupPropertyChange={(k, v) => handleLookupSave({ [k]: v })}
            onSubformPermissionChange={(k, v) => {
              if (selectedEl?.subform) {
                updateFormLayout(form, (l) => { const el = findElement(l, selectedElementId!); if (el && el.subform) (el.subform as any)[k] = v; }, onFormChange);
              }
            }}
            onDeleteSelected={deleteSelected}
            onMoveElement={(dir) => { if (selectedElementId) handleMoveElementDirect(form, selectedElementId, dir, onFormChange); }}
            onShowLookupModal={() => {
              if (selectedEl && !selectedEl.lookup) {
                const defaultTable = allTables.find((t) => t.id !== form.sourceId) || allTables[0];
                const pk = defaultTable?.fields.find((f) => f.isPrimaryKey) || defaultTable?.fields[0];
                const label = defaultTable?.fields.find((f) => !f.isPrimaryKey) || defaultTable?.fields[0];
                handleLookupSave({ tableId: defaultTable?.id || '', valueFieldId: pk?.id || '', labelFields: label ? [label.id] : [] });
              }
              setShowLookupModal(true);
            }}
            onToggleFullScreen={() => onFormChange({ ...form, settings: { ...form.settings, isFullScreen: !form.settings?.isFullScreen } })}
            onToggleEditButton={() => onFormChange({ ...form, settings: { ...form.settings, showEditToggle: !form.settings?.showEditToggle } })}
            onToggleTableSplitView={() => onFormChange({ ...form, settings: { ...form.settings, showTableSplitView: !form.settings?.showTableSplitView } })}
          />
        </div>
        <FormToolboxSidebar form={form} displayedFields={displayedFields} allForms={allForms} onFormChange={onFormChange} onOpenCodeExport={() => setShowCodeExport(true)} />
      </div>

      {/* Modals */}
      {showCodeExport && <FormCodeExportModal form={form} table={mainFormTable} onClose={() => setShowCodeExport(false)} />}
      {showPrintModal && <FormPrintModal isOpen={showPrintModal} form={form} sourceTable={mainFormTable} currentRecord={{}} allTables={allTables} allForms={allForms} onClose={() => setShowPrintModal(false)} />}
      {showRulesModal && <ConditionRulesBuilderModal isOpen={showRulesModal} onClose={() => setShowRulesModal(false)} form={form} sourceTable={mainFormTable} onSaveForm={onFormChange} />}
      {showFormulaModal && <FormulaEditorModal isOpen={showFormulaModal} onClose={() => setShowFormulaModal(false)} sourceTable={mainFormTable} onSaveFormula={(formula) => { if (selectedElementId) { handlePropertyChange('calculationFormula', formula); handlePropertyChange('isCalculated', true); } }} />}
      {showRbacModal && <FieldRbacModal isOpen={showRbacModal} onClose={() => setShowRbacModal(false)} form={form} sourceTable={mainFormTable} onSaveForm={onFormChange} />}
      {showLifecycleModal && <FormEventRulesBuilderModal isOpen={showLifecycleModal} onClose={() => setShowLifecycleModal(false)} form={form} tables={allTables} forms={allForms} onSaveForm={onFormChange} />}
    </div>
  );
};
