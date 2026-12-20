import React from 'react';
import { useTranslation } from 'react-i18next';
import { Code2, GitBranch, Package, Globe, CheckCircle2 } from 'lucide-react';

export const CodegenAndDevopsSection: React.FC = () => {
  const { t } = useTranslation();

  const targets = [
    { title: t('about_sections.codegen.t_dotnet'), desc: t('about_sections.codegen.d_dotnet') },
    { title: t('about_sections.codegen.t_web'), desc: t('about_sections.codegen.d_web') },
    { title: t('about_sections.codegen.t_php'), desc: t('about_sections.codegen.d_php') },
    { title: t('about_sections.codegen.t_sql'), desc: t('about_sections.codegen.d_sql') },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Code2 size={20} className="text-sky-400" />
          <h2 className="text-lg font-bold text-white">{t('about_sections.codegen.title')}</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {targets.map((target) => (
            <div
              key={target.title}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-1.5"
            >
              <div className="font-bold text-sm text-white">{target.title}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{target.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <GitBranch size={16} className="text-emerald-400" /> {t('about_sections.codegen.git_title')}
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.codegen.git_1')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.codegen.git_2')}</span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Package size={16} className="text-indigo-400" /> {t('about_sections.codegen.build_title')}
          </h3>
          <ul className="space-y-2 text-xs text-neutral-300">
            <li className="flex items-start gap-2">
              <Globe size={14} className="text-indigo-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.codegen.build_1')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-indigo-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.codegen.build_2')}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
