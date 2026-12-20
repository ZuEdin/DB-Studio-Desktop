import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, Columns, FileText, Layers, Layout, Settings } from 'lucide-react';
import { Query, Relationship, Report, Table } from '../../types/index';
import { eventBus } from '../../services/eventBus';
import { ReportFormattingPanel } from './designer/ReportFormattingPanel';
import { Din5008ConfigPanel } from './components/Din5008ConfigPanel';
import { BandedSectionManager } from './components/BandedSectionManager';
import { AdvancedReportFeaturesPanel } from './components/AdvancedReportFeaturesPanel';
import { FreeformCanvasManager } from './components/FreeformCanvasManager';
import { ReportColumnsTab } from './designer/ReportColumnsTab';
import { ReportGroupingTab } from './designer/ReportGroupingTab';
import { ReportSummariesTab } from './designer/ReportSummariesTab';
import { ReportLayoutSettingsTab } from './designer/ReportLayoutSettingsTab';
import { ReportDesignerWorkspace } from './designer/ReportDesignerWorkspace';
import { ReportDesignerModals } from './designer/ReportDesignerModals';
import { useReportDesignerState } from './hooks/useReportDesignerState';

interface ReportDesignerViewProps {
  report: Report;
  tables: Table[];
  queries: Query[];
  relationships: Relationship[];
  allReports?: Report[];
  onReportChange: (report: Report) => void;
}

type DesignerTabKey =
  | 'columns'
  | 'grouping'
  | 'summaries'
  | 'banded'
  | 'canvas'
  | 'din5008'
  | 'advanced'
  | 'settings';

