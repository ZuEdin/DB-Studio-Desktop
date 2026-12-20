import React from 'react';
import { useTranslation } from 'react-i18next';
import { Rocket, Code, Sparkles, Database, Layers, CheckCircle2, ArrowRight } from 'lucide-react';

interface HeroSectionProps {
  onNavigate: (view: string) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onNavigate }) => {
  const { t } = useTranslation();
  return (
    <div className="bg-slate-950 text-white pt-16 pb-20 px-6 relative overflow-hidden border-b border-slate-800" id="hero-section">
      {/* Background Graphic */}
      <div className="absolute top-0 right-0 opacity-5 pointer-events-none transform translate-x-1/4 -translate-y-1/4">
        <Database size={600} className="text-blue-200" />
      </div>

      <div className="max-w-6xl mx-auto relative z-10">
        
        {/* Top Badges */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-full text-xs font-bold">
            <Sparkles size={12} className="animate-pulse text-amber-400" />
            <span>{t('dashboard.info.hero.badge_access')}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-500/10 border border-blue-500/30 text-blue-300 rounded-full text-xs font-bold">
            <Layers size={12} className="text-blue-400" />
            <span>{t('dashboard.info.hero.badge_stack')}</span>
          </div>
        </div>

        {/* Main Headline */}
        <h1 className="text-3xl md:text-5xl lg:text-6xl font-black mb-5 tracking-tight leading-tight max-w-4xl text-white">
          {t('dashboard.info.hero.headline_1')} <br />
          <span className="text-blue-400">
            {t('dashboard.info.hero.headline_2')}
          </span>
        </h1>
        
        {/* Subtitle */}
        <p className="text-base md:text-lg text-slate-300 max-w-3xl mb-8 leading-relaxed font-normal">
          <strong>{t('dashboard.info.hero.subtitle_prefix')}</strong>{t('dashboard.info.hero.subtitle_1')}<strong>{t('dashboard.info.hero.subtitle_bold')}</strong>.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 mb-10">
          <button
            onClick={() => onNavigate('create_table')}
            className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-sm shadow-lg shadow-blue-900/30 hover:scale-[1.02]"
            id="btn-start-designer"
          >
            <Rocket size={17} />
            <span>{t('dashboard.info.hero.btn_start')}</span>
          </button>
          
          <button
            onClick={() => onNavigate('backend_generate')}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white px-6 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all text-sm hover:scale-[1.02]"
            id="btn-open-blueprints"
          >
            <Code size={17} className="text-indigo-400" />
            <span>{t('dashboard.info.hero.btn_blueprints')}</span>
          </button>
        </div>

        {/* Trust & Feature Checklist */}
        <div className="pt-6 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{t('dashboard.info.hero.trust_1')}</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{t('dashboard.info.hero.trust_2')}</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{t('dashboard.info.hero.trust_3')}</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
            <span>{t('dashboard.info.hero.trust_4')}</span>
          </div>
        </div>

      </div>
    </div>
  );
};
