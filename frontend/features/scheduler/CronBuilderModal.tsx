import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Check } from 'lucide-react';
import { isValidCronExpression } from './utils/cronHelper';

interface CronBuilderModalProps {
  initialValue: string;
  onSave: (cron: string) => void;
  onClose: () => void;
}

export type CronBuilderType = 'minutes' | 'hourly' | 'daily' | 'weekly' | 'custom';

export interface ParsedCronBuilderState {
  type: CronBuilderType;
  minute: string;
  hour: string;
  dayOfWeek: string;
  intervalMinutes: string;
  customCron: string;
}

export function parseInitialCronForBuilder(initialValue: string): ParsedCronBuilderState {
  const trimmed = (initialValue || '').trim();
  const base: ParsedCronBuilderState = {
    type: 'daily',
    minute: '0',
    hour: '0',
    dayOfWeek: '1',
    intervalMinutes: '15',
    customCron: trimmed || '0 0 * * *',
  };

  if (!trimmed) {
    return base;
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5) {
    return { ...base, type: 'custom', customCron: trimmed };
  }

  const [min, hour, dom, mon, dow] = parts;

  // */N * * * *
  const intervalMatch = min.match(/^\*\/(\d+)$/);
  if (intervalMatch && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    const step = Number(intervalMatch[1]);
    if (Number.isInteger(step) && step >= 1 && step <= 59) {
      return { ...base, type: 'minutes', intervalMinutes: String(step) };
    }
  }

  // M * * * *
  if (/^\d+$/.test(min) && hour === '*' && dom === '*' && mon === '*' && dow === '*') {
    const m = Number(min);
    if (m >= 0 && m <= 59) {
      return { ...base, type: 'hourly', minute: String(m) };
    }
  }

  // M H * * *
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && dow === '*') {
    const m = Number(min);
    const h = Number(hour);
    if (m >= 0 && m <= 59 && h >= 0 && h <= 23) {
      return { ...base, type: 'daily', minute: String(m), hour: String(h) };
    }
  }

  // M H * * D (0..7)
  if (/^\d+$/.test(min) && /^\d+$/.test(hour) && dom === '*' && mon === '*' && /^[0-7]$/.test(dow)) {
    const m = Number(min);
    const h = Number(hour);
    const d = Number(dow) === 7 ? 0 : Number(dow);
    if (m >= 0 && m <= 59 && h >= 0 && h <= 23) {
      return { ...base, type: 'weekly', minute: String(m), hour: String(h), dayOfWeek: String(d) };
    }
  }

  // Preserve any other valid or custom expression unchanged in custom mode
  return { ...base, type: 'custom', customCron: trimmed };
}

