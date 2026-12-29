import type { MakeTableQuery, Query, VirtualFile } from '../../../types/index';

/**
 * Generates a self-contained, zero-dependency TypeScript formula evaluator for generated
 * React, Angular, and Vue frontends. Supports canonical English syntax plus legacy German
 * aliases (FORMAT, NOW, DATE, IF, CASE WHEN, AND/OR/NOT, ROUND, UPPER/LOWER/TRIM,
 * SUM/AVG/COUNT/MIN/MAX including subform aggregates, [Page]/[Pages], '&').
 */
export function generatePortableFormulaEngineTs(): string {
  return `// Auto-generated portable canonical formula engine (Forms & Reports)
export interface PortableFormulaContext {
  currentItem?: Record<string, any>;
  allItems?: Record<string, any>[];
  groupItems?: Record<string, any>[];
  subforms?: Record<string, Record<string, any>[]>;
  pageNumber?: number;
  totalPages?: number;
  currentDate?: Date;
  locale?: string;
}

const DE_TO_CANON: Record<string, string> = {
  summe: 'SUM', mittelwert: 'AVG', anzahl: 'COUNT', wenn: 'IF', iif: 'IF',
  und: 'AND', oder: 'OR', nicht: 'NOT', schalter: 'SWITCH',
  format: 'FORMAT', jetzt: 'NOW', datum: 'DATE', runden: 'ROUND',
  gross: 'UPPER', klein: 'LOWER', glaetten: 'TRIM',
};

export function toCanonicalFormula(input: string): string {
  if (!input || !input.trim().startsWith('=')) return input;
  let out = '';
  let buf = '';
  let quote: '"' | "'" | null = null;
  const flush = () => {
    if (!buf) return;
    let s = buf.replace(/;/g, ',');
    s = s.replace(/\\[Seite\\]/gi, '[Page]').replace(/\\[Seiten\\]/gi, '[Pages]');
    s = s.replace(/\\b([A-Za-zÄÖÜäöüß_]+)\\s*(?=\\()/g, (_, n) => DE_TO_CANON[n.toLowerCase()] || n.toUpperCase());
    s = s.replace(/\\bFALL\\b/gi, 'CASE').replace(/\\bWENN\\b(?!\\s*\\()/gi, 'WHEN').replace(/\\bDANN\\b/gi, 'THEN').replace(/\\bSONST\\b/gi, 'ELSE').replace(/\\bENDE\\b/gi, 'END');
    out += s;
    buf = '';
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) { out += ch; if (ch === quote && input[i - 1] !== '\\\\') quote = null; }
    else if (ch === '"' || ch === "'") { flush(); quote = ch; out += ch; }
    else { buf += ch; }
  }
  flush();
  return out;
}

function splitTop(expr: string, sep: string): string[] {
  const parts: string[] = [];
  let cur = '', depth = 0, q: '"' | "'" | null = null;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (q) { cur += ch; if (ch === q && expr[i - 1] !== '\\\\') q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && expr.slice(i, i + sep.length) === sep) {
      parts.push(cur.trim()); cur = ''; i += sep.length - 1; continue;
    }
    cur += ch;
  }
  if (cur.trim() !== '' || parts.length > 0) parts.push(cur.trim());
  return parts;
}

function formatDate(d: Date, pattern: string): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const y = String(d.getFullYear());
  return pattern
    .replace(/YYYY|yyyy|JJJJ|jjjj/g, y)
    .replace(/YY|yy|JJ|jj/g, y.slice(-2))
    .replace(/DD|dd|TT|tt/g, p(d.getDate()))
    .replace(/HH|hh/g, p(d.getHours()))
    .replace(/SS|ss/g, p(d.getSeconds()))
    .replace(/MM/g, p(d.getMonth() + 1))
    .replace(/mm|nn/g, p(d.getMinutes()));
}

function lookup(obj: Record<string, any> | undefined, key: string): any {
  if (!obj) return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  const low = key.toLowerCase();
  const k = Object.keys(obj).find((x) => x.toLowerCase() === low || x.toLowerCase().endsWith('.' + low));
  return k ? obj[k] : undefined;
}

function evalNode(raw: string, ctx: PortableFormulaContext): any {
  const expr = raw.trim();
  if (!expr) return '';
  if (((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) && splitTop(expr, '&').length === 1) {
    return expr.slice(1, -1);
  }
  const concat = splitTop(expr, '&');
  if (concat.length > 1) return concat.map((p) => String(evalNode(p, ctx) ?? '')).join('');

  const caseM = expr.match(/^CASE\\s+WHEN\\s+(.+?)\\s+THEN\\s+(.+?)(?:\\s+ELSE\\s+(.+?))?\\s+END$/i);
  if (caseM) return evalNode(caseM[1], ctx) ? evalNode(caseM[2], ctx) : (caseM[3] ? evalNode(caseM[3], ctx) : '');

  const fnM = expr.match(/^([A-Z_]+)\\s*\\(([\\s\\S]*)\\)$/i);
  if (fnM) {
    const fn = fnM[1].toUpperCase();
    const args = fnM[2].trim() ? splitTop(fnM[2].trim(), ',') : [];
    if (fn === 'NOW' || fn === 'DATE') return ctx.currentDate ? new Date(ctx.currentDate) : new Date();
    if (fn === 'FORMAT' && args.length >= 2) {
      const val = evalNode(args[0], ctx);
      const pat = String(evalNode(args[1], ctx) ?? '');
      if (val instanceof Date && !Number.isNaN(val.getTime())) return formatDate(val, pat);
      const parsed = new Date(String(val));
      if (!Number.isNaN(parsed.getTime()) && /[DJYTHms]/i.test(pat)) return formatDate(parsed, pat);
      return String(val ?? '');
    }
    if (fn === 'IF' || fn === 'IIF') return evalNode(args[0] ?? '', ctx) ? evalNode(args[1] ?? '', ctx) : evalNode(args[2] ?? '', ctx);
    if (fn === 'AND') return args.every((a) => Boolean(evalNode(a, ctx)));
    if (fn === 'OR') return args.some((a) => Boolean(evalNode(a, ctx)));
    if (fn === 'NOT') return !Boolean(evalNode(args[0] ?? '', ctx));
    if (fn === 'ROUND') return Number(Number(evalNode(args[0] ?? '0', ctx) || 0).toFixed(Number(evalNode(args[1] ?? '0', ctx)) || 0));
    if (fn === 'UPPER') return String(evalNode(args[0] ?? '', ctx) ?? '').toUpperCase();
    if (fn === 'LOWER') return String(evalNode(args[0] ?? '', ctx) ?? '').toLowerCase();
    if (fn === 'TRIM') return String(evalNode(args[0] ?? '', ctx) ?? '').trim();
    if (['SUM', 'AVG', 'COUNT', 'MIN', 'MAX'].includes(fn)) {
      const arg = (args[0] ?? '').replace(/^\\[|\\]$/g, '').trim();
      let items = ctx.groupItems || ctx.allItems || [];
      let field = arg;
      if (arg.includes('.') && ctx.subforms) {
        const [sn, sf] = arg.split('.', 2);
        const mk = Object.keys(ctx.subforms).find((k) => k.toLowerCase() === sn.toLowerCase());
        if (mk) { items = ctx.subforms[mk] || []; field = sf; }
      }
      if (fn === 'COUNT') return items.length;
      const nums = items.map((r) => parseFloat(String(lookup(r, field) ?? '').replace(',', '.'))).filter((n) => Number.isFinite(n));
      if (!nums.length) return 0;
      if (fn === 'SUM') return nums.reduce((a, b) => a + b, 0);
      if (fn === 'AVG') return nums.reduce((a, b) => a + b, 0) / nums.length;
      if (fn === 'MIN') return Math.min(...nums);
      if (fn === 'MAX') return Math.max(...nums);
    }
  }

  for (const op of ['>=', '<=', '<>', '!=', '==', '=', '>', '<']) {
    const parts = splitTop(expr, op);
    if (parts.length === 2 && parts[0] && parts[1]) {
      const a = evalNode(parts[0], ctx), b = evalNode(parts[1], ctx);
      const na = Number(a), nb = Number(b);
      const bothNum = a !== '' && b !== '' && !Number.isNaN(na) && !Number.isNaN(nb);
      const l = bothNum ? na : String(a ?? '').toLowerCase();
      const r = bothNum ? nb : String(b ?? '').toLowerCase();
      if (op === '=' || op === '==') return l === r;
      if (op === '!=' || op === '<>') return l !== r;
      if (op === '>') return l > r;
      if (op === '<') return l < r;
      if (op === '>=') return l >= r;
      if (op === '<=') return l <= r;
    }
  }

  if (/^\\[Page\\]$/i.test(expr)) return ctx.pageNumber ?? 1;
  if (/^\\[Pages\\]$/i.test(expr)) return ctx.totalPages ?? 1;
  const fm = expr.match(/^\\[([^\\]]+)\\]$/);
  if (fm) return lookup(ctx.currentItem, fm[1]) ?? '';
  if (/^-?\\d+(\\.\\d+)?$/.test(expr)) return Number(expr);

  if (/[+\\-*/]/.test(expr)) {
    const sub = expr.replace(/\\[([^\\]]+)\\]/g, (_, n) => {
      const v = parseFloat(String(lookup(ctx.currentItem, n) ?? '0').replace(',', '.'));
      return String(Number.isFinite(v) ? v : 0);
    });
    if (/^[\\d\\s+\\-*/().]+$/.test(sub)) {
      const res = Function('"use strict"; return (' + sub + ');')();
      if (typeof res === 'number' && Number.isFinite(res)) return res;
    }
  }
  return expr;
}

export function evaluateFormula(expr: string, ctx: PortableFormulaContext = {}): string | number {
  if (!expr) return '';
  const trimmed = String(expr).trim();
  if (!trimmed.startsWith('=')) return trimmed;
  const canon = toCanonicalFormula(trimmed);
  const res = evalNode(canon.slice(1), ctx);
  if (res instanceof Date && !Number.isNaN(res.getTime())) {
    return res.toLocaleDateString(ctx.locale || 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  if (typeof res === 'boolean') return res ? 'TRUE' : 'FALSE';
  return typeof res === 'number' ? res : String(res ?? '');
}
`;
}

