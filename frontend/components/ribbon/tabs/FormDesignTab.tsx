import React from 'react';
import {
  Type,
  Box,
  Columns,
  Download,
  Zap,
  ChevronDown,
  Layout,
  Layers,
  BookOpen,
  Calculator,
  PenTool,
  MapPin,
  Barcode,
  Coins,
  ShieldCheck,
  Printer,
  Copy,
  Trash2,
  AlignLeft,
  AlignRight,
  Maximize2,
  Code,
  Image,
  Mail,
  ChevronsUpDown,
  Eye,
  LayoutTemplate,
  FormInput,
  CheckSquare,
  Calendar,
  ListOrdered,
  Subtitles,
  SplitSquareVertical,
  Sliders,
} from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { useTranslation } from 'react-i18next';
import { useUIStore } from '../../../stores/useUIStore';
import { useProjectStore } from '../../../stores/useProjectStore';

interface FormDesignTabProps {
  onAction: (action: string, payload?: any) => void;
}

export const FormDesignTab: React.FC<FormDesignTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  const ui = useUIStore();
  const store = useProjectStore();

  const { currentView, activeObject } = ui;
  const isFormView = currentView.type === 'form_view';
  const isFormDesigner = currentView.type === 'form_designer';
  const formId = (activeObject && 'layout' in activeObject ? activeObject.id : null) ||
    (currentView.type === 'form_designer' || currentView.type === 'form_view' ? currentView.formId : store.forms[0]?.id);

  return (
    <div className="flex gap-2 h-full items-stretch">
      {/* 1. Ansichten */}
      <RibbonGroup label={t('table_design_ribbon.group_views')}>
        <RibbonButton
          icon={<LayoutTemplate className="text-indigo-600" />}
          label={t('statusbar.design_view')}
          active={isFormDesigner}
          onClick={() => {
            if (formId) ui.setCurrentView({ type: 'form_designer', formId });
          }}
          size="large"
          title={t('ribbonButtons.visualFormDesigner')}
        />
        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[120px]">
          <button
            onClick={() => {
              if (formId) ui.setCurrentView({ type: 'form_view', formId });
            }}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs transition-colors text-left font-medium cursor-pointer ${
              isFormView
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 font-semibold'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={t('ribbonButtons.enterLiveDataInFormView')}
          >
            <Eye size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('statusbar.form_view')}</span>
          </button>
          <button
            onClick={() => onAction('form_export_code')}
            className="flex items-center gap-1.5 px-2 py-1 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.generateSourceCodeReactHtmlC')}
          >
            <Code size={13} className="text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="truncate">{t('ribbonButtons.generateCode')}</span>
          </button>
        </div>
      </RibbonGroup>

      {/* 2. Steuerelemente (Toolbox) */}
      <RibbonGroup label={t('ribbon.groups.controls')}>
        <RibbonButton
          icon={<FormInput className="text-blue-600 dark:text-blue-400" />}
          label={t('reports.freeformManager.addLabel')}
          onClick={() => onAction('form_add_text_input')}
          size="large"
          title={t('ribbonButtons.addATextOrNumberInput')}
        />
        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[115px] border-r border-slate-200/50 dark:border-slate-700/60 pr-2">
          <button
            onClick={() => onAction('form_add_dropdown_input')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.comboBoxWithLookup')}
          >
            <ListOrdered size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="truncate">{t('ribbonButtons.lookupList')}</span>
          </button>
          <button
            onClick={() => onAction('form_add_checkbox_input')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.addACheckbox')}
          >
            <CheckSquare size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">{t('ribbonButtons.checkbox')}</span>
          </button>
          <button
            onClick={() => onAction('form_add_date_input')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.selectADateFromACalendar')}
          >
            <Calendar size={13} className="text-purple-600 dark:text-purple-400 shrink-0" />
            <span className="truncate">{t('forms.designer.dateField')}</span>
          </button>
        </div>
        <div className="flex flex-col gap-1 justify-center h-full py-1 min-w-[115px]">
          <button
            onClick={() => onAction('form_add_subform')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.subformForOneToManyRelationships')}
          >
            <SplitSquareVertical size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{t('ribbonButtons.subform')}</span>
          </button>
          <button
            onClick={() => onAction('form_add_label')}
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors text-left font-medium cursor-pointer"
            title={t('ribbonButtons.staticTextLabel')}
          >
            <Type size={13} className="text-slate-600 dark:text-slate-400 shrink-0" />
            <span className="truncate">{t('ribbonButtons.label')}</span>
          </button>
        </div>
      </RibbonGroup>

      {/* 3. Layout & Container */}
      <RibbonGroup label={t('ribbonButtons.layoutAndContainers')}>
        <RibbonButton
          icon={<Box className="text-blue-600" />}
          label={t('ribbon.actions.container')}
          onClick={() => onAction('form_add_container')}
        />
        <RibbonButton
          icon={<Columns className="text-indigo-600" />}
          label={t('ribbonButtons.twoColumns')}
          onClick={() => onAction('form_add_2col')}
        />
        <RibbonButton
          icon={<Layout className="text-emerald-600" />}
          label={t('page_design_ribbon.tabs')}
          onClick={() => onAction('form_add_tabs')}
        />
        <RibbonButton
          icon={<ChevronsUpDown className="text-violet-600" />}
          label={t('ribbonButtons.accordion')}
          onClick={() => onAction('form_add_accordion')}
        />
      </RibbonGroup>

      {/* 4. Logik & Enterprise-Tools */}
      <RibbonGroup label={t('ribbonButtons.logicAndEnterprise')}>
        <RibbonButton
          icon={<Sliders className="text-blue-600" />}
          label={t('ribbonButtons.ruleBuilder')}
          onClick={() => onAction('form_rules_builder')}
          title={t('ribbonButtons.setConditionalVisibilityAndRequiredFields')}
        />
        <RibbonButton
          icon={<Calculator className="text-amber-600" />}
          label={t('ribbonButtons.formulaEditor')}
          onClick={() => onAction('form_formula_editor')}
          title={t('ribbonButtons.editMathDateAndSubformFormulas')}
        />
        <RibbonButton
          icon={<ShieldCheck className="text-emerald-600" />}
          label={t('ribbonButtons.fieldRbac')}
          onClick={() => onAction('form_field_rbac')}
          title={t('ribbonButtons.fieldPermissionsAndDataMasking')}
        />
        <RibbonButton
          icon={<Zap className="text-purple-600" />}
          label={t('ribbonButtons.lifecycleHooks')}
          onClick={() => onAction('form_lifecycle_hooks')}
          title={t('ribbonButtons.formEventsOnloadBeforesaveAftersave')}
        />
      </RibbonGroup>

      {/* 5. Schaltflächen & Aktionen */}
      <RibbonGroup label={t('ribbonButtons.actionsAndMacros')}>
        <RibbonButton
          icon={<Zap className="text-amber-500 fill-amber-400" />}
          label={t('ribbonButtons.macroButton')}
          onClick={() => onAction('form_add_button')}
        />
        <RibbonButton
          icon={
            <div className="flex items-center gap-0.5">
              <Zap size={14} className="text-indigo-500 fill-indigo-400" />
              <ChevronDown size={12} className="text-indigo-600" />
            </div>
          }
          label={t('ribbonButtons.dropdownMenu')}
          onClick={() => onAction('form_add_dropdown_button')}
        />
      </RibbonGroup>

      {/* 5. Bau- & Fach-Widgets */}
      <RibbonGroup label={t('ribbonButtons.constructionAndSpecialistWidgets')}>
        <RibbonButton
          icon={<BookOpen className="text-blue-600" />}
          label={t('ribbonButtons.gaebPicker')}
          onClick={() => onAction('form_add_gaeb_picker')}
        />
        <RibbonButton
          icon={<Calculator className="text-amber-600" />}
          label={t('ribbonButtons.measurementGrid')}
          onClick={() => onAction('form_add_measurement_grid')}
        />
        <RibbonButton
          icon={<ShieldCheck className="text-indigo-600" />}
          label={t('ribbonButtons.dualApproval')}
          onClick={() => onAction('form_add_four_eyes')}
        />
        <RibbonButton
          icon={<PenTool className="text-purple-600" />}
          label={t('ribbonButtons.signature')}
          onClick={() => onAction('form_add_signature')}
        />
        <RibbonButton
          icon={<Image className="text-rose-600" />}
          label={t('ribbonButtons.planMarker')}
          onClick={() => onAction('form_add_photo_marker')}
        />
        <RibbonButton
          icon={<Barcode className="text-slate-700" />}
          label={t('ribbonButtons.girocodeQr')}
          onClick={() => onAction('form_add_barcode')}
        />
      </RibbonGroup>

      {/* 6. Anordnung */}
      <RibbonGroup label={t('ribbonButtons.arrangement')}>
        <RibbonButton
          icon={<Copy className="text-blue-600" />}
          label={t('backstage.home.row_duplicate')}
          onClick={() => onAction('form_duplicate')}
        />
        <RibbonButton
          icon={<Trash2 className="text-rose-600" />}
          label={t('backstage.home.row_delete')}
          onClick={() => onAction('form_delete')}
        />
      </RibbonGroup>

      {/* 7. Druck & Export */}
      <RibbonGroup label={t('ribbonButtons.printing')} isLast>
        <RibbonButton
          icon={<Printer className="text-blue-600" />}
          label={t('mid_mod.agency.print_pdf_btn')}
          onClick={() => onAction('form_open_print')}
        />
      </RibbonGroup>
    </div>
  );
};
