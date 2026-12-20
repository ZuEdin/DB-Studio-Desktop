import React from 'react';
import { useTranslation } from 'react-i18next';
import { NextcloudAppConfig } from '../../../types/nextcloud';
import { Layout, Palette, Code, CheckCircle } from 'lucide-react';

interface NcFrontendTabProps {
  config: NextcloudAppConfig;
  onChange: (updates: Partial<NextcloudAppConfig>) => void;
}

export const NcFrontendTab: React.FC<NcFrontendTabProps> = ({ config, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/40 rounded-xl p-4 text-xs text-indigo-900 dark:text-indigo-200">
        <h4 className="font-bold text-sm mb-1 flex items-center gap-1.5">
          <span>🎨</span> {t('nextcloud.frontend.banner_title')}
        </h4>
        <p className="opacity-90">
          {t('nextcloud.frontend.banner_desc')}
        </p>
      </div>

      <div className="space-y-4">
        <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enableVueFrontend}
            onChange={e => onChange({ enableVueFrontend: e.target.checked })}
            className="mt-1 rounded text-indigo-600 focus:ring-indigo-500"
          />
          <div className="text-xs">
            <div className="font-bold text-slate-800 dark:text-slate-200 text-sm">{t('nextcloud.frontend.vue_spa_title')}</div>
            <div className="text-slate-500 mt-1">
              {t('nextcloud.frontend.vue_spa_desc')}
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
          <input
            type="checkbox"
            checked={config.enableNavigationMenu}
            onChange={e => onChange({ enableNavigationMenu: e.target.checked })}
            className="mt-1 rounded text-indigo-600 focus:ring-indigo-500"
          />
          <div className="text-xs">
            <div className="font-bold text-slate-800 dark:text-slate-200 text-sm">{t('nextcloud.frontend.nav_menu_title')}</div>
            <div className="text-slate-500 mt-1">
              {t('nextcloud.frontend.nav_menu_desc')}
            </div>
          </div>
        </label>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900/60">
        <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">{t('nextcloud.frontend.libs_title')}</h5>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2 p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <CheckCircle size={14} className="text-emerald-500" />
            <span className="font-mono text-[11px]">@nextcloud/vue</span>
          </div>
          <div className="flex items-center gap-2 p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <CheckCircle size={14} className="text-emerald-500" />
            <span className="font-mono text-[11px]">{t('nextcloud.frontend.lib_axios')}</span>
          </div>
          <div className="flex items-center gap-2 p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <CheckCircle size={14} className="text-emerald-500" />
            <span className="font-mono text-[11px]">{t('nextcloud.frontend.lib_router')}</span>
          </div>
          <div className="flex items-center gap-2 p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <CheckCircle size={14} className="text-emerald-500" />
            <span className="font-mono text-[11px]">{t('nextcloud.frontend.lib_vue3')}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