/**
 * Generates localized DE/EN dictionary & reason_code mapper for generated frontends (E4).
 */
export function generateMakeTableI18nTs(): string {
  return `// Auto-generated i18n dictionary for Make-Table Queries, Forms & Reports
export type AppLang = 'de' | 'en';

export const MAKE_TABLE_I18N: Record<AppLang, Record<string, string>> = {
  de: {
    title: 'Tabellenerstellungsabfrage',
    preview: 'Vorschau erstellen',
    run: 'Abfrage ausführen',
    saveAndRun: 'Sichern und ausführen',
    runWithoutBackup: 'Ohne Sicherung ausführen',
    cancel: 'Abbrechen',
    backups: 'Sicherungen',
    restore: 'Wiederherstellen',
    deleteBackup: 'Sicherung löschen',
    history: 'Verlauf',
    rows: 'Datensätze',
    confirmTitle: 'Ausführung bestätigen',
    warningOverwrite: 'Bestehende Zieldaten werden überschrieben.',
    noBackups: 'Keine Sicherungen vorhanden.',
    noHistory: 'Noch keine Ausführungen protokolliert.',
    done: 'Erfolgreich ausgeführt.',
    restored: 'Sicherung erfolgreich wiederhergestellt.',
    removed: 'Sicherung dauerhaft gelöscht.',
    editEntry: 'Eintrag bearbeiten',
    addEntry: 'Eintrag hinzufügen',
    save: 'Speichern',
    addNew: '+ Neu',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    empty: 'Leer',
    viewTargetTable: 'Erzeugte Tabelle öffnen',
    viewBackupData: 'Inhalt ansehen',
    closeViewer: 'Schließen',
    filterRows: 'Datensätze filtern…',
    tableNotCreatedYet: 'Die Zieltabelle wurde noch nicht angelegt.',
    reason_denied: 'Keine Berechtigung für diese Aktion.',
    reason_exists: 'Die Zieltabelle existiert bereits.',
    reason_owner: 'Nur die Abfrage, die diese Tabelle erstellt hat, darf sie neu erstellen.',
    reason_relations: 'Beziehungen verhindern das Ersetzen.',
    reason_noRows: 'Keine Treffer. Das Ziel bleibt unverändert.',
    reason_params: 'Bitte alle Pflichtparameter eingeben.',
    reason_schema: 'Schemawechsel erkannt – Spaltennamen und Datentypen prüfen.',
    reason_pk: 'Leerer oder doppelter Primärschlüssel.',
    reason_already_running: 'Diese Abfrage läuft bereits. Bitte warten.',
    reason_backupError: 'Sicherung nicht verfügbar. Keine Änderung durchgeführt.',
    reason_missing: 'Abfrage nicht gefunden.',
    reason_invalid: 'Eingaben, Ziel oder Modus prüfen.',
  },
  en: {
    title: 'Make-Table Query',
    preview: 'Preview',
    run: 'Run query',
    saveAndRun: 'Back up and run',
    runWithoutBackup: 'Run without backup',
    cancel: 'Cancel',
    backups: 'Backups',
    restore: 'Restore',
    deleteBackup: 'Delete backup',
    history: 'History',
    rows: 'rows',
    confirmTitle: 'Confirm execution',
    warningOverwrite: 'Existing target data will be overwritten.',
    noBackups: 'No backups available.',
    noHistory: 'No runs recorded yet.',
    done: 'Executed successfully.',
    restored: 'Backup restored successfully.',
    removed: 'Backup permanently deleted.',
    editEntry: 'Edit entry',
    addEntry: 'Add entry',
    save: 'Save',
    addNew: '+ New',
    edit: 'Edit',
    delete: 'Delete',
    empty: 'Empty',
    viewTargetTable: 'Open generated table',
    viewBackupData: 'View data',
    closeViewer: 'Close',
    filterRows: 'Filter records…',
    tableNotCreatedYet: 'Target table has not been created yet.',
    reason_denied: 'You do not have permission for this action.',
    reason_exists: 'The target table already exists.',
    reason_owner: 'Only the query that created this table may recreate it.',
    reason_relations: 'Relationships prevent replacement.',
    reason_noRows: 'No matches. Target remains unchanged.',
    reason_params: 'Please enter all required parameters.',
    reason_schema: 'Schema mismatch detected – check column names and types.',
    reason_pk: 'Empty or duplicate primary key.',
    reason_already_running: 'This query is already running. Please wait.',
    reason_backupError: 'Backup unavailable. No changes made.',
    reason_missing: 'Query not found.',
    reason_invalid: 'Check target, mode and columns.',
  },
};

export function getAppLang(): AppLang {
  const stored = (typeof localStorage !== 'undefined' && localStorage.getItem('app_lang')) || (typeof navigator !== 'undefined' && navigator.language) || 'de';
  return stored.toLowerCase().startsWith('en') ? 'en' : 'de';
}

export function tr(key: string, lang: AppLang = getAppLang()): string {
  return MAKE_TABLE_I18N[lang]?.[key] || MAKE_TABLE_I18N.en[key] || key;
}

export function trReason(reasonCode?: string, lang: AppLang = getAppLang()): string {
  if (!reasonCode) return tr('reason_invalid', lang);
  return tr('reason_' + reasonCode, lang);
}
`;
}

