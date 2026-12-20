import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table2,
  SearchCode,
  LayoutTemplate,
  FileText,
  Cpu,
  HardDrive,
  FolderGit2,
  Shield,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

interface DesktopOverviewSectionProps {
  onNavigateAction: (
    type: 'table_create' | 'query_designer' | 'create_report' | 'create_form' | 'table_data',
    id?: string
  ) => void;
  projectLoaded: boolean;
  stats: {
    tables: number;
    queries: number;
    forms: number;
    reports: number;
  };
}

export const DesktopOverviewSection: React.FC<DesktopOverviewSectionProps> = ({
  onNavigateAction,
  projectLoaded,
  stats,
}) => {
  const { t } = useTranslation();

  const quickActions = [
    {
      title: t('about_sections.overview.mod_tables'),
      desc: t('about_sections.overview.mod_tables_desc'),
      count: t('about_sections.overview.mod_tables_count', { count: stats.tables }),
      icon: <Table2 size={18} className="text-indigo-400" />,
      action: () => onNavigateAction('table_create'),
    },
    {
      title: t('about_sections.overview.mod_queries'),
      desc: t('about_sections.overview.mod_queries_desc'),
      count: t('about_sections.overview.mod_queries_count', { count: stats.queries }),
      icon: <SearchCode size={18} className="text-emerald-400" />,
      action: () => onNavigateAction('query_designer'),
    },
    {
      title: t('about_sections.overview.mod_forms'),
      desc: t('about_sections.overview.mod_forms_desc'),
      count: t('about_sections.overview.mod_forms_count', { count: stats.forms }),
      icon: <LayoutTemplate size={18} className="text-amber-400" />,
      action: () => onNavigateAction('create_form'),
    },
    {
      title: t('about_sections.overview.mod_reports'),
      desc: t('about_sections.overview.mod_reports_desc'),
      count: t('about_sections.overview.mod_reports_count', { count: stats.reports }),
      icon: <FileText size={18} className="text-sky-400" />,
      action: () => onNavigateAction('create_report'),
    },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-indigo-300 font-bold text-sm">
            <Cpu size={16} /> {t('about_sections.overview.card_rust_title')}
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {t('about_sections.overview.card_rust_desc')}
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
            <HardDrive size={16} /> {t('about_sections.overview.card_dbsp_title')}
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {t('about_sections.overview.card_dbsp_desc')}
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
            <FolderGit2 size={16} /> {t('about_sections.overview.card_devops_title')}
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {t('about_sections.overview.card_devops_desc')}
          </p>
        </div>

        <div className="bg-[#232736] border border-[#32384d] rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sky-300 font-bold text-sm">
            <Shield size={16} /> {t('about_sections.overview.card_win_title')}
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            {t('about_sections.overview.card_win_desc')}
          </p>
        </div>
      </div>

      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles size={16} className="text-amber-400" />
              {t('about_sections.overview.modules_title')}
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              {projectLoaded
                ? t('about_sections.overview.modules_loaded')
                : t('about_sections.overview.modules_empty')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quickActions.map((item) => (
            <button
              key={item.title}
              onClick={item.action}
              className="group text-left bg-[#252938] hover:bg-[#2d3245] border border-[#353b50] hover:border-indigo-500/50 rounded-xl p-4 transition-all cursor-pointer flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-white">
                  {item.icon}
                  <span>{item.title}</span>
                  {projectLoaded && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#181b26] text-neutral-300 border border-[#33394f]">
                      {item.count}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">{item.desc}</p>
              </div>
              <ArrowRight
                size={16}
                className="text-neutral-500 group-hover:text-indigo-300 group-hover:translate-x-0.5 transition-all shrink-0 mt-1"
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
