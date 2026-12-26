import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, Download, ShieldAlert, Award, FileText } from 'lucide-react';
import licenseText from '../../../../../LICENSE.txt?raw';
import noticeUrl from '../../../../../NOTICE.txt?url';
import projectDe from '../../../../../docs/PROJECT.de.md?raw';
import projectEn from '../../../../../docs/PROJECT.en.md?raw';
import noticesUrl from '../../../../../THIRD-PARTY-NOTICES.txt?url';

export const LicenseAndArchitectureSection: React.FC = () => {
  const { t, i18n } = useTranslation();
  const german = i18n.language.split('-')[0] === 'de';
  const fileName = 'LICENSE.txt';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(licenseText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignorieren
    }
  };

  const handleDownload = () => {
    const blob = new Blob([licenseText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-indigo-950/35 border border-indigo-500/40 flex items-start gap-3">
          <Award size={20} className="text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">Apache License 2.0</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {german
                ? 'Copyright 2026 Edin Zubovic. Für die Weitergabe gilt Abschnitt 4 der Lizenz.'
                : 'Copyright 2026 Edin Zubovic. See section 4 of the license for redistribution terms.'}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3">
          <ShieldAlert size={20} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">{german ? 'Haftungsausschluss' : 'Disclaimer'} (AS IS)</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {german
                ? 'Die Abschnitte 7 und 8 der Apache License regeln Gewährleistung und Haftung.'
                : 'Sections 7 and 8 of the Apache License address warranty and liability.'}
            </p>
          </div>
        </div>
      </div>

      {/* Aktionsleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#252526] border border-[#383838]">
        <div className="flex items-center gap-2 text-xs text-neutral-300">
          <FileText size={15} className="text-rose-400" />
          <span className="font-mono font-semibold text-white">{fileName}</span>
          <a className="text-indigo-300 underline" href={noticeUrl} download="NOTICE.txt">NOTICE.txt</a>
          <a className="text-indigo-300 underline" href={noticesUrl} download="THIRD-PARTY-NOTICES.txt">
            {german ? 'Drittanbieter-Hinweise herunterladen' : 'Download third-party notices'}
          </a>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#333334] hover:bg-[#3f3f41] border border-[#4a4a4d] text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>{copied ? t('tables.common.copied') : t('sharedBtns.copyLicenseMd').replace('LICENSE.md', fileName)}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Download size={13} />
            <span>{t('sharedBtns.saveLicenseMd').replace('LICENSE.md', fileName)}</span>
          </button>
        </div>
      </div>

      <pre className="p-5 rounded-xl bg-[#161821] text-xs text-neutral-200 whitespace-pre-wrap select-text">{licenseText}</pre>
      <div className="p-6 rounded-2xl bg-[#161821] border border-[#2d3142] prose prose-invert prose-sm max-w-none select-text">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{german ? projectDe : projectEn}</ReactMarkdown>
      </div>
    </div>
  );
};