/**
 * Generates React MakeTablePage.tsx consuming the unified /api/make-table REST contract (E1 + E4).
 */
export function generateReactMakeTableFiles(root: string, queries: readonly Query[]): VirtualFile[] {
  const makeTables = queries.filter((q): q is MakeTableQuery => q.type === 'MAKE_TABLE');
  const files: VirtualFile[] = [
    {
      name: 'formulaEngine.ts',
      path: `${root}/src/utils/formulaEngine.ts`,
      content: generatePortableFormulaEngineTs(),
      language: 'typescript',
    },
    {
      name: 'makeTableI18n.ts',
      path: `${root}/src/utils/makeTableI18n.ts`,
      content: generateMakeTableI18nTs(),
      language: 'typescript',
    },
  ];

  if (makeTables.length === 0) return files;

  const pageTsx = `import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { TableProperties, Play, RotateCcw, Trash2, Eye, History, ShieldAlert } from 'lucide-react';
import { getAppLang, tr, trReason, type AppLang } from '../utils/makeTableI18n';

const normalizeApiRoot = (raw: string): string => {
  const trimmed = (raw || '').trim().replace(/\\/+$/, '');
  if (!trimmed) return '/api';
  return /\\/api$/i.test(trimmed) ? trimmed : trimmed + '/api';
};
const API_ROOT = normalizeApiRoot((import.meta as any).env?.VITE_API_URL || '');

export default function MakeTablePage() {
  const { id } = useParams<{ id: string }>();
  const [lang, setLang] = useState<AppLang>(getAppLang);
  const [spec, setSpec] = useState<any>(null);
  const [params, setParams] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<any>(null);
  const [backups, setBackups] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [dataViewer, setDataViewer] = useState<{ title: string; total: number; rows: any[] } | null>(null);
  const [viewerFilter, setViewerFilter] = useState('');

  const authHeaders = (withJsonBody = false) => {
    const token = localStorage.getItem('auth_token') || '';
    return {
      ...(withJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    };
  };

  const loadMeta = async () => {
    if (!id) return;
    setError('');
    try {
      const listRes = await fetch(API_ROOT + '/make-table', { headers: authHeaders(false) });
      if (!listRes.ok) {
        setError(\`HTTP \${listRes.status}: \${trReason('invalid', lang)}\`);
        return;
      }
      const listData = await listRes.json();
      const found = (listData.items || []).find((x: any) => x.id === id);
      setSpec(found || null);
      if (found?.parameterDefaults) setParams({ ...found.parameterDefaults });
      if (found?.rights?.backups) {
        const bRes = await fetch(API_ROOT + '/make-table/' + id + '/backups', { headers: authHeaders(false) });
        if (bRes.ok) setBackups((await bRes.json()).items || []);
      }
      const hRes = await fetch(API_ROOT + '/make-table/' + id + '/history', { headers: authHeaders(false) });
      if (hRes.ok) setHistory((await hRes.json()).items || []);
    } catch (err: any) {
      setError(err?.message ? \`\${trReason('invalid', lang)} (\${err.message})\` : trReason('invalid', lang));
    }
  };

  useEffect(() => { void loadMeta(); }, [id]);

  const toggleLang = (next: AppLang) => {
    setLang(next);
    localStorage.setItem('app_lang', next);
  };

  const handlePreview = async () => {
    if (!id) return;
    setBusy(true); setError(''); setStatusMsg('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/preview', {
        method: 'POST', headers: authHeaders(true), body: JSON.stringify({ parameters: params }),
      });
      const data = await res.json();
      if (!res.ok) setError(trReason(data?.detail?.reason_code || data?.reason_code, lang));
      else setPreview(data);
    } finally { setBusy(false); }
  };

  const handleExecute = async (createBackup: boolean) => {
    if (!id) return;
    setBusy(true); setError(''); setStatusMsg('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/execute', {
        method: 'POST', headers: authHeaders(true), body: JSON.stringify({ parameters: params, createBackup, trigger: 'manual' }),
      });
      const data = await res.json();
      if (!res.ok) setError(trReason(data?.detail?.reason_code || data?.reason_code, lang));
      else { setStatusMsg(tr('done', lang)); setPreview(null); await loadMeta(); }
    } finally { setBusy(false); }
  };

  const handleRestore = async (backupId: string) => {
    if (!id || !window.confirm(tr('warningOverwrite', lang))) return;
    setBusy(true); setError('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId + '/restore', {
        method: 'POST', headers: authHeaders(true),
      });
      const data = await res.json();
      if (!res.ok) setError(trReason(data?.detail?.reason_code || data?.reason_code, lang));
      else { setStatusMsg(tr('restored', lang)); await loadMeta(); }
    } finally { setBusy(false); }
  };

  const handleDeleteBackup = async (backupId: string) => {
    if (!id) return;
    setBusy(true); setError('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId, {
        method: 'DELETE', headers: authHeaders(false),
      });
      if (res.ok) { setStatusMsg(tr('removed', lang)); await loadMeta(); }
    } finally { setBusy(false); }
  };

  const handleViewTargetData = async () => {
    if (!id) return;
    setBusy(true); setError('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/target-data?limit=500', { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok) {
        setError(trReason(data?.detail?.reason_code || data?.reason_code, lang));
      } else if (!data.exists) {
        setStatusMsg(tr('tableNotCreatedYet', lang));
        setDataViewer(null);
      } else {
        setViewerFilter('');
        setDataViewer({ title: data.tableName || spec?.targetName || '', total: data.total ?? (data.rows?.length || 0), rows: data.rows || [] });
      }
    } finally { setBusy(false); }
  };

  const handleViewBackupData = async (backupId: string, label: string) => {
    if (!id) return;
    setBusy(true); setError('');
    try {
      const res = await fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId + '/data?limit=500', { headers: authHeaders(false) });
      const data = await res.json();
      if (!res.ok) {
        setError(trReason(data?.detail?.reason_code || data?.reason_code, lang));
      } else {
        setViewerFilter('');
        setDataViewer({ title: data.tableName || label, total: data.total ?? (data.rows?.length || 0), rows: data.rows || [] });
      }
    } finally { setBusy(false); }
  };

  if (!spec) {
    return <div className="p-6 text-slate-600">{error || trReason('missing', lang)}</div>;
  }

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      <div className="flex items-center justify-between border-b pb-3">
        <h1 className="text-xl font-bold flex items-center gap-2 text-slate-800">
          <TableProperties className="text-teal-600" size={22} /> {spec.name}
        </h1>
        <div className="flex items-center gap-1 text-xs">
          <button onClick={() => toggleLang('de')} className={\`px-2 py-1 rounded border \${lang === 'de' ? 'bg-slate-800 text-white' : 'bg-white'}\`}>DE</button>
          <button onClick={() => toggleLang('en')} className={\`px-2 py-1 rounded border \${lang === 'en' ? 'bg-slate-800 text-white' : 'bg-white'}\`}>EN</button>
        </div>
      </div>

      {(spec.requiredParams || []).length > 0 && (
        <div className="space-y-2 bg-slate-50 p-4 rounded-lg border">
          {(spec.requiredParams || []).map((key: string) => (
            <label key={key} className="block text-sm font-medium text-slate-700">
              {key}
              <input
                className="ml-3 border rounded px-2 py-1 text-sm bg-white"
                value={params[key] || ''}
                onChange={(e) => setParams({ ...params, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={handlePreview} className="px-4 py-2 rounded border bg-white hover:bg-slate-50 text-sm font-semibold flex items-center gap-1.5">
          <Eye size={15} /> {tr('preview', lang)}
        </button>
        <button disabled={busy || (!preview && !spec.directRun)} onClick={() => handleExecute(spec.backup !== 'never')} className="px-4 py-2 rounded bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold disabled:opacity-40 flex items-center gap-1.5">
          <Play size={15} /> {spec.backup === 'never' ? tr('run', lang) : tr('saveAndRun', lang)}
        </button>
        {spec.backup === 'ask' && (
          <button disabled={busy || (!preview && !spec.directRun)} onClick={() => handleExecute(false)} className="px-4 py-2 rounded border text-sm font-semibold disabled:opacity-40">
            {tr('runWithoutBackup', lang)}
          </button>
        )}
        <button disabled={busy} onClick={handleViewTargetData} className="px-4 py-2 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold flex items-center gap-1.5">
          <TableProperties size={15} /> {tr('viewTargetTable', lang)} ({spec.targetName})
        </button>
      </div>

      {dataViewer && (() => {
        const q = viewerFilter.trim().toLowerCase();
        const visibleRows = q
          ? dataViewer.rows.filter((r) => Object.values(r || {}).some((v) => String(v ?? '').toLowerCase().includes(q)))
          : dataViewer.rows;
        const cols = dataViewer.rows.length > 0 ? Object.keys(dataViewer.rows[0]) : [];
        return (
          <div className="bg-white border-2 border-indigo-200 rounded-lg p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <div className="font-bold text-sm text-indigo-900 flex items-center gap-2">
                <TableProperties size={16} />
                <span className="font-mono">{dataViewer.title}</span>
                <span className="text-xs font-normal text-slate-500">({visibleRows.length} / {dataViewer.total} {tr('rows', lang)})</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={viewerFilter}
                  onChange={(e) => setViewerFilter(e.target.value)}
                  placeholder={tr('filterRows', lang)}
                  className="border rounded px-2 py-1 text-xs w-48"
                />
                <button onClick={() => setDataViewer(null)} className="px-2.5 py-1 rounded border text-xs font-semibold hover:bg-slate-50">
                  {tr('closeViewer', lang)}
                </button>
              </div>
            </div>
            {visibleRows.length === 0 ? (
              <p className="text-xs text-slate-400">{tr('empty', lang)}</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="border-b">
                      {cols.map((c) => <th key={c} className="p-2 font-semibold whitespace-nowrap">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((r, idx) => (
                      <tr key={idx} className="border-b hover:bg-slate-50">
                        {cols.map((c) => <td key={c} className="p-2 whitespace-nowrap">{String(r[c] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {error && <div role="alert" className="p-3 rounded bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2"><ShieldAlert size={16} /> {error}</div>}
      {statusMsg && <div role="status" className="p-3 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{statusMsg}</div>}

      {preview && (
        <div className="bg-white border rounded-lg p-4 space-y-2 overflow-x-auto">
          <div className="text-sm font-semibold text-slate-700">
            {preview.before} → {preview.after} {tr('rows', lang)}
          </div>
          {preview.rows?.length > 0 && (
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b bg-slate-50">
                  {Object.keys(preview.rows[0]).map((k) => <th key={k} className="p-2">{k}</th>)}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r: any, idx: number) => (
                  <tr key={idx} className="border-b">
                    {Object.values(r).map((v, j) => <td key={j} className="p-2">{String(v ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="border rounded-lg p-4 bg-white space-y-2">
        <h2 className="font-bold text-sm text-slate-700">{tr('backups', lang)} ({backups.length})</h2>
        {backups.length === 0 ? <p className="text-xs text-slate-400">{tr('noBackups', lang)}</p> : backups.map((b) => (
          <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border-t pt-2">
            <span className="font-mono">{b.backup_label} · {b.row_count} {tr('rows', lang)}</span>
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => handleViewBackupData(b.id, b.backup_label)} className="px-2.5 py-1 rounded border border-indigo-200 text-indigo-700 hover:bg-indigo-50 flex items-center gap-1"><Eye size={12} /> {tr('viewBackupData', lang)}</button>
              {spec.rights?.restore && <button disabled={busy} onClick={() => handleRestore(b.id)} className="px-2.5 py-1 rounded border flex items-center gap-1"><RotateCcw size={12} /> {tr('restore', lang)}</button>}
              <button disabled={busy} onClick={() => handleDeleteBackup(b.id)} className="px-2.5 py-1 rounded border text-rose-600 flex items-center gap-1"><Trash2 size={12} /> {tr('deleteBackup', lang)}</button>
            </div>
          </div>
        ))}
      </div>

      <div className="border rounded-lg p-4 bg-white space-y-2">
        <h2 className="font-bold text-sm text-slate-700 flex items-center gap-1.5"><History size={14} /> {tr('history', lang)} ({history.length})</h2>
        {history.length === 0 ? <p className="text-xs text-slate-400">{tr('noHistory', lang)}</p> : (
          <ul className="text-xs space-y-1 max-h-48 overflow-y-auto">
            {history.map((h) => (
              <li key={h.id} className="border-t pt-1">
                {new Date(h.started_at).toLocaleString(lang)} · {h.trigger_type} · {h.status} {h.reason_code ? '· ' + trReason(h.reason_code, lang) : ''} {h.backup_label ? '· ' + h.backup_label : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
`;

  files.push({
    name: 'MakeTablePage.tsx',
    path: `${root}/src/pages/MakeTablePage.tsx`,
    content: pageTsx,
    language: 'typescript',
  });

  return files;
}

