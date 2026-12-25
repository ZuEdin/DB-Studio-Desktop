import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, Download, ShieldAlert, Award, FileText } from 'lucide-react';
import licenseDe from '../../../../../LICENSE.md?raw';
import licenseEn from '../../../../../LICENSE.en.md?raw';
import noticesUrl from '../../../../../THIRD-PARTY-NOTICES.txt?url';

export const LicenseAndArchitectureSection: React.FC = () => {
  const { t, i18n } = useTranslation();
  const german = i18n.language.split('-')[0] === 'de';
  const licenseMd = german ? licenseDe : licenseEn;
  const fileName = german ? 'LICENSE.md' : 'LICENSE.en.md';
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(licenseMd);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignorieren
    }
  };

  const handleDownload = () => {
    const blob = new Blob([licenseMd], { type: 'text/markdown;charset=utf-8' });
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
      {/* Highlight-Karten: Urheber/Grundlage & Haftungsausschluss */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-indigo-950/35 border border-indigo-500/40 flex items-start gap-3">
          <Award size={20} className="text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">{german ? 'Offene Nutzung · Grundlage' : 'Original work by'} EdinZubovic</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {german
                ? 'Nutzung, Änderung und Weitergabe sind unter den folgenden Bedingungen gestattet. Namensnennung und Hinweise müssen erhalten bleiben. Änderungen sind kenntlich zu machen.'
                : 'Use, modification and distribution are permitted under the terms below. Retain the attribution and notices and identify any changes.'}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3">
          <ShieldAlert size={20} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">{german ? 'Haftungsausschluss' : 'Disclaimer'} (AS IS)</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              {german
                ? 'Bereitstellung ohne Gewährleistung. Nutzung auf eigene Verantwortung. Einzelheiten stehen in Abschnitt 2.'
                : 'Provided without warranty. Use at your own risk. See section 2 for details.'}
            </p>
          </div>
        </div>
      </div>

      {/* Aktionsleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#252526] border border-[#383838]">
        <div className="flex items-center gap-2 text-xs text-neutral-300">
          <FileText size={15} className="text-rose-400" />
          <span className="font-mono font-semibold text-white">{fileName}</span>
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

      {/* Gerendertes LICENSE.md */}
      <div className="p-6 rounded-2xl bg-[#161821] border border-[#2d3142] prose prose-invert prose-sm max-w-none select-text">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{licenseMd}</ReactMarkdown>
      </div>
    </div>
  );
};
