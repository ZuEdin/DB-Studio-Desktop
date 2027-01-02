// @ts-nocheck
// 
// 
// 
// 
// 
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { evaluateSafeExpression, evaluateSafeScript } from '../utils/safeExpressionParser';
import { evaluateFormFormula } from '../utils/formulaEvaluator';
import { isElementReadOnly, isElementVisible } from '../features/forms/utils/formConditionEvaluator';
import { evaluateWorkflowFormula } from '../features/logic/workflowFormula';
import { evaluateExpression } from '../features/pages/utils/expressionEngine';

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (
        entry === 'node_modules' ||
        entry === 'dist' ||
        entry === 'tests' ||
        entry === 'generators' ||
        entry === '.stryker-tmp'
      ) {
        continue;
      }
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe('CSP-Safe Expression & Script Evaluation (Audit B1)', () => {
  it('evaluates form formulas without eval/new Function ([Preis]*[Menge] === 30)', () => {
    const result = evaluateFormFormula('=[Preis] * [Menge]', { Preis: 5, Menge: 6 });
    expect(result).toBe(30);

    const conditional = evaluateFormFormula(
      '=IF([Menge] > 10, [Preis] * 0.9, [Preis])',
      { Preis: 100, Menge: 12 }
    );
    expect(conditional).toBe(90);
  });

  it('evaluates visibleIf and readOnlyIf form rules reliably', () => {
    const hiddenEl = { id: 'e1', type: 'input', visibleIf: '[Sicherheitseinbehalt] > 0' } as any;
    expect(isElementVisible(hiddenEl, { Sicherheitseinbehalt: 0 })).toBe(false);
    expect(isElementVisible(hiddenEl, { Sicherheitseinbehalt: 500 })).toBe(true);

    const readOnlyEl = { id: 'e2', type: 'input', readOnlyIf: "[Status] == 'Freigegeben'" } as any;
    expect(isElementReadOnly(readOnlyEl, { Status: 'Freigegeben' })).toBe(true);
    expect(isElementReadOnly(readOnlyEl, { Status: 'Entwurf' })).toBe(false);
  });

  it('evaluates workflow and page expressions without unsafe-eval', () => {
    expect(evaluateWorkflowFormula('ROUND({{preis}} * 1.19, 2)', { preis: 10 })).toBe(11.9);
    expect(evaluateWorkflowFormula('UPPER({{name}})', { name: 'linz' })).toBe('LINZ');
    expect(evaluateExpression('=[Menge] * [Preis]', { Menge: 4, Preis: 7.5 })).toBe(30);
  });

  it('evaluates safe validation/plugin scripts and blocks prototype pollution', () => {
    const valid = evaluateSafeScript('if (value < 0) { return "Negativ nicht erlaubt"; } return true;', {
      value: -5,
    });
    expect(valid).toBe('Negativ nicht erlaubt');

    const rec: Record<string, any> = { preis: 10, menge: 3 };
    evaluateSafeScript('record.gesamt = record.preis * record.menge;', { record: rec });
    expect(rec.gesamt).toBe(30);

    expect(() => evaluateSafeExpression('({}).constructor')).toThrow(/not allowed/i);
    expect(() => evaluateSafeExpression('record.__proto__', { record: rec })).toThrow(/not allowed/i);
  });

  it('contains zero new Function() or eval() calls in frontend runtime source', () => {
    const frontendDir = resolve(__dirname, '..');
    if (frontendDir.includes('.stryker-tmp')) return;
    const files = collectSourceFiles(frontendDir);
    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      if (content.includes('stryNS_9fa48')) continue;
      if (/\bnew\s+Function\s*\(|\beval\s*\(/.test(content)) {
        offenders.push(file.replace(frontendDir, 'frontend'));
      }
    }
    expect(offenders).toEqual([]);
  });
});
