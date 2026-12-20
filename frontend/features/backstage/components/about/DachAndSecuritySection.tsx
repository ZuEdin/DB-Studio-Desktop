import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, FileCheck2, Lock, CheckCircle2 } from 'lucide-react';

export const DachAndSecuritySection: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 size={20} className="text-amber-400" />
            <h2 className="text-base font-bold text-white">{t('about_sections.dach.title')}</h2>
          </div>
          <ul className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.item_1')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.item_2')}</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={14} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.item_3')}</span>
            </li>
          </ul>
        </div>

        <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-rose-400" />
            <h2 className="text-base font-bold text-white">{t('about_sections.dach.sec_title')}</h2>
          </div>
          <ul className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.sec_1')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.sec_2')}</span>
            </li>
            <li className="flex items-start gap-2">
              <Lock size={14} className="text-rose-400 shrink-0 mt-0.5" />
              <span>{t('about_sections.dach.sec_3')}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
