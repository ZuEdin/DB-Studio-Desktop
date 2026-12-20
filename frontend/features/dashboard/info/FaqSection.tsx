import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, ChevronDown, ChevronUp, Lock, Code2, RefreshCw, FileSpreadsheet, ShieldCheck, Sparkles } from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
  tag: string;
}

export const FaqSection: React.FC = () => {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs: FaqItem[] = [
    { question: t('dashboard.info.faq.q1'), answer: t('dashboard.info.faq.a1'), tag: t('dashboard.info.faq.t1') },
    { question: t('dashboard.info.faq.q2'), answer: t('dashboard.info.faq.a2'), tag: t('dashboard.info.faq.t2') },
    { question: t('dashboard.info.faq.q3'), answer: t('dashboard.info.faq.a3'), tag: t('dashboard.info.faq.t3') },
    { question: t('dashboard.info.faq.q4'), answer: t('dashboard.info.faq.a4'), tag: t('dashboard.info.faq.t4') },
    { question: t('dashboard.info.faq.q5'), answer: t('dashboard.info.faq.a5'), tag: t('dashboard.info.faq.t5') },
    { question: t('dashboard.info.faq.q6'), answer: t('dashboard.info.faq.a6'), tag: t('dashboard.info.faq.t6') }
  ];

  return (
    <div className="bg-slate-50 py-20 px-6 border-b border-slate-200" id="faq-section">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-xs font-bold mb-3">
            <HelpCircle size={13} />
            <span>{t('dashboard.info.faq.badge')}</span>
          </div>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            {t('dashboard.info.faq.title')}
          </h2>
          <p className="text-slate-600 text-sm mt-2">
            {t('dashboard.info.faq.subtitle')}
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs transition-all"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 uppercase tracking-wider">
                      {faq.tag}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {faq.question}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-1 text-xs md:text-sm text-slate-600 leading-relaxed border-t border-slate-100 bg-slate-50/50">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Security & Privacy Banner */}
        <div className="mt-12 bg-slate-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 justify-between border border-slate-800 shadow-lg">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl shrink-0 mt-1">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white mb-1">
                {t('dashboard.info.faq.banner_title')}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xl">
                {t('dashboard.info.faq.banner_desc_1')}<strong>{t('dashboard.info.faq.banner_desc_bold')}</strong>{t('dashboard.info.faq.banner_desc_2')}
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
              {t('dashboard.info.faq.banner_badge')}
            </span>
          </div>
        </div>

      </div>
    </div>
  );
};
