import { describe, expect, it } from 'vitest';
import {
  calculateNextCronRun,
  describeCronExpression,
  isValidCronExpression,
  parseCronExpression,
} from '../features/scheduler/utils/cronHelper';

describe('AUD-003 (T3) – Deterministic 5-field Cron evaluation', () => {
  it('handles the reproduced interval boundary bugs (08:14 -> 08:15, 08:00 -> 08:15) across 20 runs', () => {
    for (let run = 0; run < 20; run++) {
      const from0814 = new Date('2027-01-02T08:14:00.000Z');
      const res0814 = calculateNextCronRun('*/15 * * * *', from0814, { timezone: 'utc' });
      expect(res0814.nextDate.toISOString()).toBe('2027-01-02T08:15:00.000Z');

      const from0800 = new Date('2027-01-02T08:00:00.000Z');
      const res0800 = calculateNextCronRun('*/15 * * * *', from0800, { timezone: 'utc' });
      expect(res0800.nextDate.toISOString()).toBe('2027-01-02T08:15:00.000Z');

      const from0815 = new Date('2027-01-02T08:15:00.000Z');
      const res0815 = calculateNextCronRun('*/15 * * * *', from0815, { timezone: 'utc' });
      expect(res0815.nextDate.toISOString()).toBe('2027-01-02T08:30:00.000Z');
    }
  });

  it('respects day-of-week constraints (0 9 * * 1 -> Monday 04.01. 09:00 UTC, not Saturday)', () => {
    const friday = new Date('2027-01-01T10:00:00.000Z'); // Friday
    const res = calculateNextCronRun('0 9 * * 1', friday, { timezone: 'utc' });
    expect(res.nextDate.toISOString()).toBe('2027-01-04T09:00:00.000Z');
    expect(res.nextDate.getUTCDay()).toBe(1);

    // Sunday can be specified as 0 or 7
    const sun0 = calculateNextCronRun('30 8 * * 0', friday, { timezone: 'utc' });
    const sun7 = calculateNextCronRun('30 8 * * 7', friday, { timezone: 'utc' });
    expect(sun0.nextDate.toISOString()).toBe('2027-01-03T08:30:00.000Z');
    expect(sun7.nextDate.toISOString()).toBe('2027-01-03T08:30:00.000Z');
  });

  it('handles month-end, 31st-of-month (Jan 31 -> Mar 31), leap year, and year rollover', () => {
    // 0 9 31 * * after Jan 31 09:00 -> March 31 09:00 (Feb has no 31st)
    const jan31 = new Date('2027-01-31T09:00:00.000Z');
    const mar31 = calculateNextCronRun('0 9 31 * *', jan31, { timezone: 'utc' });
    expect(mar31.nextDate.toISOString()).toBe('2027-03-31T09:00:00.000Z');

    // Year rollover: Dec 31 23:55 -> Jan 1 00:00
    const nye = new Date('2026-12-31T23:55:00.000Z');
    const newYear = calculateNextCronRun('*/15 * * * *', nye, { timezone: 'utc' });
    expect(newYear.nextDate.toISOString()).toBe('2027-01-01T00:00:00.000Z');

    // Leap day Feb 29: from 2027 -> jumps to 2028-02-29
    const afterFeb2027 = new Date('2027-03-01T00:00:00.000Z');
    const leap = calculateNextCronRun('0 12 29 2 *', afterFeb2027, { timezone: 'utc' });
    expect(leap.nextDate.toISOString()).toBe('2028-02-29T12:00:00.000Z');
  });

  it('supports lists, ranges, stepped ranges, and rejects malformed expressions', () => {
    const parsed = parseCronExpression('0,30 8-10/2 * 1,6 1-5');
    expect(parsed.minutes).toEqual([0, 30]);
    expect(parsed.hours).toEqual([8, 10]);
    expect(parsed.months).toEqual([1, 6]);
    expect(parsed.daysOfWeek).toEqual([1, 2, 3, 4, 5]);

    expect(isValidCronExpression('0 9 * * 1')).toBe(true);
    expect(isValidCronExpression('60 9 * * *')).toBe(false);
    expect(isValidCronExpression('0 25 * * *')).toBe(false);
    expect(isValidCronExpression('*/0 * * * *')).toBe(false);
    expect(isValidCronExpression('0 9 * *')).toBe(false);

    expect(describeCronExpression('0 9 * * 1')).toBe('Jeden Montag um 09:00 Uhr');
  });

  it('remains strictly monotonic across local DST spring-forward and fall-back transitions', () => {
    // March & October boundaries in local time: result must always be strictly in the future
    const marchStart = new Date(2027, 2, 28, 1, 55, 0, 0);
    const marchNext = calculateNextCronRun('*/15 * * * *', marchStart, { timezone: 'local' });
    expect(marchNext.nextDate.getTime()).toBeGreaterThan(marchStart.getTime());

    const octStart = new Date(2027, 9, 31, 1, 55, 0, 0);
    const octNext = calculateNextCronRun('*/15 * * * *', octStart, { timezone: 'local' });
    expect(octNext.nextDate.getTime()).toBeGreaterThan(octStart.getTime());
    const octNext2 = calculateNextCronRun('*/15 * * * *', octNext.nextDate, { timezone: 'local' });
    expect(octNext2.nextDate.getTime()).toBeGreaterThan(octNext.nextDate.getTime());
  });
});
