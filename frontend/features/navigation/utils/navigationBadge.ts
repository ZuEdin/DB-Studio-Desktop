import type { Table } from '../../../types/database';

// Only evaluate the documented COUNT pattern on loaded project rows.
// Never execute navigation configuration as SQL against a connected database.
const countPattern = /^select\s+count\s*\(\s*\*\s*\)\s+from\s+(\w+)(?:\s+where\s+(\w+)\s*=\s*(?:'((?:[^']|'')*)'|(-?\d+)))?\s*;?$/i;

export function navigationBadgeCount(query: string | undefined, tables: Table[]): number | null {
  const match = query?.trim().match(countPattern);
  if (!match) return null;
  const [, name, column, literal, integer] = match;
  const candidates = tables.filter(table => table.name.toLowerCase() === name.toLowerCase());
  if (candidates.length !== 1) return null;
  const { fields, data } = candidates[0];
  if (!Array.isArray(data)) return null;
  if (!column) return data.length;
  const field = fields.find(f => f.name.toLowerCase() === column.toLowerCase());
  if (!field) return null;
  const expected = literal !== undefined ? literal.replace(/''/g, "'") : Number(integer);
  if (typeof expected === 'number' && !Number.isSafeInteger(expected)) return null;
  let count = 0;
  for (const row of data) {
    if (!row || !Object.hasOwn(row, field.name)) return null;
    const value = row[field.name];
    if (value == null) continue;
    if (typeof value !== typeof expected) return null;
    if (value === expected) count++;
  }
  return count;
}
