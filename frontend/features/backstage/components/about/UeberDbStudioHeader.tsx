import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Compass,
  Database,
  Code2,
  ShieldCheck,
  HelpCircle,
  Cpu,
  FileText,
} from 'lucide-react';

export type SectionView =
  | 'overview'
  | 'databases'
  | 'codegen'
  | 'dach_security'
  | 'faq'
  | 'license';

interface UeberDbStudioHeaderProps {
  activeSection: SectionView;
  setActiveSection: (section: SectionView) => void;
}

const TABS: Array<{
  id: SectionView;
  label: string;
  icon: React.ReactNode;
  activeClass: string;
}> = [
  {
    id: 'overview',
    label: 'Überblick & Architektur',
    icon: <Compass size={14} />,
    activeClass: 'bg-indigo-600 text-white shadow-xs',
  },
  {
    id: 'databases',
    label: 'Datenbanken & Treiber',
    icon: <Database size={14} />,
    activeClass: 'bg-emerald-600 text-white shadow-xs',
  },
  {
    id: 'codegen',
    label: 'Code-Export & DevOps',
    icon: <Code2 size={14} />,
    activeClass: 'bg-sky-600 text-white shadow-xs',
  },
  {
    id: 'dach_security',
    label: 'DACH & Sicherheit',
    icon: <ShieldCheck size={14} />,
    activeClass: 'bg-amber-600 text-white shadow-xs',
  },
  {
    id: 'faq',
    label: 'FAQ & Tech-Stack',
    icon: <HelpCircle size={14} />,
    activeClass: 'bg-purple-600 text-white shadow-xs',
  },
  {
    id: 'license',
    label: 'Lizenz & Grundlage',
    icon: <FileText size={14} />,
    activeClass: 'bg-rose-600 text-white shadow-xs',
  },
];

export const UeberDbStudioHeader: React.FC<UeberDbStudioHeaderProps> = ({
  activeSection,
  setActiveSection,
}) => {
  const { t } = useTranslation();

  const tabLabels: Record<SectionView, string> = {
    overview: t('backstage.about_header.tab_overview'),
    databases: t('backstage.about_header.tab_databases'),
    codegen: t('backstage.about_header.tab_codegen'),
    dach_security: t('backstage.about_header.tab_dach_security'),
    faq: t('backstage.about_header.tab_faq'),
    license: 'Lizenz & Grundlage',
  };

  return (
    <div className="bg-[#171b26] border-b border-[#2d3142] px-6 lg:px-10 py-7">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 flex items-center gap-1.5">
            <Cpu size={13} className="text-indigo-400" /> {t('backstage.about_header.badge')}
          </span>
          <span className="text-xs text-neutral-500">•</span>
          <span className="text-xs text-emerald-300 font-semibold flex items-center gap-1">
            <CheckCircle2 size={14} className="text-emerald-400" /> {t('backstage.about_header.subbadge')}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight flex flex-wrap items-center gap-3">
              {t('backstage.about_header.title')}
              <span className="text-xs font-bold px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-mono">
                v2.5.0
              </span>
            </h1>
            <p className="text-xs md:text-sm text-neutral-300 max-w-3xl leading-relaxed mt-1.5">
              {t('backstage.about_header.description')}
            </p>
          </div>

          <div className="bg-[#1c2033] border border-[#303852] rounded-xl p-3.5 px-4 shrink-0 flex items-center gap-3 shadow-md">
            <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <Cpu size={20} className="text-indigo-400" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-neutral-400">{t('backstage.about_header.runtime_label')}</div>
              <div className="text-sm font-bold text-white">
                Tauri 2.x <span className="text-xs font-normal text-neutral-400">(Rust + React 18)</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-3 border-t border-[#2d3142]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeSection === tab.id
                  ? tab.activeClass
                  : 'bg-[#252836] text-neutral-300 hover:bg-[#313548] hover:text-white border border-[#34394d]'
              }`}
            >
              {tab.icon}
              <span>{tabLabels[tab.id]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
