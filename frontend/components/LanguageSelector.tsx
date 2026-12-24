
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';

export const LanguageSelector: React.FC = () => {
  const { i18n } = useTranslation();

  const languages = [
    { code: 'de', label: 'DE · Deutsch' },
    { code: 'en', label: 'EN · English' },
    { code: 'fr', label: 'FR · Français' },
    { code: 'it', label: 'IT · Italiano' },
    { code: 'es', label: 'ES · Español' },
    { code: 'nl', label: 'NL · Nederlands' },
    { code: 'pl', label: 'PL · Polski' },
    { code: 'pt', label: 'PT · Português' },
    { code: 'sv', label: 'SV · Svenska' },
    { code: 'da', label: 'DA · Dansk' },
    { code: 'cs', label: 'CS · Čeština' },
    { code: 'tr', label: 'TR · Türkçe' },
    { code: 'ja', label: 'JA · 日本語' },
    { code: 'ko', label: 'KO · 한국어' },
    { code: 'zh-CN', label: 'ZH · 中文' },
    { code: 'uk', label: 'UK · Українська' },
    { code: 'no', label: 'NO · Norsk' },
    { code: 'bs', label: 'BiH/HR/SR' },
  ];

  return (
    <div className="flex items-center gap-1.5 bg-slate-700/80 hover:bg-slate-700 rounded px-2.5 py-1 ml-1 border border-slate-600/60">
      <Globe size={13} className="text-slate-300 shrink-0" />
      <select 
        value={i18n.resolvedLanguage || i18n.language} 
        onChange={(e) => i18n.changeLanguage(e.target.value)}
        className="bg-transparent text-white text-xs font-semibold outline-none cursor-pointer border-none pr-1"
      >
        {languages.map(lang => (
          <option key={lang.code} value={lang.code} className="text-slate-800">
            {lang.label}
          </option>
        ))}
      </select>
    </div>
  );
};
