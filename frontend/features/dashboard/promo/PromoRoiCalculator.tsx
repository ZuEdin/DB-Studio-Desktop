import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, DollarSign, Clock, CheckCircle2, ArrowRight } from 'lucide-react';

interface PromoRoiCalculatorProps {
  onNavigate: (type: 'table_create') => void;
}

export const PromoRoiCalculator: React.FC<PromoRoiCalculatorProps> = ({ onNavigate }) => {
  const { t } = useTranslation();
  const [usersCount, setUsersCount] = useState<number>(10);
  const [appsCount, setAppsCount] = useState<number>(3);
  const [developerHourlyRate, setDeveloperHourlyRate] = useState<number>(85);

  // Calculations
  const traditionalSaasCostPerYear = usersCount * 35 * 12 + appsCount * 250 * 12; // Typical Low-Code platform pricing
  const devHoursSavedPerApp = 120; // 120 hrs saved per database app
  const devCostSavings = appsCount * devHoursSavedPerApp * developerHourlyRate;
  const totalSavingsYear1 = traditionalSaasCostPerYear + devCostSavings;

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 sm:p-10 max-w-5xl mx-auto space-y-8 shadow-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 bg-emerald-950/70 border border-emerald-800 px-3 py-1 rounded-full inline-flex items-center gap-1.5 mb-2">
            <Calculator size={12} /> {t('dashboard.promo.roi.badge')}
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-white">
            {t('dashboard.promo.roi.title')}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            {t('dashboard.promo.roi.subtitle')}
          </p>
        </div>

        <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-2xl p-4 text-center shrink-0 min-w-[200px]">
          <div className="text-[11px] text-emerald-300 font-semibold uppercase">{t('dashboard.promo.roi.savings_label')}</div>
          <div className="text-3xl font-black text-emerald-400 font-mono mt-0.5">
            {totalSavingsYear1.toLocaleString('de-DE')} €
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            {t('dashboard.promo.roi.savings_sub')}
          </div>
        </div>
      </div>

      {/* Sliders & Results Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Controls */}
        <div className="md:col-span-2 bg-slate-950/60 p-6 rounded-2xl border border-slate-800/80 space-y-5">
          <div>
            <div className="flex justify-between text-xs font-bold text-slate-300 mb-1.5">
              <span>{t('dashboard.promo.roi.users_label')}</span>
              <span className="text-indigo-400 font-mono text-sm">{t('dashboard.promo.roi.users_val', { count: usersCount })}</span>
            </div>
            <input 
              type="range" 
              min="1" 
              max="250" 
              value={usersCount}
              onChange={e => setUsersCount(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer h-2 bg-slate-800 rounded-lg"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-slate-300 mb-1.5">
              <span>{t('dashboard.promo.roi.apps_label')}</span>
              <span className="text-indigo-400 font-mono text-sm">{t('dashboard.promo.roi.apps_val', { count: appsCount })}</span>
            </div>
            <input 
              type="range" 
              min="1" 
              max="20" 
              value={appsCount}
              onChange={e => setAppsCount(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer h-2 bg-slate-800 rounded-lg"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-slate-300 mb-1.5">
              <span>{t('dashboard.promo.roi.rate_label')}</span>
              <span className="text-indigo-400 font-mono text-sm">{t('dashboard.promo.roi.rate_val', { rate: developerHourlyRate })}</span>
            </div>
            <input 
              type="range" 
              min="50" 
              max="200" 
              step="5"
              value={developerHourlyRate}
              onChange={e => setDeveloperHourlyRate(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer h-2 bg-slate-800 rounded-lg"
            />
          </div>
        </div>

        {/* Benefits Breakdown */}
        <div className="bg-slate-950/60 p-6 rounded-2xl border border-slate-800/80 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Clock size={16} className="text-indigo-400" />
              <span>{t('dashboard.promo.roi.hours_saved', { hours: appsCount * devHoursSavedPerApp })}</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {t('dashboard.promo.roi.hours_desc')}
            </p>

            <div className="pt-2 border-t border-slate-800 space-y-1.5 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-300">
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                <span>{t('dashboard.promo.roi.b1')}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                <span>{t('dashboard.promo.roi.b2')}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                <span>{t('dashboard.promo.roi.b3')}</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => onNavigate('table_create')}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {t('dashboard.promo.roi.cta_btn')} <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
