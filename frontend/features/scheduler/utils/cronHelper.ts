/**
 * Deterministic 5-field Cron expression parser, human description, and next-run calculator.
 *
 * Supported syntax per field (`minute hour dayOfMonth month dayOfWeek`):
 * - `*`, `*\/step`, `value`, `start-end`, `start-end/step`, `start/step`, and comma-separated lists.
 * - `dayOfWeek`: `0` and `7` both represent Sunday (`0..6`).
 * - Vixie-Cron DOM/DOW rule: if both `dayOfMonth` and `dayOfWeek` are restricted (not `*`),
 *   a date matches if EITHER matches; if only one is restricted, that field must match.
 * - Missing calendar dates (e.g., Feb 31 for `0 9 31 * *`) are skipped — the next match after
 *   Jan 31 is Mar 31. "Last day of month" is a separate rule and not implied by `31`.
 *
 * Timezone, DST, missed & duplicate run policy:
 * - `timezone: 'utc' | 'local'` (default `'local'` for UI display, `'utc'` for timezone-independent scheduling).
 * - Spring-forward (non-existent local wall-clock time): skipped (cannot fire on a non-existent minute).
 * - Fall-back (ambiguous repeated local wall-clock hour): runs once on the first occurrence after `fromDate`
 *   and does not fire twice for the same wall-clock schedule tick.
 * - Missed runs while the app is offline are not automatically backfilled; the next strictly future
 *   matching minute (`candidate > fromDate`) is returned.
 */

export interface CronPreset {
  label: string;
  expression: string;
  description: string;
  category: 'frequent' | 'daily' | 'weekly' | 'monthly';
}

export interface ParsedCronExpression {
  minutes: number[];
  hours: number[];
  daysOfMonth: number[];
  months: number[];
  daysOfWeek: number[];
  domIsWildcard: boolean;
  dowIsWildcard: boolean;
}

export interface CronCalcOptions {
  timezone?: 'local' | 'utc';
}

export const CRON_PRESETS: CronPreset[] = [
  {
    label: 'Jede Minute',
    expression: '* * * * *',
    description: 'Wird jede Minute ausgeführt (ideal für Tests).',
    category: 'frequent'
  },
  {
    label: 'Alle 15 Minuten',
    expression: '*/15 * * * *',
    description: 'Viertelstündlicher Abgleich von Bestellungen & Postfächern.',
    category: 'frequent'
  },
  {
    label: 'Stündlich zur vollen Stunde',
    expression: '0 * * * *',
    description: 'Zu jeder vollen Stunde (z. B. 08:00, 09:00, 10:00).',
    category: 'frequent'
  },
  {
    label: 'Täglich um 06:00 Uhr (Morgens)',
    expression: '0 6 * * *',
    description: 'Morgendlicher Import von DATANORM-Katalogen und E-Mails.',
    category: 'daily'
  },
  {
    label: 'Täglich um 12:00 Uhr (Mittags)',
    expression: '0 12 * * *',
    description: 'Mittags-Statusbericht & Erinnerungs-Benachrichtigungen.',
    category: 'daily'
  },
  {
    label: 'Täglich um 23:00 Uhr (Nächtlicher Abgleich)',
    expression: '0 23 * * *',
    description: 'Nächtlicher Datenbank-Abgleich, Backup & Bereinigung.',
    category: 'daily'
  },
  {
    label: 'Wöchentlich Montags um 07:00 Uhr',
    expression: '0 7 * * 1',
    description: 'Wöchentliche Projektübersicht & Aufgabenliste an Mitarbeiter.',
    category: 'weekly'
  },
  {
    label: 'Wöchentlich Freitags um 17:00 Uhr',
    expression: '0 17 * * 5',
    description: 'Wochenabschluss, Zeiterfassungs-Export & Berichte.',
    category: 'weekly'
  },
  {
    label: 'Monatlich am 1. des Monats (Rechnungslauf)',
    expression: '0 0 1 * *',
    description: 'Automatischer Monatsabschluss & Erstellung von ZUGFeRD-Rechnungen.',
    category: 'monthly'
  },
  {
    label: 'Monatlich am 15. des Monats (Mahnlauf)',
    expression: '0 9 15 * *',
    description: 'Monatlicher Mahnlauf und Zahlungsabgleich.',
    category: 'monthly'
  }
];

