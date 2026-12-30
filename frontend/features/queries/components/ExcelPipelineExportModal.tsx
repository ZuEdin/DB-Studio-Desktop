import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Code2, Copy, Download, FileSpreadsheet, Sparkles, X } from 'lucide-react';
import {
  buildExcelPipelineWorkbook,
  generateExcelOfficeScript,
  generateExcelVbaModule,
  runExcelPipeline,
  type ExcelPipelineSpec,
} from '../../tools/excel-import/excelPipelineExport';

interface ExcelPipelineExportModalProps {
  queryName: string;
  columns: string[];
  rows: Record<string, any>[];
  onClose: () => void;
}

export const ExcelPipelineExportModal: React.FC<ExcelPipelineExportModalProps> = ({
  queryName,
  columns,
  rows,
  onClose,
}) => {
  const { i18n } = useTranslation();
  const isGerman = (i18n.language || 'de').toLowerCase().startsWith('de');

  const safeBaseName = useMemo(
    () => (queryName || 'Abfrage').replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 28) || 'Abfrage',
    [queryName]
  );

  const [activeTab, setActiveTab] = useState<'xlsx' | 'vba' | 'office_script'>('xlsx');
  const [sheetName, setSheetName] = useState(safeBaseName);
  const [addAutoFilter, setAddAutoFilter] = useState(true);
  const [addSummaryFormulaRow, setAddSummaryFormulaRow] = useState(true);
  const [filterField, setFilterField] = useState('');
  const [filterEquals, setFilterEquals] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const pipelineSpec: ExcelPipelineSpec = useMemo(
    () => ({
      id: `pipe_${safeBaseName.toLowerCase()}`,
      name: safeBaseName,
      targetSheetName: (sheetName || safeBaseName).slice(0, 31),
      columns,
      filterField: filterField || undefined,
      filterEquals: filterField ? filterEquals : undefined,
      sortBy: sortBy || undefined,
    }),
    [safeBaseName, sheetName, columns, filterField, filterEquals, sortBy]
  );

  const vbaCode = useMemo(() => generateExcelVbaModule(pipelineSpec), [pipelineSpec]);
  const officeScriptCode = useMemo(() => generateExcelOfficeScript(pipelineSpec), [pipelineSpec]);

  const handleExportXlsx = () => {
    const usePipeline = Boolean(filterField || sortBy);
    let bytes: Uint8Array;
    let exportedCount: number;

    if (usePipeline) {
      const result = runExcelPipeline(rows, pipelineSpec);
      bytes = result.bytes;
      exportedCount = result.exportedRowCount;
    } else {
      bytes = buildExcelPipelineWorkbook({
        sheetName: pipelineSpec.targetSheetName,
        columns,
        rows,
        addAutoFilter,
        addSummaryFormulaRow,
      });
      exportedCount = rows.length;
    }

    const blob = new Blob([bytes.slice().buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeBaseName}_Pipeline.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportStatus(
      isGerman
        ? `${exportedCount} Zeilen in Arbeitsblatt „${pipelineSpec.targetSheetName}“ exportiert.`
        : `Exported ${exportedCount} rows to sheet "${pipelineSpec.targetSheetName}".`
    );
  };

  const handleDownloadVba = () => {
    const blob = new Blob([vbaCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Mod_${safeBaseName}.bas`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyCode = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-900 px-5 py-3.5 text-white border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                {isGerman
                  ? 'Excel-Pipeline-Export (AutoFilter, Summenformeln, VBA & Office Script)'
                  : 'Excel Pipeline Export (AutoFilter, Summary Formulas, VBA & Office Script)'}
              </h3>
              <p className="text-xs text-slate-400">
                {queryName} · {rows.length} {isGerman ? 'Zeilen' : 'rows'} · {columns.length}{' '}
                {isGerman ? 'Spalten' : 'columns'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X size={14} />
            <span>{isGerman ? 'Schließen' : 'Close'}</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-200 bg-slate-100 px-5 pt-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('xlsx')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg border-t border-x px-3.5 py-2 text-xs font-bold cursor-pointer ${
              activeTab === 'xlsx'
                ? 'bg-white text-emerald-700 border-slate-200 -mb-px'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet size={13} />
            <span>{isGerman ? 'Excel-Arbeitsblatt (.xlsx)' : 'Excel Worksheet (.xlsx)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vba')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg border-t border-x px-3.5 py-2 text-xs font-bold cursor-pointer ${
              activeTab === 'vba'
                ? 'bg-white text-indigo-700 border-slate-200 -mb-px'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 size={13} />
            <span>VBA-Modul (.bas)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('office_script')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg border-t border-x px-3.5 py-2 text-xs font-bold cursor-pointer ${
              activeTab === 'office_script'
                ? 'bg-white text-blue-700 border-slate-200 -mb-px'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles size={13} />
            <span>Office Script (Excel 365)</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'xlsx' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isGerman ? 'Arbeitsblattname (max. 31 Zeichen)' : 'Worksheet name (max 31 chars)'}
                  </label>
                  <input
                    type="text"
                    maxLength={31}
                    value={sheetName}
                    onChange={(e) => setSheetName(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isGerman ? 'Optional sortieren nach Spalte' : 'Optional sort by column'}
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="">{isGerman ? '— Keine zusätzliche Sortierung —' : '— No extra sorting —'}</option>
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isGerman ? 'Pipeline-Filterspalte (optional)' : 'Pipeline filter column (optional)'}
                  </label>
                  <select
                    value={filterField}
                    onChange={(e) => setFilterField(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="">{isGerman ? '— Alle Zeilen übernehmen —' : '— Keep all rows —'}</option>
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isGerman ? 'Filterwert (exakter Vergleich)' : 'Filter value (exact match)'}
                  </label>
                  <input
                    type="text"
                    value={filterEquals}
                    disabled={!filterField}
                    onChange={(e) => setFilterEquals(e.target.value)}
                    placeholder={isGerman ? 'z. B. offen' : 'e.g. open'}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addAutoFilter}
                    onChange={(e) => setAddAutoFilter(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    {isGerman
                      ? 'Excel-AutoFilter auf Kopfzeile setzen (!autofilter)'
                      : 'Add Excel AutoFilter on header row (!autofilter)'}
                  </span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addSummaryFormulaRow}
                    onChange={(e) => setAddSummaryFormulaRow(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    {isGerman
                      ? 'Summen- und Zählformel-Zeile anfügen (COUNTA & SUM für numerische Spalten)'
                      : 'Append summary formula row (COUNTA & SUM for numeric columns)'}
                  </span>
                </label>
              </div>

              {exportStatus && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {exportStatus}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={rows.length === 0 || columns.length === 0}
                  onClick={handleExportXlsx}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <Download size={14} />
                  <span>
                    {isGerman
                      ? 'Als Excel-Arbeitsblatt mit AutoFilter & Summenformel exportieren'
                      : 'Export Excel Worksheet with AutoFilter & Summary Formulas'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'vba' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  {isGerman
                    ? 'Fertiges Excel-VBA-Modul (.bas) zum direkten Import im VBA-Editor (Alt+F11).'
                    : 'Ready-to-import Excel VBA module (.bas) for the VBA Editor (Alt+F11).'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(vbaCode)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {copiedCode ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    <span>{copiedCode ? (isGerman ? 'Kopiert' : 'Copied') : isGerman ? 'VBA kopieren' : 'Copy VBA'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadVba}
                    className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>.bas {isGerman ? 'speichern' : 'save'}</span>
                  </button>
                </div>
              </div>
              <pre className="rounded-lg bg-slate-950 p-4 text-xs font-mono text-emerald-300 overflow-x-auto max-h-72">
                {vbaCode}
              </pre>
            </div>
          )}

          {activeTab === 'office_script' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  {isGerman
                    ? 'TypeScript-Office-Script für Excel im Web / Microsoft 365 (Automatisieren → Neues Skript).'
                    : 'TypeScript Office Script for Excel on the Web / Microsoft 365 (Automate → New Script).'}
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyCode(officeScriptCode)}
                  className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                  <span>
                    {copiedCode
                      ? isGerman
                        ? 'Kopiert'
                        : 'Copied'
                      : isGerman
                      ? 'Office Script kopieren'
                      : 'Copy Office Script'}
                  </span>
                </button>
              </div>
              <pre className="rounded-lg bg-slate-950 p-4 text-xs font-mono text-sky-300 overflow-x-auto max-h-72">
                {officeScriptCode}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
