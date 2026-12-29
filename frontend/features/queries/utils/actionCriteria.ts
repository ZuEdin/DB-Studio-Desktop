import { actionText } from './actionText';
import type { Criterion, Field, Table } from '../../../types';
import { integerTypes } from '../../../config/sqlTypes';

export function actionValue(field: Field, input: string) {
  const value = input.trim();
  const invalid = () => { throw new Error(actionText('value') + ': ' + field.name); };
  if (!value) return invalid();
  if (field.type === 'BOOLEAN' || field.type === 'BIT') {
    if (/^(true|ja|wahr|yes|oui|sì|da|sí|tak|sim|ano|evet|はい|예|是|так|1)$/i.test(value)) return true;
    if (/^(false|nein|falsch|no|non|ne|nei|nee|nie|não|nej|hayır|いいえ|아니요|否|ні|0)$/i.test(value)) return false;
    return invalid();
  }
  const integer = integerTypes.some(type => type === field.type);
  if (integer || /^(DECIMAL|NUMERIC|FLOAT|DOUBLE|REAL|MONEY|SMALLMONEY)$/.test(field.type)) {
    if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value)) return invalid();
    const number = Number(value.replace(',', '.'));
    if (!Number.isFinite(number) || (integer && !Number.isSafeInteger(number))) return invalid();
    return number;
  }
  return input;
}

export function actionFilter(table: Table, criteria: Criterion[], allowAllRows = false,
  resolve: (value: string) => string = value => value) {
  if (!criteria.length && !allowAllRows) throw new Error(actionText('all'));
  const tests = criteria.map(({ fieldId, operator, value }) => {
    const field = table.fields.find(f => f.id === fieldId);
    if (!field || !value?.trim()) throw new Error(actionText('filter'));
    const raw = resolve(value.trim()).trim();
    if (!raw || !['=', '!=', '>', '<', '>=', '<=', 'contains', 'between'].includes(operator)) {
      throw new Error(actionText('filter') + ': ' + field.name);
    }
    const parts = operator === 'between' ? raw.split(/\s+(?:und|and|et|e|i|og|y|en|och|a|ve|と|및|到|і|…)\s+/i) : [raw];
    if (operator === 'between' && parts.length !== 2) throw new Error(actionText('filter') + ' (10 … 50)');
    const normalize = (text: string) => {
      const parsed = actionValue(field, text.trim().replace(/^(['"])(.*)\1$/, '$2'));
      return typeof parsed === 'string' ? parsed.toLowerCase() : parsed;
    };
    const [a, b] = operator === 'contains' ? [raw.toLowerCase()] : parts.map(normalize);
    return (row: Record<string, unknown>) => {
      const cell = row[field.name];
      if (cell == null || !String(cell).trim()) return false;
      if (operator === 'contains') return String(cell).toLowerCase().includes(String(a));
      const current = normalize(String(cell));
      switch (operator) {
        case '=': return current === a;
        case '!=': return current !== a;
        case '>': return current > a;
        case '<': return current < a;
        case '>=': return current >= a;
        case '<=': return current <= a;
        case 'between': return a <= b ? current >= a && current <= b : current >= b && current <= a;
        default: return false;
      }
    };
  });
  return (row: Record<string, unknown>) => tests.every(test => test(row));
}