export const ReportDesignerView: React.FC<ReportDesignerViewProps> = ({
  report,
  tables,
  queries,
  relationships,
  allReports = [],
  onReportChange,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<DesignerTabKey>('columns');
  const [viewMode, setViewMode] = useState<'wysiwyg' | 'preview' | 'split'>('wysiwyg');
  const [activeFormattingColIndex, setActiveFormattingColIndex] = useState<number | null>(null);

  const [showBandModelModal, setShowBandModelModal] = useState(false);
  const [showLabelThermalModal, setShowLabelThermalModal] = useState(false);
  const [showPdfWorkflowModal, setShowPdfWorkflowModal] = useState(false);
  const [showPrintProfileModal, setShowPrintProfileModal] = useState(false);
  const [showExpressionBuilderModal, setShowExpressionBuilderModal] = useState(false);

  const state = useReportDesignerState({ report, tables, queries, relationships, onReportChange });

  useEffect(() => {
    const unsub = eventBus.subscribe('REPORT_DESIGN_ACTION', (payload: any) => {
      if (payload?.action === 'report_open_band_model') setShowBandModelModal(true);
      if (payload?.action === 'report_open_label_thermal') setShowLabelThermalModal(true);
      if (payload?.action === 'report_open_pdf_workflow') setShowPdfWorkflowModal(true);
    });
    return () => {
      unsub();
    };
  }, []);

  const previewReport: Report = { ...report, columns: state.columns };

  const tabs: Array<{ key: DesignerTabKey; label: string; icon: React.ReactNode; activeClass: string }> = [
    { key: 'columns', label: t('reports.designerView.tabColumns'), icon: <Columns size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
    { key: 'grouping', label: t('reports.designerView.tabGrouping'), icon: <Layers size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
    { key: 'summaries', label: t('reports.designerView.tabSummaries'), icon: <Calculator size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
    { key: 'banded', label: t('reports.designerView.tabBands'), icon: <Layers size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
    { key: 'canvas', label: t('reports.designerView.tabFreeform'), icon: <Layout size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
    { key: 'din5008', label: t('reports.designerView.tabDin5008'), icon: <FileText size={13} />, activeClass: 'border-indigo-600 text-indigo-700 bg-white font-bold' },
    { key: 'advanced', label: t('reports.designerView.tabAdvanced'), icon: <FileText size={13} />, activeClass: 'border-emerald-600 text-emerald-700 bg-white font-bold' },
    { key: 'settings', label: t('reports.designerView.tabLayout'), icon: <Settings size={13} />, activeClass: 'border-blue-600 text-blue-700 bg-white font-bold' },
  ];

  return (
    <div className="flex h-full bg-slate-100">
      <div className="w-[420px] flex flex-col bg-white border-r border-slate-300 shadow-xl z-10">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0 border-b border-slate-800">
          <div>
            <h2 className="font-extrabold text-base flex items-center gap-2 text-amber-400">
              <Layout size={18} /> {t('reports.designerView.title')}
            </h2>
            <p className="text-[10px] text-slate-400">{t('reports.designerView.subtitle', 'Banded Sektionen, DIN 5008 & VOB-Engine')}</p>
          </div>
        </div>

        <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 shrink-0 text-xs font-semibold">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-2.5 text-center flex items-center justify-center gap-1 border-b-2 transition-colors ${
                activeTab === tab.key ? tab.activeClass : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'columns' && (
            <ReportColumnsTab
              columns={state.columns}
              sourceFields={state.sourceFields}
              onSyncColumns={state.syncToReport}
              onUpdateColumnLabel={state.handleLabelChange}
              onChangeRenderType={state.handleRenderTypeChange}
              onOpenFormatting={setActiveFormattingColIndex}
            />
          )}

          {activeTab === 'grouping' && (
            <ReportGroupingTab
              sourceFields={state.sourceFields}
              groupLevels={state.groupLevels}
              onAddGroupLevel={state.handleAddGroupLevel}
              onRemoveGroupLevel={state.handleRemoveGroupLevel}
              onToggleGroupHeader={state.handleToggleGroupHeader}
              onToggleGroupFooter={state.handleToggleGroupFooter}
              onMoveGroupLevel={state.handleMoveGroupLevel}
            />
          )}

          {activeTab === 'summaries' && (
            <ReportSummariesTab
              sourceFields={state.sourceFields}
              summaries={report.summaries}
              onAddSummary={state.handleAddSummary}
              onRemoveSummary={state.handleRemoveSummary}
            />
          )}

          {activeTab === 'banded' && (
            <BandedSectionManager
              config={report.settings?.bandSections}
              onChange={(conf) => state.updateSettings('bandSections', conf)}
            />
          )}

          {activeTab === 'canvas' && (
            <FreeformCanvasManager
              elements={report.settings?.freeformElements || []}
              onChangeElements={(els) => state.updateSettings('freeformElements', els)}
              section="reportHeader"
            />
          )}

          {activeTab === 'din5008' && (
            <Din5008ConfigPanel
              dinConfig={report.settings?.din5008}
              vobConfig={report.settings?.commercialVob}
              epcConfig={report.settings?.epcQrCode}
              swissQrConfig={report.settings?.swissQrCode}
              onChangeDin={(din) => state.updateSettings('din5008', din)}
              onChangeVob={(vob) => state.updateSettings('commercialVob', vob)}
              onChangeEpc={(epc) => state.updateSettings('epcQrCode', epc)}
              onChangeSwissQr={(swiss) => state.updateSettings('swissQrCode', swiss)}
            />
          )}

          {activeTab === 'advanced' && (
            <AdvancedReportFeaturesPanel
              zugferdConfig={report.settings?.zugferd}
              stationeryConfig={report.settings?.stationery}
              onChangeZugferd={(zug) => state.updateSettings('zugferd', zug)}
              onChangeStationery={(stat) => state.updateSettings('stationery', stat)}
            />
          )}

          {activeTab === 'settings' && (
            <ReportLayoutSettingsTab
              report={report}
              sourceFields={state.sourceFields}
              allReports={allReports}
              onUpdateSettings={state.updateSettings}
              onReportChange={onReportChange}
            />
          )}
        </div>
      </div>

      <ReportDesignerWorkspace
        viewMode={viewMode}
        setViewMode={setViewMode}
        previewReport={previewReport}
        sourceFields={state.sourceFields}
        previewData={state.previewData}
        tables={tables}
        relationships={relationships}
        allReports={allReports}
        queries={queries}
        onReportChange={onReportChange}
        onOpenExpressionBuilder={() => setShowExpressionBuilderModal(true)}
        onOpenPrintProfile={() => setShowPrintProfileModal(true)}
      />

      {activeFormattingColIndex !== null && state.columns[activeFormattingColIndex] && (
        <ReportFormattingPanel
          column={state.columns[activeFormattingColIndex]}
          onUpdateColumn={(updates) => state.updateSingleColumn(activeFormattingColIndex, updates)}
          onClose={() => setActiveFormattingColIndex(null)}
        />
      )}

      <ReportDesignerModals
        report={report}
        previewReport={previewReport}
        sourceFields={state.sourceFields}
        previewData={state.previewData}
        showBandModelModal={showBandModelModal}
        setShowBandModelModal={setShowBandModelModal}
        showLabelThermalModal={showLabelThermalModal}
        setShowLabelThermalModal={setShowLabelThermalModal}
        showPdfWorkflowModal={showPdfWorkflowModal}
        setShowPdfWorkflowModal={setShowPdfWorkflowModal}
        showPrintProfileModal={showPrintProfileModal}
        setShowPrintProfileModal={setShowPrintProfileModal}
        showExpressionBuilderModal={showExpressionBuilderModal}
        setShowExpressionBuilderModal={setShowExpressionBuilderModal}
        onUpdateSettings={state.updateSettings}
      />
    </div>
  );
};