function parseCronField(field: string, min: number, max: number, isDow = false): number[] {
  const trimmed = field.trim();
  if (!trimmed) {
    throw new Error('Empty cron field');
  }

  const values = new Set<number>();
  const normalize = (v: number) => (isDow && v === 7 ? 0 : v);
  const effectiveMax = isDow ? 7 : max;

  for (const rawPart of trimmed.split(',')) {
    const part = rawPart.trim();
    if (!part) throw new Error(`Invalid cron list item in "${field}"`);

    const stepSplit = part.split('/');
    if (stepSplit.length > 2) throw new Error(`Invalid step syntax "${part}"`);

    const rangePart = stepSplit[0];
    const step = stepSplit.length === 2 ? Number(stepSplit[1]) : 1;
    if (!Number.isInteger(step) || step < 1) {
      throw new Error(`Invalid cron step "${stepSplit[1]}" in "${part}"`);
    }

    let start: number;
    let end: number;

    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2 || !/^\d+$/.test(bounds[0]) || !/^\d+$/.test(bounds[1])) {
        throw new Error(`Invalid cron range "${rangePart}"`);
      }
      start = Number(bounds[0]);
      end = Number(bounds[1]);
      if (start < min || end > effectiveMax || start > end) {
        throw new Error(`Cron range out of bounds "${rangePart}" (${min}..${effectiveMax})`);
      }
    } else {
      if (!/^\d+$/.test(rangePart)) {
        throw new Error(`Invalid cron token "${rangePart}"`);
      }
      start = Number(rangePart);
      if (start < min || start > effectiveMax) {
        throw new Error(`Cron value out of bounds "${rangePart}" (${min}..${effectiveMax})`);
      }
      end = stepSplit.length === 2 ? max : start;
    }

    for (let v = start; v <= end; v += step) {
      const norm = normalize(v);
      if (norm >= min && norm <= max) {
        values.add(norm);
      }
    }
  }

  if (values.size === 0) {
    throw new Error(`Cron field "${field}" produced no valid values`);
  }

  return Array.from(values).sort((a, b) => a - b);
}

