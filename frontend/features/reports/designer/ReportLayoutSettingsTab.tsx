import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Settings } from 'lucide-react';
import { Field, Report } from '../../../types/index';
import { LogoUploadField } from '../../../components/common/LogoUploadField';

interface ReportLayoutSettingsTabProps {
  report: Report;
  sourceFields: Field[];
  allReports: Report[];
  onUpdateSettings: (key: string, value: any) => void;
  onReportChange: (report: Report) => void;
}

export const ReportLayoutSettingsTab: React.FC<ReportLayoutSettingsTabProps> = ({
  report,
  sourceFields,
  allReports,
  onUpdateSettings,
  onReportChange,
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1">
          <Settings size={14} /> {t('reports.layoutTab.title')}
        </h3>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-700 font-bold mb-1">{t('reports.layoutTab.subtitleLabel')}</label>
            <input
              type="text"
              value={report.settings?.subtitle || ''}
              onChange={(e) => onUpdateSettings('subtitle', e.target.value)}
              placeholder={t('reports.layoutTab.subtitlePlaceholder')}
              className="w-full border border-slate-300 rounded p-2"
            />
          </div>

          <div className="pt-2 border-t border-slate-200">
            <LogoUploadField
              logoUrl={report.settings?.companyLogoUrl || ''}
              onLogoUrlChange={(url) => onUpdateSettings('companyLogoUrl', url)}
              logoPosition={report.settings?.logoPosition || 'left'}
              onLogoPositionChange={(pos) => onUpdateSettings('logoPosition', pos)}
              label={t('reports.layoutTab.logoLabel')}
              helperText={t('reports.layoutTab.logoHelper')}
              showPositionSelector={true}
            />
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={report.settings?.showReportHeader !== false}
                onChange={(e) => onUpdateSettings('showReportHeader', e.target.checked)}
              />
              <span className="font-semibold text-slate-800">{t('reports.layoutTab.showReportHeader')}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={report.settings?.showPageFooter !== false}
                onChange={(e) => onUpdateSettings('showPageFooter', e.target.checked)}
              />
              <span className="font-semibold text-slate-800">{t('reports.layoutTab.showPageFooter')}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!report.settings?.zebraStriping}
                onChange={(e) => onUpdateSettings('zebraStriping', e.target.checked)}
              />
              <span className="font-semibold text-slate-800">{t('reports.layoutTab.zebraStriping')}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!report.settings?.showGridlines}
                onChange={(e) => onUpdateSettings('showGridlines', e.target.checked)}
              />
              <span className="font-semibold text-slate-800">{t('reports.layoutTab.showGridlines')}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!report.settings?.pageBreakAfterGroup}
                onChange={(e) => onUpdateSettings('pageBreakAfterGroup', e.target.checked)}
              />
              <span className="font-semibold text-slate-800">{t('reports.layoutTab.pageBreakAfterGroup')}</span>
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200">
            <label className="block text-slate-700 font-bold mb-1">{t('reports.layoutTab.orientationLabel')}</label>
            <select
              value={report.settings?.orientation || 'portrait'}
              onChange={(e) => onUpdateSettings('orientation', e.target.value)}
              className="w-full border border-slate-300 rounded p-2"
            >
              <option value="portrait">{t('reports.portrait')}</option>
              <option value="landscape">{t('reports.landscape')}</option>
            </select>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1">
              <Layers size={14} className="text-blue-600" /> {t('reports.layoutTab.subReportTitle')}
            </h4>
            <select
              value={report.subReport?.reportId || ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  onReportChange({ ...report, subReport: undefined });
                } else {
                  onReportChange({
                    ...report,
                    subReport: {
                      reportId: val,
                      foreignKeyFieldId: report.subReport?.foreignKeyFieldId || '',
                      parentKeyFieldId: report.subReport?.parentKeyFieldId || sourceFields[0]?.id || '',
                    },
                  });
                }
              }}
              className="w-full border border-slate-300 rounded p-1.5 text-xs"
            >
              <option value="">{t('reports.layoutTab.noSubReport')}</option>
              {allReports
                .filter((r) => r.id !== report.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
