import React from 'react';
import { Field, Report } from '../../../types/index';
import { BandModelEditorModal } from '../components/BandModelEditorModal';
import { LabelThermalPrintModal } from '../components/LabelThermalPrintModal';
import { PdfExportWorkflowModal } from '../components/PdfExportWorkflowModal';
import { CrossPlatformPrintDialogModal } from '../components/CrossPlatformPrintDialogModal';
import { ExpressionBuilderModal } from './ExpressionBuilderModal';

interface ReportDesignerModalsProps {
  report: Report;
  previewReport: Report;
  sourceFields: Field[];
  previewData: any[];
  showBandModelModal: boolean;
  setShowBandModelModal: (v: boolean) => void;
  showLabelThermalModal: boolean;
  setShowLabelThermalModal: (v: boolean) => void;
  showPdfWorkflowModal: boolean;
  setShowPdfWorkflowModal: (v: boolean) => void;
  showPrintProfileModal: boolean;
  setShowPrintProfileModal: (v: boolean) => void;
  showExpressionBuilderModal: boolean;
  setShowExpressionBuilderModal: (v: boolean) => void;
  onUpdateSettings: (key: string, value: any) => void;
}

export const ReportDesignerModals: React.FC<ReportDesignerModalsProps> = ({
  report,
  previewReport,
  sourceFields,
  previewData,
  showBandModelModal,
  setShowBandModelModal,
  showLabelThermalModal,
  setShowLabelThermalModal,
  showPdfWorkflowModal,
  setShowPdfWorkflowModal,
  showPrintProfileModal,
  setShowPrintProfileModal,
  showExpressionBuilderModal,
  setShowExpressionBuilderModal,
  onUpdateSettings,
}) => {
  return (
    <>
      {showBandModelModal && (
        <BandModelEditorModal
          isOpen={showBandModelModal}
          onClose={() => setShowBandModelModal(false)}
          onSaveBands={(bands) => onUpdateSettings('bands', bands)}
        />
      )}

      {showLabelThermalModal && (
        <LabelThermalPrintModal
          isOpen={showLabelThermalModal}
          onClose={() => setShowLabelThermalModal(false)}
        />
      )}

      {showPdfWorkflowModal && (
        <PdfExportWorkflowModal
          isOpen={showPdfWorkflowModal}
          onClose={() => setShowPdfWorkflowModal(false)}
          reportTitle={report.name || 'Ausgangsrechnung_2026_001'}
        />
      )}

      {showPrintProfileModal && (
        <CrossPlatformPrintDialogModal
          isOpen={showPrintProfileModal}
          onClose={() => setShowPrintProfileModal(false)}
          report={previewReport}
          pageCount={1}
          onExecutePrint={() => {
            if (typeof window !== 'undefined') {
              window.print();
            }
          }}
          onExportPdfA={() => {
            setShowPdfWorkflowModal(true);
          }}
        />
      )}

      {showExpressionBuilderModal && (
        <ExpressionBuilderModal
          isOpen={showExpressionBuilderModal}
          onClose={() => setShowExpressionBuilderModal(false)}
          initialExpression="=Summe([Betrag])"
          sourceFields={sourceFields}
          sampleData={previewData}
          onApplyExpression={(expr) => {
            console.log('Expression applied:', expr);
          }}
        />
      )}
    </>
  );
};