export function parseCronExpression(cron: string): ParsedCronExpression {
  const parts = (cron || '').trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Expected 5 cron fields, got ${parts.length} ("${cron}")`);
  }
  const [minStr, hourStr, domStr, monStr, dowStr] = parts;
  return {
    minutes: parseCronField(minStr, 0, 59, false),
    hours: parseCronField(hourStr, 0, 23, false),
    daysOfMonth: parseCronField(domStr, 1, 31, false),
    months: parseCronField(monStr, 1, 12, false),
    daysOfWeek: parseCronField(dowStr, 0, 6, true),
    domIsWildcard: domStr.trim() === '*',
    dowIsWildcard: dowStr.trim() === '*',
  };
}

export function isValidCronExpression(cron: string): boolean {
  try {
    parseCronExpression(cron);
    return true;
  } catch {
    return false;
  }
}

export function describeCronExpression(cron: string): string {
  if (!cron || typeof cron !== 'string') return 'Nicht konfiguriert';
  const trimmed = cron.trim();

  const preset = CRON_PRESETS.find(p => p.expression === trimmed);
  if (preset) return `${preset.label} – ${preset.description}`;

  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) return `Benutzerdefiniert (${trimmed})`;

  const [min, hour, dom, mon, dow] = parts;

  if (min === '*' && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return 'Jede Minute';
  }
  if (min.startsWith('*/') && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return `Alle ${min.replace('*/', '')} Minuten`;
  }
  if (min === '0' && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    return 'Stündlich zur vollen Stunde';
  }
  if (min === '0' && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    return `Täglich um ${hour.padStart(2, '0')}:00 Uhr`;
  }
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    return `Täglich um ${hour.padStart(2, '0')}:${min.padStart(2, '0')} Uhr`;
  }
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && /^\d+$/.test(dom) && mon === '*' && dow === '*') {
    return `Monatlich am ${dom}. um ${hour.padStart(2, '0')}:${min.padStart(2, '0')} Uhr`;
  }
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && /^[0-7]$/.test(dow)) {
    const dayNames = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
    const dayName = dayNames[Number(dow) % 7];
    return `Jeden ${dayName} um ${hour.padStart(2, '0')}:${min.padStart(2, '0')} Uhr`;
  }

  return `Geplant (${trimmed})`;
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function makeDate(year: number, month1To12: number, day: number, hour: number, minute: number, useUtc: boolean): Date {
  if (useUtc) {
    return new Date(Date.UTC(year, month1To12 - 1, day, hour, minute, 0, 0));
  }
  return new Date(year, month1To12 - 1, day, hour, minute, 0, 0);
}

function dayMatches(parsed: ParsedCronExpression, dom: number, dow: number): boolean {
  const domOk = parsed.daysOfMonth.includes(dom);
  const dowOk = parsed.daysOfWeek.includes(dow);
  if (parsed.domIsWildcard && parsed.dowIsWildcard) return true;
  if (parsed.domIsWildcard) return dowOk;
  if (parsed.dowIsWildcard) return domOk;
  return domOk || dowOk;
}

function findNextCronDate(parsed: ParsedCronExpression, fromDate: Date, useUtc: boolean): Date {
  // Start strictly at the next full minute after fromDate (e.g. 08:14:00 -> 08:15:00; 08:00:00 -> 08:01:00)
  const startMs = Math.floor(fromDate.getTime() / 60000) * 60000 + 60000;
  const cursor = new Date(startMs);

  const startYear = useUtc ? cursor.getUTCFullYear() : cursor.getFullYear();
  const maxYear = startYear + 8; // Covers leap-year cycles (e.g. Feb 29)

  let year = startYear;
  let month = (useUtc ? cursor.getUTCMonth() : cursor.getMonth()) + 1;
  let day = useUtc ? cursor.getUTCDate() : cursor.getDate();
  let hour = useUtc ? cursor.getUTCHours() : cursor.getHours();
  let minute = useUtc ? cursor.getUTCMinutes() : cursor.getMinutes();

  while (year <= maxYear) {
    if (!parsed.months.includes(month)) {
      const nextMonth = parsed.months.find((m) => m > month);
      if (nextMonth !== undefined) {
        month = nextMonth;
      } else {
        year += 1;
        month = parsed.months[0];
      }
      day = 1;
      hour = parsed.hours[0];
      minute = parsed.minutes[0];
      continue;
    }

    const maxDay = daysInMonth(year, month);
    if (day > maxDay) {
      month += 1;
      if (month > 12) {
        year += 1;
        month = 1;
      }
      day = 1;
      hour = parsed.hours[0];
      minute = parsed.minutes[0];
      continue;
    }

    const dow = useUtc
      ? new Date(Date.UTC(year, month - 1, day)).getUTCDay()
      : new Date(year, month - 1, day).getDay();

    if (!dayMatches(parsed, day, dow)) {
      day += 1;
      hour = parsed.hours[0];
      minute = parsed.minutes[0];
      continue;
    }

    if (!parsed.hours.includes(hour)) {
      const nextHour = parsed.hours.find((h) => h > hour);
      if (nextHour !== undefined) {
        hour = nextHour;
        minute = parsed.minutes[0];
      } else {
        day += 1;
        hour = parsed.hours[0];
        minute = parsed.minutes[0];
      }
      continue;
    }

    const nextMinute = parsed.minutes.find((m) => m >= minute);
    if (nextMinute === undefined) {
      hour += 1;
      if (hour > 23) {
        day += 1;
        hour = parsed.hours[0];
      }
      minute = parsed.minutes[0];
      continue;
    }

    minute = nextMinute;
    const candidate = makeDate(year, month, day, hour, minute, useUtc);

    // Local DST guard: if a local wall-clock time was skipped during spring-forward,
    // Date adjusts the hour/minute; skip that non-existent wall-clock slot.
    if (!useUtc) {
      const actualHour = candidate.getHours();
      const actualMin = candidate.getMinutes();
      const actualDay = candidate.getDate();
      if (actualDay !== day || actualHour !== hour || actualMin !== minute) {
        minute += 1;
        if (minute > 59) {
          hour += 1;
          minute = 0;
        }
        continue;
      }
    }

    if (candidate.getTime() > fromDate.getTime()) {
      return candidate;
    }

    minute += 1;
    if (minute > 59) {
      hour += 1;
      minute = 0;
      if (hour > 23) {
        day += 1;
        hour = 0;
      }
    }
  }

  throw new Error('No matching cron execution date found within 8 years');
}

export function calculateNextCronRun(
  cron: string,
  fromDate: Date = new Date(),
  options: CronCalcOptions = {}
): { nextDate: Date; humanDiff: string } {
  const useUtc = options.timezone === 'utc';
  const parsed = parseCronExpression((cron || '* * * * *').trim());
  const next = findNextCronDate(parsed, fromDate, useUtc);

  const diffMs = Math.max(0, next.getTime() - fromDate.getTime());
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  let humanDiff = '';
  if (diffHours >= 24) {
    const days = Math.floor(diffHours / 24);
    humanDiff = `in ${days} Tag(en)`;
  } else if (diffHours > 0) {
    humanDiff = `in ${diffHours} Std. ${diffMins} Min.`;
  } else {
    humanDiff = `in ${Math.max(1, diffMins)} Min.`;
  }

  return { nextDate: next, humanDiff };
}
