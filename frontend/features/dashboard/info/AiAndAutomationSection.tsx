import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, Zap, Play, Check, ArrowRight } from 'lucide-react';

export const AiAndAutomationSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="bg-white py-16 px-6 border-b border-slate-200" id="ai-automation-section">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          
          {/* AI Schema Copilot */}
          <div className="space-y-6" id="ai-copilot-block">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-amber-50 text-amber-800 rounded text-xs font-bold uppercase tracking-wider">
              <Sparkles size={12} className="text-amber-500" />
              <span>{t('dashboard.info.ai.ai_badge')}</span>
            </div>
            
            <h3 className="text-2xl font-bold text-slate-900 leading-tight">
              {t('dashboard.info.ai.ai_title')}
            </h3>
            
            <p className="text-slate-600 text-sm leading-relaxed">
              {t('dashboard.info.ai.ai_desc')}
            </p>

            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="mt-1 bg-amber-100 text-amber-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.ai_p1_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.ai_p1_desc')}</p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <div className="mt-1 bg-amber-100 text-amber-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.ai_p2_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.ai_p2_desc')}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-1 bg-amber-100 text-amber-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.ai_p3_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.ai_p3_desc')}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Macro Engine */}
          <div className="space-y-6" id="macro-engine-block">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-blue-50 text-blue-800 rounded text-xs font-bold uppercase tracking-wider">
              <Zap size={12} className="text-blue-500" />
              <span>{t('dashboard.info.ai.macro_badge')}</span>
            </div>
            
            <h3 className="text-2xl font-bold text-slate-900 leading-tight">
              {t('dashboard.info.ai.macro_title')}
            </h3>
            
            <p className="text-slate-600 text-sm leading-relaxed">
              {t('dashboard.info.ai.macro_desc')}
            </p>

            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="mt-1 bg-blue-100 text-blue-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.macro_p1_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.macro_p1_desc')}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-1 bg-blue-100 text-blue-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.macro_p2_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.macro_p2_desc')}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="mt-1 bg-blue-100 text-blue-700 p-1 rounded-full">
                  <Check size={12} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">{t('dashboard.info.ai.macro_p3_title')}</h4>
                  <p className="text-xs text-slate-500">{t('dashboard.info.ai.macro_p3_desc')}</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
