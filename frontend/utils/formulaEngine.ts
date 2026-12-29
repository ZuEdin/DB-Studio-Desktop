/**
 * Canonical Formula Engine (Excel / MS Access architecture)
 *
 * - Stored internally (in .dbsp project files & generated apps) in canonical English syntax:
 *   =FORMAT(NOW(), "DD.MM.YYYY"), =IF([Amount] > 100, "High", "Low"), =AVG([Amount]), ...
 * - Displayed & edited in the frontend in the active UI language (e.g. German:
 *   =Format(Jetzt(); "TT.MM.JJJJ"), =Wenn([Betrag] > 100; "Hoch"; "Niedrig"), =Mittelwert([Betrag]))
 *   with automatic English fallback for languages without localized function names.
 * - Backward-compatible: legacy localized formulas stored in older .dbsp files are
 *   automatically canonicalized before evaluation.
 */

export interface FormulaContext {
  pageNumber?: number;
  totalPages?: number;
  currentDate?: Date;
  groupItems?: Record<string, any>[];
  allItems?: Record<string, any>[];
  currentItem?: Record<string, any>;
  subforms?: Record<string, Record<string, any>[]>;
  currencySymbol?: string;
  locale?: string;
}

interface LocaleFormulaMap {
  argSeparator: ',' | ';';
  functions: Record<string, string>; // CANONICAL -> localized display name
  keywords?: Record<string, string>; // CANONICAL -> localized keyword (WHEN/THEN/ELSE/END)
  brackets?: Record<string, string>; // CANONICAL -> localized bracket token (Page/Pages)
}

const LOCALE_MAPS: Record<string, LocaleFormulaMap> = {
  de: {
    argSeparator: ';',
    functions: {
      SUM: 'Summe',
      AVG: 'Mittelwert',
      COUNT: 'Anzahl',
      MIN: 'Min',
      MAX: 'Max',
      IF: 'Wenn',
      IIF: 'Wenn',
      AND: 'UND',
      OR: 'ODER',
      NOT: 'NICHT',
      SWITCH: 'Schalter',
      COALESCE: 'Coalesce',
      NZ: 'Nz',
      FORMAT: 'Format',
      NOW: 'Jetzt',
      DATE: 'Datum',
      ROUND: 'Runden',
      ABS: 'Abs',
      UPPER: 'GROSS',
      LOWER: 'KLEIN',
      TRIM: 'GLAETTEN',
    },
    keywords: {
      CASE: 'FALL',
      WHEN: 'WENN',
      THEN: 'DANN',
      ELSE: 'SONST',
      END: 'ENDE',
    },
    brackets: {
      Page: 'Seite',
      Pages: 'Seiten',
    },
  },
  fr: {
    argSeparator: ';',
    functions: {
      SUM: 'SOMME',
      AVG: 'MOYENNE',
      COUNT: 'NB',
      MIN: 'MIN',
      MAX: 'MAX',
      IF: 'SI',
      IIF: 'SI',
      AND: 'ET',
      OR: 'OU',
      NOT: 'NON',
      FORMAT: 'FORMAT',
      NOW: 'MAINTENANT',
      DATE: 'AUJOURDHUI',
      ROUND: 'ARRONDI',
    },
  },
  es: {
    argSeparator: ';',
    functions: {
      SUM: 'SUMA',
      AVG: 'PROMEDIO',
      COUNT: 'CONTAR',
      MIN: 'MIN',
      MAX: 'MAX',
      IF: 'SI',
      IIF: 'SI',
      AND: 'Y',
      OR: 'O',
      NOT: 'NO',
      FORMAT: 'FORMATO',
      NOW: 'AHORA',
      DATE: 'HOY',
      ROUND: 'REDONDEAR',
    },
  },
  it: {
    argSeparator: ';',
    functions: {
      SUM: 'SOMMA',
      AVG: 'MEDIA',
      COUNT: 'CONTA',
      MIN: 'MIN',
      MAX: 'MAX',
      IF: 'SE',
      IIF: 'SE',
      AND: 'E',
      OR: 'O',
      NOT: 'NON',
      FORMAT: 'FORMATO',
      NOW: 'ADESSO',
      DATE: 'OGGI',
      ROUND: 'ARROTONDA',
    },
  },
  nl: {
    argSeparator: ';',
    functions: {
      SUM: 'SOM',
      AVG: 'GEMIDDELDE',
      COUNT: 'AANTAL',
      MIN: 'MIN',
      MAX: 'MAX',
      IF: 'ALS',
      IIF: 'ALS',
      AND: 'EN',
      OR: 'OF',
      NOT: 'NIET',
      FORMAT: 'OPMAAK',
      NOW: 'NU',
      DATE: 'VANDAAG',
      ROUND: 'AFRONDEN',
    },
  },
};

