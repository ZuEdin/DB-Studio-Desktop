import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { resources } from '../locales/resources';

type FlatMap = Record<string, unknown>;

function flattenTranslations(obj: unknown, prefix = '', out: FlatMap = {}): FlatMap {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenTranslations(value, fullKey, out);
    } else {
      out[fullKey] = value;
    }
  }
  return out;
}

function getPlaceholders(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return [...value.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((m) => m[1]).sort();
}

function collectUiSourceFiles(rootDir: string): string[] {
  const targets = ['App.tsx', 'components', 'features', 'hooks', 'services', 'stores'];
  const files: string[] = [];
  const walk = (p: string) => {
    if (!fs.existsSync(p)) return;
    const stat = fs.statSync(p);
    if (stat.isDirectory()) {
      if (p.includes('node_modules') || p.includes('generators')) return;
      for (const entry of fs.readdirSync(p)) {
        walk(path.join(p, entry));
      }
    } else if (/\.(ts|tsx)$/.test(p) && !p.endsWith('.test.ts') && !p.endsWith('.test.tsx')) {
      files.push(p);
    }
  };
  for (const target of targets) {
    walk(path.join(rootDir, target));
  }
  return files;
}

function hasTCall(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node) => {
    if (found) return;
    if (ts.isCallExpression(n)) {
      const exprText = n.expression.getText();
      if (exprText === 't' || exprText.endsWith('.t')) {
        found = true;
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function isNonTechnicalButtonText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (/^[0-9.,:%+\-/*×÷=<>!?#@()[\]{}|\\~^&$_]+$/.test(trimmed)) return false;
  if (/^[A-Z0-9_/-]{1,5}$/.test(trimmed)) return false;
  return /[a-zA-ZäöüÄÖÜß]{2,}/.test(trimmed);
}

const expectedLocales = [
  'de', 'en', 'fr', 'it', 'bs', 'no', 'es', 'nl', 'pl', 'pt', 'sv', 'da', 'cs', 'tr', 'ja', 'ko', 'zh-CN', 'uk',
];
const missingLocales = (registered: string[]) => expectedLocales.filter(code => !registered.includes(code));

describe('i18n consistency across supported languages and UI buttons', () => {
  const langs = Object.keys(resources) as (keyof typeof resources)[];
  const flatByLang: Record<string, FlatMap> = {};
  const allKeys = new Set<string>();

  for (const lang of langs) {
    flatByLang[lang] = flattenTranslations(resources[lang].translation);
    for (const key of Object.keys(flatByLang[lang])) {
      allKeys.add(key);
    }
  }

  it('registers all 18 supported languages', () => {
    expect(missingLocales(langs)).toEqual([]);
  });

  it('detects an omitted language even when the remaining translations match', () => {
    expect(missingLocales(langs.filter(code => code !== 'zh-CN'))).toEqual(['zh-CN']);
  });

  it('has no missing keys or unintended empty strings', () => {
    const allowedEmpty = new Set(['small_mod.scheduler.oclock']);
    const missing: string[] = [];
    const empty: string[] = [];

    for (const key of allKeys) {
      const deVal = flatByLang.de[key];
      for (const lang of langs) {
        const val = flatByLang[lang][key];
        if (val === undefined) {
          missing.push(`${lang}:${key}`);
        } else if (
          typeof val === 'string' &&
          val.trim() === '' &&
          !allowedEmpty.has(key) &&
          typeof deVal === 'string' &&
          deVal.trim() !== ''
        ) {
          empty.push(`${lang}:${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
    expect(empty).toEqual([]);
  });

  it('keeps {{placeholder}} variables identical across all languages', () => {
    const mismatches: string[] = [];

    for (const key of allKeys) {
      const dePh = getPlaceholders(flatByLang.de[key]).join(',');
      for (const lang of langs) {
        if (lang === 'de') continue;
        const val = flatByLang[lang][key];
        if (typeof val === 'string' && typeof flatByLang.de[key] === 'string') {
          const langPh = getPlaceholders(val).join(',');
          if (langPh !== dePh) {
            mismatches.push(`${lang}:${key} (expected [${dePh}], got [${langPh}])`);
          }
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('resolves all static t(...) keys used in React UI components and ensures accessible button labels', () => {
    const frontendRoot = path.resolve(__dirname, '..');
    const files = collectUiSourceFiles(frontendRoot);
    const missingTKeys: string[] = [];
    const hardcodedButtonAttrs: string[] = [];
    const unlabeledIconButtons: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(frontendRoot, file).replace(/\\/g, '/');
      const sf = ts.createSourceFile(
        file,
        content,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );

      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node)) {
          const exprText = node.expression.getText(sf);
          if ((exprText === 't' || exprText === 'i18n.t' || exprText === 'appI18n.t') && node.arguments.length >= 1) {
            const arg0 = node.arguments[0];
            if (ts.isStringLiteral(arg0)) {
              const key = arg0.text;
              if (key.includes('.') && !allKeys.has(key)) {
                const { line } = sf.getLineAndCharacterOfPosition(arg0.getStart(sf));
                missingTKeys.push(`${rel}:${line + 1} -> ${key}`);
              }
            }
          }
        }

        if (ts.isJsxElement(node) && node.openingElement.tagName.getText(sf) === 'button') {
          const attrs = node.openingElement.attributes.properties;
          const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          let hasTitleOrAria = false;

          for (const attr of attrs) {
            if (!ts.isJsxAttribute(attr)) continue;
            const name = attr.name.getText(sf);
            if (name === 'title' || name === 'aria-label') {
              hasTitleOrAria = true;
              if (attr.initializer && ts.isStringLiteral(attr.initializer)) {
                if (isNonTechnicalButtonText(attr.initializer.text)) {
                  hardcodedButtonAttrs.push(`${rel}:${line + 1} [${name}] "${attr.initializer.text}"`);
                }
              } else if (attr.initializer && ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
                if (!hasTCall(attr.initializer.expression) && ts.isStringLiteral(attr.initializer.expression)) {
                  hardcodedButtonAttrs.push(`${rel}:${line + 1} [${name}]`);
                }
              }
            }
          }

          let hasTextOrExprChild = false;
          let hasElementChild = false;
          const inspectChildren = (children: ts.NodeArray<ts.JsxChild>) => {
            for (const child of children) {
              if (ts.isJsxText(child) && child.getText(sf).trim() !== '') {
                hasTextOrExprChild = true;
              } else if (ts.isJsxExpression(child) && child.expression) {
                hasTextOrExprChild = true;
              } else if (ts.isJsxElement(child)) {
                hasElementChild = true;
                inspectChildren(child.children);
              } else if (ts.isJsxSelfClosingElement(child)) {
                hasElementChild = true;
              }
            }
          };
          inspectChildren(node.children);

          if (!hasTextOrExprChild && hasElementChild && !hasTitleOrAria) {
            unlabeledIconButtons.push(`${rel}:${line + 1}`);
          }
        }

        ts.forEachChild(node, visit);
      };

      visit(sf);
    }

    expect(missingTKeys).toEqual([]);
    expect(hardcodedButtonAttrs).toEqual([]);
    expect(unlabeledIconButtons).toEqual([]);
  });
});