/**
 * Generates Angular portable formula engine, i18n dictionary, and MakeTableService (E1–E4).
 */
export function generateAngularMakeTableFiles(appRoot: string, queries: readonly Query[]): VirtualFile[] {
  const files: VirtualFile[] = [
    {
      name: 'formula-engine.ts',
      path: `${appRoot}/utils/formula-engine.ts`,
      content: generatePortableFormulaEngineTs(),
      language: 'typescript',
    },
    {
      name: 'make-table-i18n.ts',
      path: `${appRoot}/utils/make-table-i18n.ts`,
      content: generateMakeTableI18nTs(),
      language: 'typescript',
    },
  ];

  if (!queries.some((q) => q.type === 'MAKE_TABLE')) return files;

  const serviceTs = `import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class MakeTableService {
  private readonly baseUrl = \`\${String(environment.apiUrl || '').replace(/\\/+$/, '')}/make-table\`;
  constructor(private http: HttpClient) {}

  list(): Observable<{ items: any[] }> { return this.http.get<{ items: any[] }>(this.baseUrl); }
  preview(id: string, parameters: Record<string, any> = {}): Observable<any> {
    return this.http.post(\`\${this.baseUrl}/\${id}/preview\`, { parameters });
  }
  execute(id: string, parameters: Record<string, any> = {}, createBackup = true, trigger = 'manual'): Observable<any> {
    return this.http.post(\`\${this.baseUrl}/\${id}/execute\`, { parameters, createBackup, trigger });
  }
  backups(id: string): Observable<{ items: any[] }> {
    return this.http.get<{ items: any[] }>(\`\${this.baseUrl}/\${id}/backups\`);
  }
  restore(id: string, backupId: string): Observable<any> {
    return this.http.post(\`\${this.baseUrl}/\${id}/backups/\${backupId}/restore\`, {});
  }
  deleteBackup(id: string, backupId: string): Observable<any> {
    return this.http.delete(\`\${this.baseUrl}/\${id}/backups/\${backupId}\`);
  }
  history(id: string): Observable<{ items: any[] }> {
    return this.http.get<{ items: any[] }>(\`\${this.baseUrl}/\${id}/history\`);
  }
  targetData(id: string, limit = 500): Observable<{ tableName: string; exists: boolean; total: number; rows: any[] }> {
    return this.http.get<any>(\`\${this.baseUrl}/\${id}/target-data?limit=\${limit}\`);
  }
  backupData(id: string, backupId: string, limit = 500): Observable<{ tableName: string; exists: boolean; total: number; rows: any[] }> {
    return this.http.get<any>(\`\${this.baseUrl}/\${id}/backups/\${backupId}/data?limit=\${limit}\`);
  }
}
`;

  files.push({
    name: 'make-table.service.ts',
    path: `${appRoot}/services/make-table.service.ts`,
    content: serviceTs,
    language: 'typescript',
  });
  return files;
}

