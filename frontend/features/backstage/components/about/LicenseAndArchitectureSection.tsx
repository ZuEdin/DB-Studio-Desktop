import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check, Download, ShieldAlert, Award, FileText } from 'lucide-react';
import licenseMd from '../../../../../LICENSE.md?raw';

export const LicenseAndArchitectureSection: React.FC = () => {
  const { t } = useTranslation();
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
    a.download = 'LICENSE.md';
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
            <h3 className="text-sm font-bold text-white">Offene Nutzung · Grundlage: EdinZubovic</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              Jeder darf diese Software frei verwenden, anpassen und weitergeben – solange der Name{' '}
              <strong className="text-indigo-300">EdinZubovic</strong> als ursprüngliche Grundlage sowie die
              Architektur- und Lizenzhinweise erhalten bleiben.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3">
          <ShieldAlert size={20} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">Haftungsausschluss (AS IS)</h3>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">
              Bereitstellung ohne Gewährleistung. Keine Haftung für Schäden am PC, Datenverlust,
              Systemkonfigurationen oder Folgeschäden – Nutzung auf eigene Verantwortung.
            </p>
          </div>
        </div>
      </div>

      {/* Aktionsleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#252526] border border-[#383838]">
        <div className="flex items-center gap-2 text-xs text-neutral-300">
          <FileText size={15} className="text-rose-400" />
          <span className="font-mono font-semibold text-white">LICENSE.md</span>
          <span className="text-neutral-500">· Direkt aus dem Projekt-Repository eingebettet</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#333334] hover:bg-[#3f3f41] border border-[#4a4a4d] text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>{copied ? t('tables.common.copied') : t('sharedBtns.copyLicenseMd')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Download size={13} />
            <span>{t('sharedBtns.saveLicenseMd')}</span>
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
