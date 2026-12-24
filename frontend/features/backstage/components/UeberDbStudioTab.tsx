import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import { UeberDbStudioHeader, SectionView } from './about/UeberDbStudioHeader';
import { DesktopOverviewSection } from './about/DesktopOverviewSection';
import { DatabasesAndDriversSection } from './about/DatabasesAndDriversSection';
import { CodegenAndDevopsSection } from './about/CodegenAndDevopsSection';
import { DachAndSecuritySection } from './about/DachAndSecuritySection';
import { FaqAndTechStackSection } from './about/FaqAndTechStackSection';
import { LicenseAndArchitectureSection } from './about/LicenseAndArchitectureSection';

interface UeberDbStudioTabProps {
  onOpenNewModal?: () => void;
}

export const UeberDbStudioTab: React.FC<UeberDbStudioTabProps> = ({ onOpenNewModal }) => {
  const store = useProjectStore();
  const ui = useUIStore();
  const [activeSection, setActiveSection] = useState<SectionView>('overview');

  const handleNavigate = (
    type: 'table_create' | 'query_designer' | 'create_report' | 'create_form' | 'table_data',
    id?: string
  ) => {
    if (store.projectId) {
      ui.setIsBackstageOpen(false);
      ui.setActiveTab('home');
      ui.setCurrentView({ type, tableId: id, queryId: id, reportId: id, formId: id } as any);
    } else if (onOpenNewModal) {
      onOpenNewModal();
    } else {
      ui.setBackstageActiveTab('neu');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#1e1e1e] text-neutral-100 overflow-y-auto select-none">
      <UeberDbStudioHeader
        activeSection={activeSection}
        setActiveSection={setActiveSection}
      />

      <div className="max-w-6xl mx-auto w-full px-6 lg:px-10 py-8">
        {activeSection === 'overview' && (
          <DesktopOverviewSection
            onNavigateAction={handleNavigate}
            projectLoaded={Boolean(store.projectId)}
            stats={{
              tables: store.tables?.length ?? 0,
              queries: store.queries?.length ?? 0,
              forms: store.forms?.length ?? 0,
              reports: store.reports?.length ?? 0,
            }}
          />
        )}

        {activeSection === 'databases' && <DatabasesAndDriversSection />}
        {activeSection === 'codegen' && <CodegenAndDevopsSection />}
        {activeSection === 'dach_security' && <DachAndSecuritySection />}
        {activeSection === 'faq' && <FaqAndTechStackSection />}
        {activeSection === 'license' && <LicenseAndArchitectureSection />}
      </div>
    </div>
  );
};
