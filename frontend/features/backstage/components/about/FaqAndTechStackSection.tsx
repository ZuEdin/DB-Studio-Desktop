import React from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, Layers } from 'lucide-react';

export const FaqAndTechStackSection: React.FC = () => {
  const { t } = useTranslation();

  const faqs = [
    { q: t('about_sections.faq.q1'), a: t('about_sections.faq.a1') },
    { q: t('about_sections.faq.q2'), a: t('about_sections.faq.a2') },
    { q: t('about_sections.faq.q3'), a: t('about_sections.faq.a3') },
    { q: t('about_sections.faq.q4'), a: t('about_sections.faq.a4') },
  ];

  const stack = [
    { label: t('about_sections.faq.s_shell'), value: 'Tauri 2.x (Windows NSIS / MSI)' },
    { label: t('about_sections.faq.s_engine'), value: 'Rust (rusqlite, sqlx, tiberius, reqwest, lettre)' },
    { label: t('about_sections.faq.s_ui'), value: 'React 18, TypeScript, Vite 6, Tailwind CSS' },
    { label: t('about_sections.faq.s_state'), value: 'Zustand, Immer, sql.js (WASM)' },
    { label: t('about_sections.faq.s_office'), value: 'mdb-reader, Windows ACE / OLEDB Bridge' },
    { label: t('about_sections.faq.s_docs'), value: 'jsPDF, SheetJS (xlsx), Recharts, React Flow' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <HelpCircle size={20} className="text-purple-400" />
          <h2 className="text-lg font-bold text-white">{t('about_sections.faq.title')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="bg-[#242838] border border-[#343a50] rounded-xl p-4 space-y-1.5"
            >
              <div className="font-bold text-xs text-white">{item.q}</div>
              <p className="text-xs text-neutral-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#1b1f2c] border border-[#2f3548] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers size={20} className="text-indigo-400" />
          <h2 className="text-lg font-bold text-white">{t('about_sections.faq.stack_title')}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {stack.map((item) => (
            <div
              key={item.label}
              className="bg-[#242838] border border-[#343a50] rounded-lg p-3 space-y-1"
            >
              <div className="text-[10px] uppercase font-bold text-neutral-400">{item.label}</div>
              <div className="text-xs font-semibold text-neutral-100">{item.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
