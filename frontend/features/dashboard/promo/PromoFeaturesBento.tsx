import React from 'react';
import { useTranslation } from 'react-i18next';
import { Database, Layout, Cpu, FileCheck, Layers, ChevronRight, HardDrive, RefreshCw, Sparkles, FileSpreadsheet } from 'lucide-react';

interface PromoFeaturesBentoProps {
  onNavigate: (type: 'table_create' | 'query_designer' | 'create_report' | 'create_form' | 'table_data', id?: string) => void;
}

export const PromoFeaturesBento: React.FC<PromoFeaturesBentoProps> = ({ onNavigate }) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-950 border border-indigo-500/30 rounded-full text-xs text-indigo-300 font-semibold">
          <Sparkles size={12} className="text-indigo-400" />
          <span>{t('dashboard.promo.bento.badge')}</span>
        </div>
        <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          {t('dashboard.promo.bento.title')}
        </h3>
        <p className="text-xs sm:text-sm text-slate-400 max-w-2xl mx-auto leading-relaxed">
          {t('dashboard.promo.bento.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Card 1: Schema Builder */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-amber-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl w-fit text-amber-400">
              <Database size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-amber-400 transition-colors">
              {t('dashboard.promo.bento.c1_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c1_desc')}
            </p>
          </div>
          <button 
            onClick={() => onNavigate('table_create')} 
            className="text-xs text-slate-300 hover:text-white font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900 cursor-pointer"
          >
            {t('dashboard.promo.bento.c1_btn')} <ChevronRight size={14} />
          </button>
        </div>

        {/* Card 2: Access Binary Migration */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-emerald-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-xl w-fit text-emerald-400">
              <FileSpreadsheet size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-emerald-400 transition-colors">
              {t('dashboard.promo.bento.c2_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c2_desc_1')}<code className="text-emerald-300 font-mono">.mdb</code>{t('dashboard.promo.bento.c2_desc_2')}<code className="text-emerald-300 font-mono">.accdb</code>{t('dashboard.promo.bento.c2_desc_3')}
            </p>
          </div>
          <button 
            onClick={() => onNavigate('table_create')} 
            className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900 cursor-pointer"
          >
            {t('dashboard.promo.bento.c2_btn')} <ChevronRight size={14} />
          </button>
        </div>

        {/* Card 3: Form Designer */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-indigo-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-indigo-500/10 border border-indigo-500/20 p-2.5 rounded-xl w-fit text-indigo-400">
              <Layout size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-indigo-400 transition-colors">
              {t('dashboard.promo.bento.c3_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c3_desc')}
            </p>
          </div>
          <button 
            onClick={() => onNavigate('create_form')} 
            className="text-xs text-slate-300 hover:text-white font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900 cursor-pointer"
          >
            {t('dashboard.promo.bento.c3_btn')} <ChevronRight size={14} />
          </button>
        </div>

        {/* Card 4: Query & Filter Engine */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-sky-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-sky-500/10 border border-sky-500/20 p-2.5 rounded-xl w-fit text-sky-400">
              <Cpu size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-sky-400 transition-colors">
              {t('dashboard.promo.bento.c4_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c4_desc')}
            </p>
          </div>
          <button 
            onClick={() => onNavigate('query_designer')} 
            className="text-xs text-slate-300 hover:text-white font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900 cursor-pointer"
          >
            {t('dashboard.promo.bento.c4_btn')} <ChevronRight size={14} />
          </button>
        </div>

        {/* Card 5: DACH E-Invoicing */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-rose-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl w-fit text-rose-400">
              <FileCheck size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-rose-400 transition-colors">
              {t('dashboard.promo.bento.c5_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c5_desc')}
            </p>
          </div>
          <button 
            onClick={() => onNavigate('create_report')} 
            className="text-xs text-slate-300 hover:text-white font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900 cursor-pointer"
          >
            {t('dashboard.promo.bento.c5_btn')} <ChevronRight size={14} />
          </button>
        </div>

        {/* Card 6: Multi-DB & Full Code Export */}
        <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between hover:border-purple-500/50 transition-all group shadow-sm">
          <div className="space-y-3">
            <div className="bg-purple-500/10 border border-purple-500/20 p-2.5 rounded-xl w-fit text-purple-400">
              <Layers size={22} />
            </div>
            <h4 className="font-extrabold text-white text-base group-hover:text-purple-400 transition-colors">
              {t('dashboard.promo.bento.c6_title')}
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('dashboard.promo.bento.c6_desc')}
            </p>
          </div>
          <div className="text-xs text-purple-300 font-bold flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-900">
            <RefreshCw size={12} className="animate-spin" /> {t('dashboard.promo.bento.c6_tag')}
          </div>
        </div>
      </div>
    </div>
  );
};
