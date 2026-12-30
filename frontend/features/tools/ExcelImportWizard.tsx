import { exact, isInteger } from '../../config/sqlTypes';
import { backupBeforeChange } from '../../services/backupBeforeChange';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadFileSheet } from './excel-import/loadFileSheet';
import md5 from 'md5';
import { X, ArrowRight, Database, FileSpreadsheet, Zap } from 'lucide-react';
import { isTauriRuntime } from '../../services/tauriIpc';
import {
  type ExcelSheetMeta,
  excelInspectWorkbook,
} from '../../services/localOpsService';

import { Table, Field, FieldType, Relationship } from '../../types/index';
import { inferFieldType } from '../../utils/apiImportHelper';

// Subcomponents & Helpers
import { convertValueToDateFormat } from './excel-import/excelImportHelper';
import { ExcelImportStep1 } from './excel-import/ExcelImportStep1';
import { ExcelImportStep2, ColumnMapping } from './excel-import/ExcelImportStep2';
import { ExcelImportStep3 } from './excel-import/ExcelImportStep3';
import { ExcelMultiSheetRelationStep } from './excel-import/ExcelMultiSheetRelationStep';
import {
  detectMultiSheetRelationships,
  isForeignKeyMatchForTable,
  type ProposedExcelRelation,
  type SheetTableCandidate,
} from './excel-import/multiSheetRelations';
import { toCleanSnakeCase } from '../../utils/cleanCodeNaming';

import { loadNativeSheet, uniqueColumnNames, validTargets } from './excel-import/sheetData';

type Source = { name: string } & (
  | { path: string; sheets: ExcelSheetMeta[] }
  | { file: File, names: string[] }
);

interface ExcelImportWizardProps {
  tables?: Table[];
  onSave: (table: Table, newRelations?: Relationship[]) => void;
  onClose: () => void;
}

