import React from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, FileText } from 'lucide-react';
import { Field, Query, Relationship, Report, Table } from '../../../types/index';
import { ReportView } from '../ReportView';
import { WysiwygBandedReportDesigner } from './WysiwygBandedReportDesigner';

interface ReportDesignerWorkspaceProps {
  viewMode: 'wysiwyg' | 'preview' | 'split';
  setViewMode: (mode: 'wysiwyg' | 'preview' | 'split') => void;
  previewReport: Report;
  sourceFields: Field[];
  previewData: any[];
  tables: Table[];
  relationships: Relationship[];
  allReports: Report[];
  queries: Query[];
  onReportChange: (report: Report) => void;
  onOpenExpressionBuilder: () => void;
  onOpenPrintProfile: () => void;
}

export const ReportDesignerWorkspace: React.FC<ReportDesignerWorkspaceProps> = ({
  viewMode,
  setViewMode,
  previewReport,
  sourceFields,
  previewData,
  tables,
  relationships,
  allReports,
  queries,
  onReportChange,
  onOpenExpressionBuilder,
  onOpenPrintProfile,
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      <div className="bg-slate-900 p-2 text-xs text-slate-300 border-b border-slate-800 shrink-0 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <span className="font-bold text-amber-400 uppercase tracking-wide">{t('reports.workspace.viewModeLabel')}</span>
          <div className="flex rounded-md bg-slate-800 p-0.5 border border-slate-700">
            <button
              onClick={() => setViewMode('wysiwyg')}
              className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'wysiwyg'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('reports.workspace.modeWysiwyg')}
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'preview'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('reports.workspace.modePreview')}
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`px-3 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'split'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t('reports.workspace.modeSplit')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenExpressionBuilder}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-amber-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <Calculator size={13} /> {t('reports.workspace.expressionBuilder')}
          </button>
          <button
            onClick={onOpenPrintProfile}
            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-black font-bold rounded text-[11px] flex items-center gap-1 cursor-pointer"
          >
            <FileText size={13} /> {t('reports.workspace.osPrintManager')}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto relative bg-slate-900/90">
        {viewMode === 'wysiwyg' && (
          <WysiwygBandedReportDesigner
            report={previewReport}
            sourceFields={sourceFields}
            sampleData={previewData}
            onReportChange={onReportChange}
          />
        )}

        {viewMode === 'preview' && (
          <div className="p-4 max-w-5xl mx-auto h-full">
            <ReportView
              report={previewReport}
              data={previewData}
              sourceFields={sourceFields}
              allTables={tables}
              relationships={relationships}
              allReports={allReports}
              allQueries={queries}
            />
          </div>
        )}

        {viewMode === 'split' && (
          <div className="grid grid-cols-2 h-full gap-2 p-2">
            <div className="h-full border-r border-slate-800 overflow-y-auto">
              <WysiwygBandedReportDesigner
                report={previewReport}
                sourceFields={sourceFields}
                sampleData={previewData}
                onReportChange={onReportChange}
              />
            </div>
            <div className="h-full overflow-y-auto bg-slate-200 p-2 rounded">
              <ReportView
                report={previewReport}
                data={previewData}
                sourceFields={sourceFields}
                allTables={tables}
                relationships={relationships}
                allReports={allReports}
                allQueries={queries}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
