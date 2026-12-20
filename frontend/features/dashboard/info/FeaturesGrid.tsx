import React from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Sparkles, Terminal, Layout, FileSpreadsheet, Zap, Code, Users, ClipboardList, Monitor, TableProperties, FileUp, RefreshCw, Layers } from 'lucide-react';

export const FeaturesGrid: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="bg-white py-20 px-6 border-b border-slate-200" id="features-grid-container">
      <div className="max-w-6xl mx-auto">
        <div className="mb-14 max-w-3xl">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full">
            {t('dashboard.info.features.badge')}
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-950 mt-3 mb-4 tracking-tight">
            {t('dashboard.info.features.title')}
          </h2>
          <p className="text-slate-600 text-sm md:text-base leading-relaxed">
            {t('dashboard.info.features.subtitle')}
          </p>
        </div>

        <div className="space-y-12">
          
          {/* Pillar 1: Datenarchitektur & Modellierung */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start border-t border-slate-100 pt-10">
            <div className="lg:col-span-1">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <Database size={20} />
                </div>
                <h3 className="font-bold text-lg text-slate-900">{t('dashboard.info.features.p1_title')}</h3>
              </div>
              <p className="text-slate-500 text-xs md:text-sm leading-relaxed">
                {t('dashboard.info.features.p1_desc')}
              </p>
            </div>
            
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-blue-300 transition-colors" id="feat-erd">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Database size={16} className="text-blue-600" />
                  <span>{t('dashboard.info.features.f1_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f1_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-amber-300 transition-colors" id="feat-table-designer">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <TableProperties size={16} className="text-amber-600" />
                  <span>{t('dashboard.info.features.f2_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f2_desc_1')}<code className="bg-slate-200 px-1 rounded text-[10px] font-mono">[Preis]*[Menge]</code>{t('dashboard.info.features.f2_desc_2')}<code className="bg-slate-200 px-1 rounded text-[10px] font-mono">LIF-00010</code>{t('dashboard.info.features.f2_desc_3')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-indigo-300 transition-colors" id="feat-query">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Terminal size={16} className="text-indigo-600" />
                  <span>{t('dashboard.info.features.f3_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f3_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-emerald-300 transition-colors" id="feat-ai">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Sparkles size={16} className="text-emerald-600" />
                  <span>{t('dashboard.info.features.f4_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f4_desc')}
                </p>
              </div>
            </div>
          </div>

          {/* Pillar 2: UI-Builder, Formulare & Druckberichte */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start border-t border-slate-100 pt-10">
            <div className="lg:col-span-1">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Layout size={20} />
                </div>
                <h3 className="font-bold text-lg text-slate-900">{t('dashboard.info.features.p2_title')}</h3>
              </div>
              <p className="text-slate-500 text-xs md:text-sm leading-relaxed">
                {t('dashboard.info.features.p2_desc')}
              </p>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-emerald-300 transition-colors" id="feat-forms">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Layout size={16} className="text-emerald-600" />
                  <span>{t('dashboard.info.features.f5_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f5_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-purple-300 transition-colors" id="feat-reports">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <FileSpreadsheet size={16} className="text-purple-600" />
                  <span>{t('dashboard.info.features.f6_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f6_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-amber-300 transition-colors" id="feat-workflows">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Zap size={16} className="text-amber-500" />
                  <span>{t('dashboard.info.features.f7_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f7_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-blue-300 transition-colors" id="feat-excel">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <FileUp size={16} className="text-blue-600" />
                  <span>{t('dashboard.info.features.f8_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f8_desc')}
                </p>
              </div>
            </div>
          </div>

          {/* Pillar 3: Full-Stack Code-Export & Offline-Sync */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start border-t border-slate-100 pt-10">
            <div className="lg:col-span-1">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                  <Code size={20} />
                </div>
                <h3 className="font-bold text-lg text-slate-900">{t('dashboard.info.features.p3_title')}</h3>
              </div>
              <p className="text-slate-500 text-xs md:text-sm leading-relaxed">
                {t('dashboard.info.features.p3_desc')}
              </p>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-indigo-300 transition-colors" id="feat-react-angular">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Layers size={16} className="text-indigo-600" />
                  <span>{t('dashboard.info.features.f9_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f9_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-blue-300 transition-colors" id="feat-dotnet-php">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Code size={16} className="text-blue-600" />
                  <span>{t('dashboard.info.features.f10_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f10_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-emerald-300 transition-colors" id="feat-offline-sync">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <RefreshCw size={16} className="text-emerald-600" />
                  <span>{t('dashboard.info.features.f11_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f11_desc')}
                </p>
              </div>

              <div className="p-5 bg-slate-50 rounded-xl border border-slate-200/80 hover:border-purple-300 transition-colors" id="feat-desktop">
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <Monitor size={16} className="text-purple-600" />
                  <span>{t('dashboard.info.features.f12_title')}</span>
                </h4>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {t('dashboard.info.features.f12_desc')}
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
