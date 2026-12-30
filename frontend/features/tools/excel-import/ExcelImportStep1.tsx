import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload, FileSpreadsheet, GitBranch, CheckSquare, Square } from 'lucide-react';

interface ExcelImportStep1Props {
  fileName?: string;
  sheetNames: string[];
  loading: boolean;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  selectSheet: (name: string) => void;
  selectMultipleSheets?: (names: string[]) => void;
  reset: () => void;
}

export const ExcelImportStep1: React.FC<ExcelImportStep1Props> = ({
  sheetNames,
  fileName,
  loading,
  handleFileUpload,
  selectSheet,
  selectMultipleSheets,
  reset,
}) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [checkedSheets, setCheckedSheets] = useState<string[]>([]);

  React.useEffect(() => {
    if (sheetNames.length > 1) {
      setCheckedSheets(sheetNames);
    } else {
      setCheckedSheets([]);
    }
  }, [sheetNames]);

  const toggleChecked = (name: string) => {
    setCheckedSheets((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  if (sheetNames.length <= 1) {
    return (
      <div className="flex flex-col items-center justify-center h-full border-2 border-dashed border-slate-300 rounded-xl bg-slate-100 hover:bg-white transition-colors gap-4">
        <div className="p-6 bg-green-100 rounded-full text-green-600">
          <Upload size={48} />
        </div>
        <div className="text-center">
          <h3 className="text-lg font-bold text-slate-700">Excel-Datei hier ablegen</h3>
          <p className="text-slate-500 text-sm">oder klicken zum Auswählen (.xlsx, .xls, .csv)</p>
        </div>
        <input 
          type="file" 
          accept=".xlsx, .xls, .csv" 
          ref={fileInputRef} 
          className="hidden" 
          onChange={handleFileUpload}
        />
        <button 
          type="button"
          onClick={() => fileInputRef.current?.click()} 
          disabled={loading}
          className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded font-bold shadow-md transition-all"
        >
          {loading ? t('toolButtons.readingFile') : t('toolButtons.chooseFile')}
        </button>
      </div>
    );
  }

  if (sheetNames.length > 1) {
    return (
      <div className="flex flex-col h-full gap-6 max-w-2xl mx-auto justify-center">
        <div className="text-center">
          <div className="inline-block p-4 bg-green-100 text-green-700 rounded-full mb-3 animate-pulse">
            <FileSpreadsheet size={32} />
          </div>
          <h3 className="text-xl font-bold text-slate-800">Mehrere Arbeitsblätter gefunden</h3>
          <p className="text-slate-500 text-sm mt-1">
            Die Datei <strong>{fileName}</strong> enthält mehrere Mappenblätter. Welches Arbeitsblatt möchten Sie importieren?
          </p>
        </div>
        
        <div className="grid grid-cols-2 gap-3 max-h-[250px] overflow-y-auto p-2">
          {sheetNames.map((sheetName, sIdx) => {
            const isChecked = checkedSheets.includes(sheetName);
            return (
              <div
                key={sIdx}
                className="flex items-center gap-2 p-3 bg-white border border-slate-200 hover:border-green-500 hover:bg-green-50/40 rounded-xl transition-all shadow-sm"
              >
                {selectMultipleSheets && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => toggleChecked(sheetName)}
                    title="Für gemeinsamen Multi-Sheet-Import auswählen"
                    className="p-1 text-emerald-600 hover:text-emerald-700 shrink-0 cursor-pointer"
                  >
                    {isChecked ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => selectSheet(sheetName)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left group cursor-pointer"
                >
                  <div className="p-2 bg-slate-100 group-hover:bg-green-100 text-slate-500 group-hover:text-green-600 rounded-lg shrink-0">
                    <FileSpreadsheet size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-700 truncate group-hover:text-green-800">{sheetName}</p>
                    <p className="text-xs text-slate-400">{t('toolButtons.worksheet')} {sIdx + 1} · Einzeln öffnen</p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {selectMultipleSheets && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="text-xs text-emerald-900">
              <strong>Multi-Sheet-Import:</strong> {checkedSheets.length} von {sheetNames.length} Arbeitsblättern ausgewählt — Beziehungen (1:N / 1:1) im nächsten Schritt direkt konfigurieren.
            </div>
            <button
              type="button"
              disabled={loading || checkedSheets.length < 2}
              onClick={() => selectMultipleSheets(checkedSheets)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
            >
              <GitBranch size={14} />
              Gemeinsam importieren ({checkedSheets.length})
            </button>
          </div>
        )}
        
        <button
          type="button"
          disabled={loading}
          onClick={reset}
          className="text-xs text-slate-400 hover:text-slate-600 text-center underline"
        >
          {t('toolButtons.chooseAnotherFile')}
        </button>
      </div>
    );
  }

  return null;
};