export const CronBuilderModal: React.FC<CronBuilderModalProps> = ({ initialValue, onSave, onClose }) => {
  const { t } = useTranslation();
  const initial = parseInitialCronForBuilder(initialValue);

  const [type, setType] = useState<CronBuilderType>(initial.type);
  const [minute, setMinute] = useState(initial.minute);
  const [hour, setHour] = useState(initial.hour);
  const [dayOfWeek, setDayOfWeek] = useState(initial.dayOfWeek);
  const [intervalMinutes, setIntervalMinutes] = useState(initial.intervalMinutes);
  const [customCron, setCustomCron] = useState(initial.customCron);

  useEffect(() => {
    const parsed = parseInitialCronForBuilder(initialValue);
    setType(parsed.type);
    setMinute(parsed.minute);
    setHour(parsed.hour);
    setDayOfWeek(parsed.dayOfWeek);
    setIntervalMinutes(parsed.intervalMinutes);
    setCustomCron(parsed.customCron);
  }, [initialValue]);

  const generateCron = () => {
    switch (type) {
      case 'minutes':
        return `*/${intervalMinutes} * * * *`;
      case 'hourly':
        return `${minute} * * * *`;
      case 'daily':
        return `${minute} ${hour} * * *`;
      case 'weekly':
        return `${minute} ${hour} * * ${dayOfWeek}`;
      case 'custom':
        return customCron.trim();
      default:
        return customCron.trim() || '* * * * *';
    }
  };

  const currentExpression = generateCron();
  const customValid = type !== 'custom' || isValidCronExpression(currentExpression);

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-center justify-center animate-in fade-in-25">
      <div className="bg-white rounded-lg shadow-2xl w-full max-w-md border border-slate-300 overflow-hidden">
        <div className="p-4 bg-slate-800 text-white flex justify-between items-center">
          <h3 className="font-bold">{t('small_mod.scheduler.cron_title')}</h3>
          <button title={t('tables.common.close')} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              {t('small_mod.scheduler.frequency_label')}
            </label>
            <div className="flex bg-slate-100 p-1 rounded gap-0.5">
              <button
                type="button"
                onClick={() => setType('minutes')}
                className={`flex-1 py-1 text-xs rounded ${type === 'minutes' ? 'bg-white shadow text-blue-600 font-bold' : 'text-slate-500'}`}
              >
                {t('small_mod.scheduler.freq_minutes')}
              </button>
              <button
                type="button"
                onClick={() => setType('hourly')}
                className={`flex-1 py-1 text-xs rounded ${type === 'hourly' ? 'bg-white shadow text-blue-600 font-bold' : 'text-slate-500'}`}
              >
                {t('small_mod.scheduler.freq_hourly')}
              </button>
              <button
                type="button"
                onClick={() => setType('daily')}
                className={`flex-1 py-1 text-xs rounded ${type === 'daily' ? 'bg-white shadow text-blue-600 font-bold' : 'text-slate-500'}`}
              >
                {t('small_mod.scheduler.freq_daily')}
              </button>
              <button
                type="button"
                onClick={() => setType('weekly')}
                className={`flex-1 py-1 text-xs rounded ${type === 'weekly' ? 'bg-white shadow text-blue-600 font-bold' : 'text-slate-500'}`}
              >
                {t('small_mod.scheduler.freq_weekly')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomCron(currentExpression);
                  setType('custom');
                }}
                className={`flex-1 py-1 text-xs rounded ${type === 'custom' ? 'bg-white shadow text-blue-600 font-bold' : 'text-slate-500'}`}
              >
                Cron
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border p-4 rounded text-sm">
            {type === 'minutes' && (
              <div className="flex items-center gap-2">
                <span>{t('small_mod.scheduler.every')}</span>
                <input
                  type="number"
                  min="1"
                  max="59"
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(e.target.value)}
                  className="w-16 border rounded p-1"
                />
                <span>{t('small_mod.scheduler.minutes_unit')}</span>
              </div>
            )}
            {type === 'hourly' && (
              <div className="flex items-center gap-2">
                <span>{t('small_mod.scheduler.every_hour_at')}</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minute}
                  onChange={(e) => setMinute(e.target.value)}
                  className="w-16 border rounded p-1"
                />
                <span>{t('small_mod.scheduler.minutes_past')}</span>
              </div>
            )}
            {type === 'daily' && (
              <div className="flex items-center gap-2">
                <span>{t('small_mod.scheduler.daily_at')}</span>
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={hour}
                  onChange={(e) => setHour(e.target.value)}
                  className="w-16 border rounded p-1"
                />
                <span>:</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minute}
                  onChange={(e) => setMinute(e.target.value)}
                  className="w-16 border rounded p-1"
                />
                {t('small_mod.scheduler.oclock') && <span>{t('small_mod.scheduler.oclock')}</span>}
              </div>
            )}
            {type === 'weekly' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span>{t('small_mod.scheduler.every_weekday')}</span>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(e.target.value)}
                    className="border rounded p-1"
                  >
                    <option value="1">{t('small_mod.scheduler.mon')}</option>
                    <option value="2">{t('small_mod.scheduler.tue')}</option>
                    <option value="3">{t('small_mod.scheduler.wed')}</option>
                    <option value="4">{t('small_mod.scheduler.thu')}</option>
                    <option value="5">{t('small_mod.scheduler.fri')}</option>
                    <option value="6">{t('small_mod.scheduler.sat')}</option>
                    <option value="0">{t('small_mod.scheduler.sun')}</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span>{t('small_mod.scheduler.at_time')}</span>
                  <input
                    type="number"
                    min="0"
                    max="23"
                    value={hour}
                    onChange={(e) => setHour(e.target.value)}
                    className="w-16 border rounded p-1"
                  />
                  <span>:</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={minute}
                    onChange={(e) => setMinute(e.target.value)}
                    className="w-16 border rounded p-1"
                  />
                  {t('small_mod.scheduler.oclock') && <span>{t('small_mod.scheduler.oclock')}</span>}
                </div>
              </div>
            )}
            {type === 'custom' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={customCron}
                  onChange={(e) => setCustomCron(e.target.value)}
                  className="w-full font-mono border rounded p-2 text-sm bg-white"
                  aria-label="Cron expression"
                />
                {!customValid && (
                  <p className="text-xs text-red-600">
                    Ungültiger 5-Feld-Cron-Ausdruck (Minute Stunde Tag Monat Wochentag).
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="text-center">
            <span className="text-xs text-slate-500 uppercase font-bold">
              {t('small_mod.scheduler.cron_result_label')}
            </span>
            <div className="font-mono text-lg bg-slate-100 p-2 rounded mt-1 border border-slate-300">
              {currentExpression}
            </div>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded"
          >
            {t('small_mod.scheduler.cancel_btn')}
          </button>
          <button
            type="button"
            disabled={!customValid}
            onClick={() => onSave(currentExpression)}
            className="px-4 py-2 text-sm bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 rounded flex items-center gap-2"
          >
            <Check size={16} /> {t('small_mod.scheduler.apply_btn')}
          </button>
        </div>
      </div>
    </div>
  );
};