/**
 * Generates Vue portable formula engine, i18n dictionary, and MakeTable API client (E1–E4).
 */
export function generateVueMakeTableFiles(root: string, queries: readonly Query[]): VirtualFile[] {
  const files: VirtualFile[] = [
    {
      name: 'formulaEngine.ts',
      path: `${root}/src/utils/formulaEngine.ts`,
      content: generatePortableFormulaEngineTs(),
      language: 'typescript',
    },
    {
      name: 'makeTableI18n.ts',
      path: `${root}/src/utils/makeTableI18n.ts`,
      content: generateMakeTableI18nTs(),
      language: 'typescript',
    },
  ];

  if (!queries.some((q) => q.type === 'MAKE_TABLE')) return files;

  const apiTs = `const normalizeApiRoot = (raw: string): string => {
  const trimmed = (raw || '').trim().replace(/\\/+$/, '');
  if (!trimmed) return '/api';
  return /\\/api$/i.test(trimmed) ? trimmed : trimmed + '/api';
};
const API_ROOT = normalizeApiRoot((import.meta as any).env?.VITE_API_URL || '');

function headers(withJsonBody = false) {
  const token = localStorage.getItem('auth_token') || '';
  return {
    ...(withJsonBody ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
  };
}

export const makeTableApi = {
  list: () => fetch(API_ROOT + '/make-table', { headers: headers(false) }).then((r) => r.json()),
  preview: (id: string, parameters: Record<string, any> = {}) =>
    fetch(API_ROOT + '/make-table/' + id + '/preview', { method: 'POST', headers: headers(true), body: JSON.stringify({ parameters }) }).then((r) => r.json()),
  execute: (id: string, parameters: Record<string, any> = {}, createBackup = true, trigger = 'manual') =>
    fetch(API_ROOT + '/make-table/' + id + '/execute', { method: 'POST', headers: headers(true), body: JSON.stringify({ parameters, createBackup, trigger }) }).then((r) => r.json()),
  backups: (id: string) => fetch(API_ROOT + '/make-table/' + id + '/backups', { headers: headers(false) }).then((r) => r.json()),
  restore: (id: string, backupId: string) =>
    fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId + '/restore', { method: 'POST', headers: headers(true) }).then((r) => r.json()),
  deleteBackup: (id: string, backupId: string) =>
    fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId, { method: 'DELETE', headers: headers(false) }).then((r) => r.json()),
  history: (id: string) => fetch(API_ROOT + '/make-table/' + id + '/history', { headers: headers(false) }).then((r) => r.json()),
  targetData: (id: string, limit = 500) => fetch(API_ROOT + '/make-table/' + id + '/target-data?limit=' + limit, { headers: headers(false) }).then((r) => r.json()),
  backupData: (id: string, backupId: string, limit = 500) => fetch(API_ROOT + '/make-table/' + id + '/backups/' + backupId + '/data?limit=' + limit, { headers: headers(false) }).then((r) => r.json()),
};
`;

  files.push({
    name: 'makeTableApi.ts',
    path: `${root}/src/services/makeTableApi.ts`,
    content: apiTs,
    language: 'typescript',
  });
  return files;
}