export const ExcelImportWizard: React.FC<ExcelImportWizardProps> = ({ tables, onSave, onClose }) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [source, setSource] = useState<Source | null>(null);
  const [rawRows, setRawRows] = useState<any[][]>([]); // Array of Arrays
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [tableName, setTableName] = useState('');
  const [loading, setLoading] = useState(false);
  const cancelled = useRef(false);
  const parser = useRef<AbortController | null>(null);
  React.useEffect(() => () => { parser.current?.abort(); }, []);
  const parseFile = (file: File, index?: number) => {
    parser.current?.abort();
    parser.current = new AbortController();
    return loadFileSheet(file, parser.current.signal, index);
  };

  // Sheet states
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  // Multi-sheet batch import + interactive relationship builder
  const [multiSheetCandidates, setMultiSheetCandidates] = useState<SheetTableCandidate[] | null>(null);
  const [multiSheetRelations, setMultiSheetRelations] = useState<ProposedExcelRelation[]>([]);
  // Suggested SVERWEIS relations: index -> { toTableId, toFieldId }
  const [suggestedRelations, setSuggestedRelations] = useState<Record<number, { toTableId: string, toFieldId: string }>>({});

  const processSheetData = (data: any[][], sheetName: string, fileName: string) => {
    if (!data[0]?.length) throw new Error('Das Arbeitsblatt ist leer.');
    const headers = Array.from(data[0]);
    const targets = uniqueColumnNames(headers);
    const samples = data.length > 1 ? data[1] : []; // Second row for type inference

    // Generate Initial Mappings and smart Enum detection
    const newMappings: ColumnMapping[] = headers.map((h, idx) => {
      const val = samples[idx];
      const originalName = String(h || `spalte ${idx + 1}`);
      const targetName = targets[idx];
      // Stop once the column can no longer qualify for an ENUM.
      const uniqueValues = new Set<string>();
      for (let i = 1; i < data.length && uniqueValues.size <= 15; i++) {
        const value = String(data[i][idx] ?? '').trim();
        if (value) uniqueValues.add(value);
      }
      
      let inferredType = inferFieldType(val);
      let enumValues: string[] | undefined = undefined;
      
      // If unique options are <= 15 and we have at least 3 rows, propose ENUM with options!
      if (uniqueValues.size > 0 && uniqueValues.size <= 15 && data.length >= 4) {
        inferredType = 'ENUM';
        enumValues = Array.from(uniqueValues);
      }

      return {
        index: idx,
        originalName,
        targetName,
        type: inferredType,
        selected: true,
        sampleValue: val,
        isPrimaryKey: false,
        enumValues
      };
    });

    // Smart SVERWEIS detection (never blindly links generic PK 'id' <-> 'id' as 1:1!)
    const newSuggestedRelations: Record<number, { toTableId: string, toFieldId: string }> = {};
    if (tables && tables.length > 0) {
      newMappings.forEach(m => {
        for (const t of tables) {
          const pkField = t.fields.find(f => f.isPrimaryKey) || t.fields[0];
          if (pkField && isForeignKeyMatchForTable(m.targetName, t.name)) {
            newSuggestedRelations[m.index] = {
              toTableId: t.id,
              toFieldId: pkField.id
            };
            break;
          }
        }
      });
    }
    setSuggestedRelations(newSuggestedRelations);

    setRawRows(data.slice(1));
    setMappings(newMappings);
    const sanitizedSheetName = sheetName.replace(/[^a-zA-Z0-9]/g, '');
    setTableName(sanitizedSheetName || fileName.split('.')[0].replace(/[^a-zA-Z0-9]/g, ''));
  };

  const readSheet = async (input: Source, name: string) => {
    if ('path' in input) {
      const sheet = input.sheets.find(item => item.name === name);
      if (!sheet) throw new Error('Arbeitsblatt nicht gefunden.');
      processSheetData(await loadNativeSheet(input.path, sheet), name, input.name);
    } else {
      const { rows } = await parseFile(input.file, input.names.indexOf(name));
      if (rows) processSheetData(rows, name, input.name);
    }
    setSelectedSheet(name);
    setStep(2);
  };

  const load = async (action: () => Promise<void>) => {
    setLoading(true);
    try {
      await action();
    } catch (error) {
      setStep(1);
      setRawRows([]);
      setMappings([]);
      setSelectedSheet('');
      if (!cancelled.current) alert(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  };

  const openSource = async (input: Source) => {
    const names = 'path' in input ? input.sheets.map(sheet => sheet.name) : input.names;
    if (!names.length) throw new Error('Keine Arbeitsblätter in der Excel-Datei gefunden.');
    setSource(input);
    setSheetNames(names);
    if (names.length === 1) await readSheet(input, names[0]);
  };

  const selectSheet = (name: string) => {
    setMultiSheetCandidates(null);
    if (source) void load(() => readSheet(source, name));
  };

  const selectMultipleSheets = (names: string[]) => {
    if (!source || names.length < 2) return;
    void load(async () => {
      const candidates: SheetTableCandidate[] = [];
      for (const name of names) {
        let data: any[][] | undefined;
        if ('path' in source) {
          const meta = source.sheets.find((s) => s.name === name);
          if (!meta) continue;
          data = await loadNativeSheet(source.path, meta);
        } else {
          const res = await parseFile(source.file, source.names.indexOf(name));
          data = res.rows;
        }
        if (!data || !data[0]?.length) continue;
        const headers = Array.from(data[0]);
        const targets = uniqueColumnNames(headers);
        const samples = data.length > 1 ? data[1] : [];
        const hasId = targets.some((col) => col.toLowerCase() === 'id');
        const fields: SheetTableCandidate['fields'] = [];
        if (!hasId) {
          fields.push({ id: crypto.randomUUID(), name: 'id', type: 'INTEGER', isPrimaryKey: true });
        }
        targets.forEach((col, idx) => {
          const cleanCol = toCleanSnakeCase(col, 'col');
          const isPk = cleanCol === 'id';
          fields.push({
            id: crypto.randomUUID(),
            name: cleanCol,
            type: inferFieldType(samples[idx]),
            isPrimaryKey: isPk,
          });
        });
        const rows = data.slice(1).map((r, rIdx) => {
          const obj: Record<string, unknown> = {};
          if (!hasId) obj.id = rIdx + 1;
          targets.forEach((col, cIdx) => {
            const cleanCol = toCleanSnakeCase(col, 'col');
            obj[cleanCol] = r[cIdx] ?? null;
          });
          return obj;
        });
        candidates.push({
          id: crypto.randomUUID(),
          sheetName: name,
          tableName: toCleanSnakeCase(name, 'tbl'),
          fields,
          rows,
        });
      }
      if (candidates.length === 0) {
        throw new Error('Keine nicht-leeren Arbeitsblätter ausgewählt.');
      }
      setMultiSheetCandidates(candidates);
      setMultiSheetRelations(detectMultiSheetRelationships(candidates, tables || []));
      setStep(2);
    });
  };

  const handleFinishMultiSheet = async () => {
    if (!multiSheetCandidates || multiSheetCandidates.length === 0 || loading) return;
    setLoading(true);
    const ready = await backupBeforeChange('vor_excel_multi_import');
    setLoading(false);
    if (!ready || cancelled.current) return;

    const finalRelations: Relationship[] = multiSheetRelations
      .filter((r) => r.enabled)
      .map((r) => ({
        id: crypto.randomUUID(),
        fromTableId: r.fromTableId,
        fromFieldId: r.fromFieldId,
        toTableId: r.toTableId,
        toFieldId: r.toFieldId,
        type: r.type,
        referentialIntegrity: true,
      }));

    multiSheetCandidates.forEach((cand, idx) => {
      const tableObj: Table = {
        id: cand.id,
        name: cand.tableName,
        comment: cand.sheetName !== cand.tableName ? `Excel-Blatt: ${cand.sheetName}` : undefined,
        fields: cand.fields.map((f) => ({
          id: f.id,
          name: f.name,
          type: f.type as FieldType,
          isPrimaryKey: f.isPrimaryKey,
          isAutoIncrement: f.isPrimaryKey && f.type === 'INTEGER',
          allowNull: !f.isPrimaryKey,
        })),
        data: cand.rows,
      };
      const isLast = idx === multiSheetCandidates.length - 1;
      onSave(tableObj, isLast ? finalRelations : undefined);
    });
    onClose();
  };

  const handleNativeExcelOpen = () => load(async () => {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({
      multiple: false,
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xls', 'ods', 'xlsm'] }],
    });
    if (typeof path !== 'string') return;
    await openSource({ path, name: path.split(/[\\/]/).pop() || 'Excel.xlsx', sheets: await excelInspectWorkbook(path) });
  });

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    void load(async () => {
      const { names, rows } = await parseFile(file);
      if (cancelled.current) return;
      const input = { name: file.name, file, names };
      if (!rows) return openSource(input);
      setSource(input);
      setSheetNames(names);
      processSheetData(rows, names[0], file.name);
      setSelectedSheet(names[0]);
      setStep(2);
    });
  };

  const updateMapping = (index: number, updates: Partial<ColumnMapping>) => {
    setMappings(prev => prev.map(m => m.index === index ? { ...m, ...updates } : m));
  };

  const handleTypeChange = (index: number, newType: FieldType) => {
    updateMapping(index, { type: newType });
  };

  const cellValue = (row: any[], m: ColumnMapping) =>
    m.type === 'DATE' || m.type === 'DATETIME' || m.type === 'TIMESTAMP'
      ? convertValueToDateFormat(row[m.index], m.type)
      : row[m.index];

  const toggleSelection = (index: number) => {
    const m = mappings.find(x => x.index === index);
    if (m) {
      updateMapping(index, { selected: !m.selected });
      if (m.isPrimaryKey && m.selected) { 
        updateMapping(index, { selected: false, isPrimaryKey: false });
      }
    }
  };

  const setPrimaryKey = (index: number) => {
    setMappings(prev => prev.map(m => m.index === index ? { ...m, isPrimaryKey: true } : { ...m, isPrimaryKey: false }));
  };

  const handleFinish = async () => {
    if (loading || !validTargets(mappings)) return;
    if (!tableName) return alert("Bitte Tabellennamen angeben.");
    
    const selectedMappings = mappings.filter(m => m.selected).map(m => ({ ...m, targetName: m.targetName.trim() }));

    const newTableId = crypto.randomUUID();

    // 1. Create Fields
    const fields: Field[] = [];
    const fieldIdMap: Record<number, string> = {}; // map column index to field ID
    
    const pkMapping = selectedMappings.find(m => m.isPrimaryKey);
    const hasId = selectedMappings.some(m => m.targetName.toLowerCase() === 'id');
    
    let needsAutoId = false;

    if (!pkMapping) {
      if (!hasId) {
        needsAutoId = true;
        fields.push({ id: crypto.randomUUID(), name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true });
      }
    }

    selectedMappings.forEach(m => {
      const isPK = m.isPrimaryKey || (!pkMapping && m.targetName.toLowerCase() === 'id');
      const fieldId = crypto.randomUUID();
      fieldIdMap[m.index] = fieldId;

      fields.push({
        id: fieldId,
        name: m.targetName,
        type: m.type,
        isPrimaryKey: isPK,
        allowNull: !isPK,
        enumValues: (m.type === 'ENUM' || m.type === 'SET') ? m.enumValues : undefined
      });
    });

    // 2. Map Data
    setLoading(true);
    const importedData: Record<string, unknown>[] = [];
    let lastYield = performance.now();
    try {
      for (let i = 0; i < rawRows.length; i++) {
        if (i % 128 === 0 && performance.now() - lastYield >= 12) {
          await new Promise(resolve => setTimeout(resolve, 0));
          if (cancelled.current) return;
          lastYield = performance.now();
        }
        const row = rawRows[i];
        const rowObj: Record<string, unknown> = Object.create(null);

        selectedMappings.forEach(m => {
          let val = cellValue(row, m);
          const invalid = () => { throw new Error(`Zeile ${i+2}, ${m.targetName}: Kein gültiger Wert für ${m.type}.`); };
          if (val == null || val === '') val = val ?? null;
          else if (isInteger(m.type) || m.type === 'YEAR') {
            if (!/^[+-]?\d+$/.test(String(val).trim()) || (typeof val === 'number' && !Number.isSafeInteger(val))) invalid();
            if (m.type === 'BIGINT') {
              const n = BigInt(val);
              if (n < -(1n << 63n) || n >= (1n << 63n)) invalid();
              val = n.toString();
            } else {
              val = Number(val);
              if (!Number.isSafeInteger(val)) invalid();
            }
          } else if (exact(m.type) || m.type === 'MONEY' || m.type === 'SMALLMONEY') {
            val = String(val).trim().replace(',', '.');
            if (!/^[+-]?\d+(?:\.\d+)?$/.test(val)) invalid();
          } else if (['DOUBLE','FLOAT','REAL'].includes(m.type)) {
            val = Number(String(val).trim().replace(',', '.'));
            if (!Number.isFinite(val)) invalid();
          } else if (m.type === 'BOOLEAN') val = (String(val).toLowerCase() === 'true' || val === 1 || val === '1');
          else val = String(val);

          if (m.md5Hash) {
            val = md5(String(val));
          }

          rowObj[m.targetName] = val;
        });
        if (needsAutoId) rowObj.id = i + 1;
        importedData.push(rowObj);
      }
    } catch (error) {
      setLoading(false);
      alert((error as Error).message);
      return;
    }

    const newTable: Table = {
      id: newTableId,
      name: tableName,
      fields: fields,
      data: importedData
    };

    // 3. Construct relations to save
    const newRelations: Relationship[] = [];
    selectedMappings.forEach(m => {
      const relInfo = suggestedRelations[m.index];
      if (relInfo) {
        newRelations.push({
          id: crypto.randomUUID(),
          fromTableId: newTableId,
          fromFieldId: fieldIdMap[m.index],
          toTableId: relInfo.toTableId,
          toFieldId: relInfo.toFieldId,
          type: '1:n',
          referentialIntegrity: false
        });
      }
    });

    const ready = await backupBeforeChange('vor_excel_import');
    setLoading(false);
    if (!ready || cancelled.current) return;
    onSave(newTable, newRelations);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-6xl border border-slate-300 flex flex-col h-[85vh] overflow-hidden">
        
        {/* Header */}
        <div className="flex justify-between items-center p-5 bg-green-700 text-white shrink-0">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <FileSpreadsheet className="text-green-200"/> Excel Import Assistent
            </h2>
            <p className="text-green-100 text-sm mt-1">
              Schritt {step} von 3: {step === 1 ? 'Datei & Arbeitsblatt wählen' : step === 2 ? 'Spalten zuweisen' : 'Abschließen'}
            </p>
          </div>
          <button title={t('tables.common.close')} onClick={() => { cancelled.current = true; parser.current?.abort(); onClose(); }} className="text-green-200 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 bg-slate-50 p-6 overflow-hidden flex flex-col">
          {step === 1 && (
            <>
              {isTauriRuntime() && (
                <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                  <div className="text-xs text-emerald-900">
                    <strong>Desktop Rust-Excel (calamine):</strong> Arbeitsblatt vollständig mit Rust einlesen.
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleNativeExcelOpen()}
                    disabled={loading}
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Zap size={13} />
                    {t('toolButtons.openNativelyWithRust')}
                  </button>
                </div>
              )}
              <ExcelImportStep1
                sheetNames={sheetNames}
                fileName={source?.name}
                loading={loading}
                handleFileUpload={handleFileUpload}
                selectSheet={selectSheet}
                selectMultipleSheets={selectMultipleSheets}
                reset={() => { setSource(null); setSheetNames([]); setRawRows([]); setMappings([]); setMultiSheetCandidates(null); }}
              />
            </>
          )}

          {step === 2 && multiSheetCandidates && (
            <ExcelMultiSheetRelationStep
              sheets={multiSheetCandidates}
              existingTables={tables}
              relations={multiSheetRelations}
              onChangeRelations={setMultiSheetRelations}
            />
          )}

          {step === 2 && !multiSheetCandidates && (
            <ExcelImportStep2
              sheetNames={sheetNames}
              selectedSheet={selectedSheet}
              selectSheet={selectSheet}
              loading={loading}
              mappings={mappings}
              updateMapping={updateMapping}
              handleTypeChange={handleTypeChange}
              toggleSelection={toggleSelection}
              setPrimaryKey={setPrimaryKey}
              suggestedRelations={suggestedRelations}
              setSuggestedRelations={setSuggestedRelations}
              tables={tables}
              rawRows={rawRows.slice(0, 5).map(row => mappings.map(m => cellValue(row, m)))}
            />
          )}

          {step === 3 && (
            <ExcelImportStep3
              tableName={tableName}
              setTableName={setTableName}
              mappings={mappings}
            />
          )}
        </div>

        {/* Footer */}
        <div className="p-5 bg-white border-t border-slate-200 flex justify-between shrink-0">
          {step > 1 ? (
            <button disabled={loading} onClick={() => setStep(prev => (prev - 1) as any)} className="px-6 py-2 text-slate-600 hover:bg-slate-100 rounded font-medium border border-slate-300">
              {t('sharedBtns.back')}
            </button>
          ) : (
            <div></div>
          )}

          {step === 2 && multiSheetCandidates && (
            <>
              <span role="status" className="text-sm text-slate-600">
                {multiSheetCandidates.length} Tabellen · {multiSheetRelations.filter((r) => r.enabled).length} Beziehungen bereit
              </span>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleFinishMultiSheet()}
                className="disabled:opacity-50 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded font-bold shadow-md flex items-center gap-2 cursor-pointer"
              >
                <Database size={18} /> Alle Blätter &amp; Beziehungen importieren
              </button>
            </>
          )}

          {step === 2 && !multiSheetCandidates && (
            <>
            <span role="status" className="text-sm">
              {loading ? t('toolButtons.readingFile') : validTargets(mappings)
                ? rawRows.length + ' Datenzeilen'
                : 'Bitte eindeutige, nicht leere Zielnamen für die gewählten Spalten angeben.'}
            </span>
            <button disabled={loading || !validTargets(mappings)} onClick={() => setStep(3)} className="disabled:opacity-50 bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded font-bold shadow-md flex items-center gap-2">
              {t('sharedBtns.next')} <ArrowRight size={18}/>
            </button>
            </>
          )}
          
          {step === 3 && (
            <button disabled={loading} onClick={handleFinish} className="bg-green-600 hover:bg-green-700 text-white px-8 py-2 rounded font-bold shadow-md flex items-center gap-2">
              <Database size={18}/> {t('toolButtons.finishImport')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
