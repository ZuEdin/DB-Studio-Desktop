import React from 'react';
import { useTranslation } from 'react-i18next';
import { Monitor, Terminal, Cpu } from 'lucide-react';

export const DesktopBuildsSection: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="bg-slate-50 py-16 px-6 border-b border-slate-200" id="desktop-builds-section">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded">
            {t('dashboard.info.desktop.badge')}
          </span>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 mt-3">
            {t('dashboard.info.desktop.title')}
          </h2>
          <p className="text-slate-600 text-sm max-w-2xl mx-auto mt-3">
            {t('dashboard.info.desktop.subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Electron Builder */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between" id="electron-card">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Monitor size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">{t('dashboard.info.desktop.el_title')}</h3>
                  <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">{t('dashboard.info.desktop.el_sub')}</p>
                </div>
              </div>
              <p className="text-slate-600 text-xs leading-relaxed mb-4">
                {t('dashboard.info.desktop.el_desc')}
              </p>
              <ul className="space-y-2 text-xs text-slate-500 mb-6">
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.el_b1')}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.el_b2')}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-indigo-600 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.el_b3')}</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>{t('dashboard.info.desktop.el_size')}</span>
              <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono text-[10px] font-bold">{t('dashboard.info.desktop.el_tag')}</span>
            </div>
          </div>

          {/* Tauri & Rust */}
          <div className="bg-slate-900 text-white p-6 rounded-xl border border-slate-800 shadow-sm flex flex-col justify-between" id="tauri-card">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-amber-500/10 text-amber-400 rounded-lg border border-amber-500/20">
                  <Terminal size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">{t('dashboard.info.desktop.ta_title')}</h3>
                  <p className="text-[10px] text-amber-300 font-semibold uppercase tracking-wider">{t('dashboard.info.desktop.ta_sub')}</p>
                </div>
              </div>
              <p className="text-slate-300 text-xs leading-relaxed mb-4">
                {t('dashboard.info.desktop.ta_desc')}
              </p>
              <ul className="space-y-2 text-xs text-slate-400 mb-6">
                <li className="flex items-center gap-2">
                  <span className="text-amber-400 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.ta_b1')}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-amber-400 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.ta_b2')}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-amber-400 font-bold">✓</span>
                  <span>{t('dashboard.info.desktop.ta_b3')}</span>
                </li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>{t('dashboard.info.desktop.ta_size')}</span>
              <span className="bg-amber-500/10 text-amber-300 px-2 py-0.5 rounded font-mono text-[10px] font-bold">{t('dashboard.info.desktop.ta_tag')}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
