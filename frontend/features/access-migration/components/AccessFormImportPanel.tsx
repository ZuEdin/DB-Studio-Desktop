import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileCode2, Info, LayoutTemplate, Upload } from 'lucide-react';
import {
  AccessCapabilitiesInfo,
  AccessFormImportMode,
  AccessFormMetadata,
} from '../services/accessMetadataTypes';
import {
  ACCESS_SAVE_AS_TEXT_VBA_SNIPPET,
  parseAccessSaveAsTextForm,
} from '../services/accessSaveAsTextParser';

interface AccessFormImportPanelProps {
  mode: AccessFormImportMode;
  onModeChange: (mode: AccessFormImportMode) => void;
  capabilities: AccessCapabilitiesInfo | null;
  accessComAvailable?: boolean;
  saveAsTextForms: AccessFormMetadata[];
  onSaveAsTextFormsLoaded: (forms: AccessFormMetadata[]) => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const AccessFormImportPanel: React.FC<AccessFormImportPanelProps> = ({
  mode,
  onModeChange,
  capabilities,
  accessComAvailable,
  saveAsTextForms,
  onSaveAsTextFormsLoaded,
  onShowToast,
}) => {
  const { t } = useTranslation();
  const txtInputRef = useRef<HTMLInputElement>(null);
  const [copiedMacro, setCopiedMacro] = useState(false);

  const isWindows =
    capabilities?.windowsOledbSupported ??
    (typeof navigator !== 'undefined' && /win/i.test(navigator.platform || navigator.userAgent));

  const handleTxtFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const parsed: AccessFormMetadata[] = [];
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const form = parseAccessSaveAsTextForm(text, file.name);
        if (form) parsed.push(form);
      } catch (err) {
        console.warn(`[AccessFormImportPanel] Could not parse file "${file.name}":`, err);
      }
    }
    if (parsed.length === 0) {
      onShowToast?.(t('dialogText.accessForms.invalidTxtToast'), 'warning');
      return;
    }
    onSaveAsTextFormsLoaded(parsed);
    onShowToast?.(t('dialogText.accessForms.loadedTxtToast', { count: parsed.length }), 'success');
  };

  const handleCopyMacro = () => {
    void navigator.clipboard.writeText(ACCESS_SAVE_AS_TEXT_VBA_SNIPPET);
    setCopiedMacro(true);
    setTimeout(() => setCopiedMacro(false), 2000);
  };

  return (
    <div className="mb-4 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <LayoutTemplate size={15} className="text-sky-400" />
          <span>{t('dialogText.accessForms.panelTitle')}</span>
        </div>

        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onModeChange('auto_com')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
              mode === 'auto_com'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t('dialogText.accessForms.modeDirect')}
          </button>
          <button
            type="button"
            onClick={() => onModeChange('save_as_text')}
            className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
              mode === 'save_as_text'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t('dialogText.accessForms.modeSaveAsText')}
          </button>
        </div>
      </div>

      {mode === 'auto_com' ? (
        <div
          className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            isWindows && accessComAvailable === true
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
              : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
          }`}
        >
          <Info size={14} className="shrink-0 mt-0.5" />
          <span>
            {!isWindows
              ? t('dialogText.accessForms.hintNonWindows')
              : accessComAvailable === true
                ? t('dialogText.accessForms.hintWindowsDetected')
                : accessComAvailable === false
                  ? t('dialogText.accessForms.hintWindowsMissingAccess')
                  : t('dialogText.accessForms.hintWindowsPrecheck')}
          </span>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400">{t('dialogText.accessForms.uploadTxtHint')}</p>
            <input
              ref={txtInputRef}
              type="file"
              accept=".txt"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleTxtFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => txtInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Upload size={13} />
              <span>{t('dialogText.accessForms.uploadTxtBtn')}</span>
            </button>
          </div>

          {saveAsTextForms.length > 0 && (
            <div className="p-2 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 space-y-1">
              <div className="font-semibold">
                {t('dialogText.accessForms.loadedCount', { count: saveAsTextForms.length })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {saveAsTextForms.map((f) => (
                  <span
                    key={f.id}
                    className="px-2 py-0.5 rounded bg-slate-900/80 border border-emerald-500/30 font-mono text-[10px]"
                  >
                    {f.name} ({f.controls?.length || 0})
                  </span>
                ))}
              </div>
            </div>
          )}

          <details className="text-[11px] text-slate-300">
            <summary className="cursor-pointer text-sky-300 hover:text-sky-200 flex items-center gap-1.5 select-none">
              <FileCode2 size={13} />
              <span>{t('dialogText.accessForms.macroToggle')}</span>
            </summary>
            <div className="mt-2 relative bg-slate-900 border border-slate-700 rounded-lg p-2.5">
              <button
                type="button"
                onClick={handleCopyMacro}
                className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                {copiedMacro ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
                <span>
                  {copiedMacro
                    ? t('dialogText.accessForms.copiedMacroBtn')
                    : t('dialogText.accessForms.copyMacroBtn')}
                </span>
              </button>
              <pre className="text-[10px] font-mono text-slate-300 overflow-x-auto pr-24">
                {ACCESS_SAVE_AS_TEXT_VBA_SNIPPET}
              </pre>
            </div>
          </details>
        </div>
      )}
    </div>
  );
};
