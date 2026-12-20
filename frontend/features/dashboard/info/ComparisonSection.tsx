import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X, Sparkles, ShieldCheck, Code2, Database, Zap, Cpu } from 'lucide-react';

export const ComparisonSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="bg-slate-900 text-white py-20 px-6 border-b border-slate-800" id="comparison-section">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-500/10 border border-blue-400/20 text-blue-300 rounded-full text-xs font-bold mb-4">
            <Sparkles size={13} className="text-blue-400" />
            <span>{t('dashboard.info.comparison.badge')}</span>
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            {t('dashboard.info.comparison.title')}
          </h2>
          <p className="text-slate-400 text-sm md:text-base max-w-2xl mx-auto mt-3 leading-relaxed">
            {t('dashboard.info.comparison.subtitle')}
          </p>
        </div>

        {/* 3-Spalten Vergleichs-Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          
          {/* Spalte 1: Legacy (MS Access / FileMaker) */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-700 pb-4 mb-5">
                <div>
                  <h3 className="font-bold text-lg text-slate-200">{t('dashboard.info.comparison.col1_title')}</h3>
                  <p className="text-xs text-slate-400">{t('dashboard.info.comparison.col1_sub')}</p>
                </div>
                <span className="px-2.5 py-1 rounded bg-slate-700 text-slate-300 text-[10px] font-bold uppercase">
                  {t('dashboard.info.comparison.col1_badge')}
                </span>
              </div>

              <ul className="space-y-3.5 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col1_p1')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col1_p2')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col1_p3')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col1_p4')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col1_p5')}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-700 text-[11px] text-slate-400">
              <span className="font-bold block text-slate-300">{t('dashboard.info.comparison.conclusion_label')}</span>
              {t('dashboard.info.comparison.col1_conclusion')}
            </div>
          </div>

          {/* Spalte 2: Proprietäre No-Code SaaS */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-700 pb-4 mb-5">
                <div>
                  <h3 className="font-bold text-lg text-slate-200">{t('dashboard.info.comparison.col2_title')}</h3>
                  <p className="text-xs text-slate-400">{t('dashboard.info.comparison.col2_sub')}</p>
                </div>
                <span className="px-2.5 py-1 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[10px] font-bold uppercase">
                  {t('dashboard.info.comparison.col2_badge')}
                </span>
              </div>

              <ul className="space-y-3.5 text-xs text-slate-300">
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col2_p1')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col2_p2_bold')}</strong>{t('dashboard.info.comparison.col2_p2_rest')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col2_p3')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col2_p4')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <X size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <span>{t('dashboard.info.comparison.col2_p5')}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-700 text-[11px] text-slate-400">
              <span className="font-bold block text-slate-300">{t('dashboard.info.comparison.conclusion_label')}</span>
              {t('dashboard.info.comparison.col2_conclusion')}
            </div>
          </div>

          {/* Spalte 3: DB STUDIO PRO (Der Gewinner) */}
          <div className="bg-slate-900 border-2 border-blue-500/80 rounded-2xl p-6 flex flex-col justify-between shadow-2xl relative">
            <div className="absolute -top-3.5 right-6 bg-blue-600 text-white text-[11px] font-extrabold px-3 py-0.5 rounded-full shadow-md flex items-center gap-1">
              <Sparkles size={11} />
              <span>{t('dashboard.info.comparison.col3_ribbon')}</span>
            </div>

            <div>
              <div className="flex items-center justify-between border-b border-blue-500/30 pb-4 mb-5">
                <div>
                  <h3 className="font-bold text-lg text-white flex items-center gap-2">
                    {t('dashboard.info.comparison.col3_title')}
                  </h3>
                  <p className="text-xs text-blue-200">{t('dashboard.info.comparison.col3_sub')}</p>
                </div>
                <span className="px-2.5 py-1 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold uppercase">
                  {t('dashboard.info.comparison.col3_badge')}
                </span>
              </div>

              <ul className="space-y-3.5 text-xs text-slate-200">
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 font-bold shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col3_p1_bold')}</strong>{t('dashboard.info.comparison.col3_p1_rest')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 font-bold shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col3_p2_bold')}</strong>{t('dashboard.info.comparison.col3_p2_rest')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 font-bold shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col3_p3_bold')}</strong>{t('dashboard.info.comparison.col3_p3_rest')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 font-bold shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col3_p4_bold')}</strong>{t('dashboard.info.comparison.col3_p4_rest')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check size={16} className="text-emerald-400 font-bold shrink-0 mt-0.5" />
                  <span><strong>{t('dashboard.info.comparison.col3_p5_bold')}</strong>{t('dashboard.info.comparison.col3_p5_rest')}</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-4 border-t border-blue-500/30 text-[11px] text-blue-200">
              <span className="font-bold block text-white">{t('dashboard.info.comparison.conclusion_label')}</span>
              {t('dashboard.info.comparison.col3_conclusion')}
            </div>
          </div>

        </div>

        {/* Feature Highlights Quick Bar */}
        <div className="mt-12 bg-slate-800/40 border border-slate-700/60 rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
          <div className="p-2">
            <div className="text-xl md:text-2xl font-black text-blue-400 mb-1">{t('dashboard.info.comparison.stat1_val')}</div>
            <div className="text-[11px] text-slate-300">{t('dashboard.info.comparison.stat1_lbl')}</div>
          </div>
          <div className="p-2">
            <div className="text-xl md:text-2xl font-black text-emerald-400 mb-1">{t('dashboard.info.comparison.stat2_val')}</div>
            <div className="text-[11px] text-slate-300">{t('dashboard.info.comparison.stat2_lbl')}</div>
          </div>
          <div className="p-2">
            <div className="text-xl md:text-2xl font-black text-purple-400 mb-1">{t('dashboard.info.comparison.stat3_val')}</div>
            <div className="text-[11px] text-slate-300">{t('dashboard.info.comparison.stat3_lbl')}</div>
          </div>
          <div className="p-2">
            <div className="text-xl md:text-2xl font-black text-amber-400 mb-1">{t('dashboard.info.comparison.stat4_val')}</div>
            <div className="text-[11px] text-slate-300">{t('dashboard.info.comparison.stat4_lbl')}</div>
          </div>
        </div>

      </div>
    </div>
  );
};