/**
 * Generates Blazor C# FormulaHelper (FORMAT/NOW/DATE/IF) and MakeTableApiService (E1–E4).
 */
export function generateBlazorMakeTableFiles(root: string, namespace: string, queries: readonly Query[]): VirtualFile[] {
  const formulaCs = `using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;

namespace ${namespace}.Services
{
    public static class FormulaHelper
    {
        public static string Evaluate(string? expr, IDictionary<string, object?>? record = null, DateTime? now = null)
        {
            if (string.IsNullOrWhiteSpace(expr)) return string.Empty;
            var trimmed = expr.Trim();
            if (!trimmed.StartsWith('=')) return trimmed;
            var body = trimmed[1..].Trim();
            var dt = now ?? DateTime.Now;

            var fmtMatch = Regex.Match(body, @"^(?:FORMAT|Format)\\s*\\(\\s*(?:NOW|DATE|Jetzt|Datum)\\s*\\(\\)\\s*[,;]\\s*[""']([^""']+)[""']\\s*\\)$", RegexOptions.IgnoreCase);
            if (fmtMatch.Success)
            {
                var pattern = fmtMatch.Groups[1].Value
                    .Replace("JJJJ", "yyyy").Replace("YYYY", "yyyy")
                    .Replace("JJ", "yy").Replace("YY", "yy")
                    .Replace("TT", "dd").Replace("DD", "dd")
                    .Replace("nn", "mm");
                return dt.ToString(pattern, CultureInfo.CurrentCulture);
            }

            if (Regex.IsMatch(body, @"^(?:NOW|DATE|Jetzt|Datum)\\s*\\(\\)$", RegexOptions.IgnoreCase))
            {
                return dt.ToString("dd.MM.yyyy", CultureInfo.CurrentCulture);
            }

            return body;
        }
    }
}
`;

  const files: VirtualFile[] = [
    {
      name: 'FormulaHelper.cs',
      path: `${root}/Services/FormulaHelper.cs`,
      content: formulaCs,
      language: 'csharp',
    },
  ];

  if (!queries.some((q) => q.type === 'MAKE_TABLE')) return files;

  const serviceCs = `using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Json;
using System.Threading.Tasks;

namespace ${namespace}.Services
{
    public class MakeTableApiService
    {
        private readonly HttpClient _http;
        public MakeTableApiService(HttpClient http) => _http = http;

        public Task<object?> ListAsync() => _http.GetFromJsonAsync<object>("api/make-table");
        public Task<HttpResponseMessage> PreviewAsync(string id, Dictionary<string, object?> parameters) =>
            _http.PostAsJsonAsync($"api/make-table/{id}/preview", new { parameters });
        public Task<HttpResponseMessage> ExecuteAsync(string id, Dictionary<string, object?> parameters, bool createBackup = true, string trigger = "manual") =>
            _http.PostAsJsonAsync($"api/make-table/{id}/execute", new { parameters, createBackup, trigger });
        public Task<object?> BackupsAsync(string id) => _http.GetFromJsonAsync<object>($"api/make-table/{id}/backups");
        public Task<HttpResponseMessage> RestoreAsync(string id, string backupId) =>
            _http.PostAsync($"api/make-table/{id}/backups/{backupId}/restore", null);
        public Task<HttpResponseMessage> DeleteBackupAsync(string id, string backupId) =>
            _http.DeleteAsync($"api/make-table/{id}/backups/{backupId}");
        public Task<object?> HistoryAsync(string id) => _http.GetFromJsonAsync<object>($"api/make-table/{id}/history");
        public Task<object?> TargetDataAsync(string id, int limit = 500) => _http.GetFromJsonAsync<object>($"api/make-table/{id}/target-data?limit={limit}");
        public Task<object?> BackupDataAsync(string id, string backupId, int limit = 500) => _http.GetFromJsonAsync<object>($"api/make-table/{id}/backups/{backupId}/data?limit={limit}");
    }
}
`;

  files.push({
    name: 'MakeTableApiService.cs',
    path: `${root}/Services/MakeTableApiService.cs`,
    content: serviceCs,
    language: 'csharp',
  });
  return files;
}
