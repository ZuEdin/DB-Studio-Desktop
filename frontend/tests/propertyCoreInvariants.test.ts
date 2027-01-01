import { describe, expect, it } from 'vitest';
import { evaluateSafeExpression } from '../utils/safeExpressionParser';
import { calculateNextCronRun, isValidCronExpression } from '../features/scheduler/utils/cronHelper';
import { toCleanSnakeCase } from '../utils/cleanCodeNaming';

// Deterministic Mulberry32 PRNG (fixed seed for reproducible property-based tests — Audit T18)
const SEED = 20270102;
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe(`T18 – Seeded Property-Based Invariants (seed=${SEED})`, () => {
  it('safeExpressionParser preserves algebraic laws and blocks prototype keys across 200 seeded inputs', () => {
    const rng = createRng(SEED);
    for (let i = 0; i < 200; i++) {
      const a = Math.floor((rng() - 0.5) * 10000);
      const b = Math.floor((rng() - 0.5) * 10000);
      const c = Math.floor((rng() - 0.5) * 100);

      const norm = (v: unknown) => (Object.is(v, -0) ? 0 : v);
      expect(norm(evaluateSafeExpression('a + b', { a, b }))).toBe(norm(evaluateSafeExpression('b + a', { a, b })));
      expect(norm(evaluateSafeExpression('a * b', { a, b }))).toBe(norm(evaluateSafeExpression('b * a', { a, b })));
      expect(norm(evaluateSafeExpression('(a + b) * c', { a, b, c }))).toBe(
        norm(evaluateSafeExpression('a * c + b * c', { a, b, c }))
      );
    }

    for (const forbidden of ['__proto__', 'constructor', 'prototype']) {
      expect(() => evaluateSafeExpression(`obj.${forbidden}`, { obj: {} })).toThrow();
    }
  });

  it('cronHelper is strictly monotonic across 100 seeded dates and valid expressions', () => {
    const rng = createRng(SEED + 1);
    const exprs = ['* * * * *', '*/5 * * * *', '*/15 * * * *', '0 * * * *', '0 9 * * 1', '30 14 15 * *', '0 9 31 * *'];

    for (let i = 0; i < 100; i++) {
      const expr = exprs[Math.floor(rng() * exprs.length)];
      expect(isValidCronExpression(expr)).toBe(true);
      const baseMs = Date.UTC(2027, 0, 1) + Math.floor(rng() * 365 * 24 * 60 * 60 * 1000);
      const t0 = new Date(baseMs);
      const r1 = calculateNextCronRun(expr, t0, { timezone: 'utc' });
      const r2 = calculateNextCronRun(expr, r1.nextDate, { timezone: 'utc' });

      expect(r1.nextDate.getTime()).toBeGreaterThan(t0.getTime());
      expect(r2.nextDate.getTime()).toBeGreaterThan(r1.nextDate.getTime());
    }
  });

  it('toCleanSnakeCase is idempotent and always produces valid SQL-safe identifiers across 200 seeded strings', () => {
    const rng = createRng(SEED + 2);
    const alphabet = 'abcXYZÄÖÜäöüß0123 _-./&()';
    const reserved = ['select', 'order', 'group', 'table', 'class', 'return', 'where', 'from'];

    for (let i = 0; i < 200; i++) {
      const len = 1 + Math.floor(rng() * 24);
      let raw = '';
      for (let j = 0; j < len; j++) {
        raw += alphabet[Math.floor(rng() * alphabet.length)];
      }
      const once = toCleanSnakeCase(raw, 'col');
      const twice = toCleanSnakeCase(once, 'col');
      expect(once).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(twice).toBe(once);
    }

    for (const kw of reserved) {
      expect(toCleanSnakeCase(kw, 'col')).toBe(`col_${kw}`);
      expect(toCleanSnakeCase(kw, 'tbl')).toBe(`tbl_${kw}`);
    }
  });
});