function baseLang(locale?: string): string {
  return (locale || 'en').split(/[-_]/)[0].toLowerCase();
}

/**
 * Splits a formula into alternating code / quoted-string segments so translations
 * never touch text inside "..." or '...'.
 */
function transformOutsideStrings(input: string, transformCode: (segment: string) => string): string {
  let out = '';
  let buf = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      out += ch;
      if (ch === quote && input[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      if (buf) {
        out += transformCode(buf);
        buf = '';
      }
      quote = ch;
      out += ch;
    } else {
      buf += ch;
    }
  }
  if (buf) out += transformCode(buf);
  return out;
}

// Prebuild reverse lookup tables across all supported locales (so legacy formulas work under any UI language)
const ALL_FUNC_TO_CANONICAL = new Map<string, string>();
const ALL_KW_TO_CANONICAL = new Map<string, string>();
const ALL_BRACKET_TO_CANONICAL = new Map<string, string>();

for (const map of Object.values(LOCALE_MAPS)) {
  for (const [canon, local] of Object.entries(map.functions)) {
    const key = local.toLowerCase();
    if (!ALL_FUNC_TO_CANONICAL.has(key)) {
      ALL_FUNC_TO_CANONICAL.set(key, canon === 'IIF' ? 'IF' : canon);
    }
  }
  for (const [canon, local] of Object.entries(map.keywords ?? {})) {
    ALL_KW_TO_CANONICAL.set(local.toLowerCase(), canon);
  }
  for (const [canon, local] of Object.entries(map.brackets ?? {})) {
    ALL_BRACKET_TO_CANONICAL.set(local.toLowerCase(), canon);
  }
}

/**
 * Converts a user-entered or legacy localized formula into canonical English syntax.
 * Safe to call on already-canonical English formulas (idempotent).
 */
export function toCanonicalFormula(input: string, _locale?: string): string {
  if (!input || !input.trim().startsWith('=')) return input;
  return transformOutsideStrings(input, (seg) => {
    let s = seg.replace(/;/g, ',');
    // Bracket tokens like [Seite] -> [Page]
    s = s.replace(/\[([^\]]+)\]/g, (full, inner) => {
      const canon = ALL_BRACKET_TO_CANONICAL.get(inner.trim().toLowerCase());
      return canon ? `[${canon}]` : full;
    });
    // Function names before '('
    s = s.replace(/\b([A-Za-zÄÖÜäöüß_]+)\s*(?=\()/g, (full, name) => {
      const lower = name.toLowerCase();
      if (lower === 'iif') return 'IF';
      const canon = ALL_FUNC_TO_CANONICAL.get(lower);
      return canon ?? name.toUpperCase();
    });
    // Standalone CASE/WHEN/THEN/ELSE/END keywords (only when not followed by '(')
    s = s.replace(/\b([A-Za-zÄÖÜäöüß_]+)\b(?!\s*\()/g, (full, word) => {
      const canon = ALL_KW_TO_CANONICAL.get(word.toLowerCase());
      return canon ?? full;
    });
    return s;
  });
}

/**
 * Converts a canonical English formula into the active UI language for display/editing.
 * Falls back to English automatically when the active language has no localized map.
 */
export function toLocalizedFormula(canonical: string, locale?: string): string {
  if (!canonical || !canonical.trim().startsWith('=')) return canonical;
  const lang = baseLang(locale);
  const map = LOCALE_MAPS[lang];
  if (!map) return canonical;

  return transformOutsideStrings(canonical, (seg) => {
    let s = seg;
    if (map.argSeparator !== ',') {
      s = s.replace(/,/g, map.argSeparator);
    }
    if (map.brackets) {
      s = s.replace(/\[([^\]]+)\]/g, (full, inner) => {
        const key = Object.keys(map.brackets!).find((k) => k.toLowerCase() === inner.trim().toLowerCase());
        return key ? `[${map.brackets![key]}]` : full;
      });
    }
    s = s.replace(/\b([A-Za-z_]+)\s*(?=\()/g, (full, name) => {
      const local = map.functions[name.toUpperCase()];
      return local ?? full;
    });
    if (map.keywords) {
      s = s.replace(/\b([A-Za-z_]+)\b(?!\s*\()/g, (full, word) => {
        const local = map.keywords![word.toUpperCase()];
        return local ?? full;
      });
    }
    return s;
  });
}

/** Splits top-level arguments separated by `sep` (respecting nested parentheses & quotes). */
function splitTopLevel(expr: string, sep: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      current += ch;
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);

    if (depth === 0 && expr.slice(i, i + sep.length) === sep) {
      parts.push(current.trim());
      current = '';
      i += sep.length - 1;
      continue;
    }
    current += ch;
  }
  if (current.trim() !== '' || parts.length > 0) parts.push(current.trim());
  return parts;
}

function formatDateWithPattern(date: Date, pattern: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  const yy = yyyy.slice(-2);
  const MM = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const HH = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());

  // Support both English (YYYY/DD) and German (JJJJ/TT) date tokens
  return pattern
    .replace(/YYYY|yyyy|JJJJ|jjjj/g, yyyy)
    .replace(/YY|yy|JJ|jj/g, yy)
    .replace(/DD|dd|TT|tt/g, dd)
    .replace(/HH|hh/g, HH)
    .replace(/SS|ss/g, ss)
    .replace(/nn/g, mm)
    .replace(/MM/g, MM)
    .replace(/mm/g, mm);
}

function formatNumberWithPattern(num: number, pattern: string, locale = 'de-DE'): string {
  const hasEuro = pattern.includes('€');
  const decMatch = pattern.match(/\.([0#]+)/);
  const decimals = decMatch ? decMatch[1].length : 0;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
  return hasEuro ? `${formatted} €` : formatted;
}

function lookupField(obj: Record<string, any> | undefined, key: string): any {
  if (!obj) return undefined;
  if (Object.hasOwn(obj, key)) return obj[key];
  const lower = key.toLowerCase();
  const found = Object.keys(obj).find((k) => k.toLowerCase() === lower || k.toLowerCase().endsWith('.' + lower));
  return found ? obj[found] : undefined;
}

function evalNode(raw: string, ctx: FormulaContext): any {
  const expr = raw.trim();
  if (!expr) return '';

  // Quoted string literal
  if ((expr.startsWith('"') && expr.endsWith('"')) || (expr.startsWith("'") && expr.endsWith("'"))) {
    // Ensure there is no unquoted '&' outside this literal
    if (splitTopLevel(expr, '&').length === 1) {
      return expr.slice(1, -1);
    }
  }

  // Strip balanced outer parentheses
  if (expr.startsWith('(') && expr.endsWith(')')) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < expr.length - 1; i++) {
      if (expr[i] === '(') depth++;
      else if (expr[i] === ')') depth--;
      if (depth === 0) {
        wrapsAll = false;
        break;
      }
    }
    if (wrapsAll) return evalNode(expr.slice(1, -1), ctx);
  }

  // String concatenation with '&'
  const concatParts = splitTopLevel(expr, '&');
  if (concatParts.length > 1) {
    return concatParts.map((p) => String(evalNode(p, ctx) ?? '')).join('');
  }

  // CASE WHEN cond THEN a ELSE b END
  const caseMatch = expr.match(/^CASE\s+WHEN\s+(.+?)\s+THEN\s+(.+?)(?:\s+ELSE\s+(.+?))?\s+END$/i);
  if (caseMatch) {
    const condVal = evalNode(caseMatch[1], ctx);
    return condVal ? evalNode(caseMatch[2], ctx) : (caseMatch[3] ? evalNode(caseMatch[3], ctx) : '');
  }

  // Function call: NAME(args...)
  const fnMatch = expr.match(/^([A-Z_]+)\s*\(([\s\S]*)\)$/i);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const argsStr = fnMatch[2].trim();
    const args = argsStr ? splitTopLevel(argsStr, ',') : [];

    if (fn === 'NOW' || fn === 'DATE') {
      return ctx.currentDate ? new Date(ctx.currentDate) : new Date();
    }

    if (fn === 'FORMAT' && args.length >= 2) {
      const val = evalNode(args[0], ctx);
      const pattern = String(evalNode(args[1], ctx) ?? '');
      if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return formatDateWithPattern(val, pattern);
      }
      if (typeof val === 'number' && Number.isFinite(val)) {
        return formatNumberWithPattern(val, pattern, ctx.locale || 'de-DE');
      }
      const parsedDate = new Date(String(val));
      if (!Number.isNaN(parsedDate.getTime()) && /[DJYTHms]/i.test(pattern)) {
        return formatDateWithPattern(parsedDate, pattern);
      }
      const parsedNum = Number(String(val).replace(',', '.'));
      if (!Number.isNaN(parsedNum) && /[0#]/.test(pattern)) {
        return formatNumberWithPattern(parsedNum, pattern, ctx.locale || 'de-DE');
      }
      return String(val ?? '');
    }

    if (fn === 'IF' || fn === 'IIF') {
      const cond = evalNode(args[0] ?? '', ctx);
      return cond ? evalNode(args[1] ?? '', ctx) : evalNode(args[2] ?? '', ctx);
    }

    if (fn === 'AND') return args.every((a) => Boolean(evalNode(a, ctx)));
    if (fn === 'OR') return args.some((a) => Boolean(evalNode(a, ctx)));
    if (fn === 'NOT') return !Boolean(evalNode(args[0] ?? '', ctx));

    if (fn === 'SWITCH' && args.length >= 3) {
      const target = evalNode(args[0], ctx);
      for (let i = 1; i + 1 < args.length; i += 2) {
        if (evalNode(args[i], ctx) == target) return evalNode(args[i + 1], ctx);
      }
      return args.length % 2 === 0 ? evalNode(args[args.length - 1], ctx) : '';
    }

    if (fn === 'COALESCE' || fn === 'NZ') {
      for (const a of args) {
        const v = evalNode(a, ctx);
        if (v !== null && v !== undefined && v !== '') return v;
      }
      return '';
    }

    if (fn === 'ROUND') {
      const n = Number(evalNode(args[0] ?? '0', ctx));
      const d = Number(evalNode(args[1] ?? '0', ctx)) || 0;
      return Number.isFinite(n) ? Number(n.toFixed(Math.max(0, Math.min(10, d)))) : 0;
    }

    if (fn === 'ABS') {
      const n = Number(evalNode(args[0] ?? '0', ctx));
      return Number.isFinite(n) ? Math.abs(n) : 0;
    }

    if (fn === 'UPPER') return String(evalNode(args[0] ?? '', ctx) ?? '').toUpperCase();
    if (fn === 'LOWER') return String(evalNode(args[0] ?? '', ctx) ?? '').toLowerCase();
    if (fn === 'TRIM') return String(evalNode(args[0] ?? '', ctx) ?? '').trim();

    if (['SUM', 'AVG', 'COUNT', 'MIN', 'MAX'].includes(fn)) {
      const arg = (args[0] ?? '').replace(/^\[|\]$/g, '').trim();
      let items = ctx.groupItems || ctx.allItems || [];
      let field = arg;

      if (arg.includes('.') && ctx.subforms) {
        const [subName, subField] = arg.split('.', 2);
        const matchKey = Object.keys(ctx.subforms).find((k) => k.toLowerCase() === subName.toLowerCase());
        if (matchKey) {
          items = ctx.subforms[matchKey] || [];
          field = subField;
        }
      } else if (ctx.subforms && fn === 'COUNT') {
        const matchKey = Object.keys(ctx.subforms).find((k) => k.toLowerCase() === arg.toLowerCase());
        if (matchKey) return (ctx.subforms[matchKey] || []).length;
      }

      if (fn === 'COUNT') return items.length;
      const nums = items
        .map((row) => {
          const v = lookupField(row, field);
          const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
          return Number.isFinite(n) ? n : null;
        })
        .filter((n): n is number => n !== null);
      if (nums.length === 0) return 0;
      if (fn === 'SUM') return nums.reduce((a, b) => a + b, 0);
      if (fn === 'AVG') return nums.reduce((a, b) => a + b, 0) / nums.length;
      if (fn === 'MIN') return Math.min(...nums);
      if (fn === 'MAX') return Math.max(...nums);
    }
  }

  // Comparison operators (outside strings & parens)
  for (const op of ['>=', '<=', '<>', '!=', '==', '=', '>', '<']) {
    const parts = splitTopLevel(expr, op);
    if (parts.length === 2 && parts[0] && parts[1]) {
      const left = evalNode(parts[0], ctx);
      const right = evalNode(parts[1], ctx);
      const lNum = Number(left);
      const rNum = Number(right);
      const bothNum = left !== '' && right !== '' && !Number.isNaN(lNum) && !Number.isNaN(rNum);
      const a = bothNum ? lNum : String(left ?? '').toLowerCase();
      const b = bothNum ? rNum : String(right ?? '').toLowerCase();
      if (op === '=' || op === '==') return a === b;
      if (op === '!=' || op === '<>') return a !== b;
      if (op === '>') return a > b;
      if (op === '<') return a < b;
      if (op === '>=') return a >= b;
      if (op === '<=') return a <= b;
    }
  }

  // System bracket tokens: [Page], [Pages]
  if (/^\[Page\]$/i.test(expr)) return ctx.pageNumber ?? 1;
  if (/^\[Pages\]$/i.test(expr)) return ctx.totalPages ?? 1;

  // Single field reference: [Field]
  const fieldMatch = expr.match(/^\[([^\]]+)\]$/);
  if (fieldMatch) {
    return lookupField(ctx.currentItem, fieldMatch[1]) ?? '';
  }

  // Booleans / Numbers
  if (/^true$/i.test(expr)) return true;
  if (/^false$/i.test(expr)) return false;
  if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);

  // Arithmetic expression with field references: [Menge] * [Preis]
  if (/[+\-*/]/.test(expr)) {
    const substituted = expr.replace(/\[([^\]]+)\]/g, (_, name) => {
      if (name.toLowerCase() === 'page') return String(ctx.pageNumber ?? 1);
      if (name.toLowerCase() === 'pages') return String(ctx.totalPages ?? 1);
      const rawVal = lookupField(ctx.currentItem, name);
      const num = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal ?? '0').replace(',', '.'));
      return String(Number.isFinite(num) ? num : 0);
    });
    if (/^[\d\s+\-*/().]+$/.test(substituted)) {
      const res = Function(`"use strict"; return (${substituted});`)();
      if (typeof res === 'number' && Number.isFinite(res)) return res;
    }
  }

  return expr;
}

/**
 * Evaluates a formula (canonical English or localized legacy) and returns a display-ready value.
 */
export function evaluateCanonicalFormula(expr: string, ctx: FormulaContext = {}): string | number {
  if (!expr) return '';
  const trimmed = String(expr).trim();
  if (!trimmed.startsWith('=')) return trimmed;

  const canonical = toCanonicalFormula(trimmed, ctx.locale);
  const body = canonical.slice(1).trim();
  const result = evalNode(body, ctx);

  if (result instanceof Date && !Number.isNaN(result.getTime())) {
    return result.toLocaleDateString(ctx.locale || 'de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  if (typeof result === 'boolean') return result ? 'TRUE' : 'FALSE';
  if (typeof result === 'number') return result;
  return String(result ?? '');
}
