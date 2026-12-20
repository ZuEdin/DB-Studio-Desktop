import React from 'react';
import { useTranslation } from 'react-i18next';
import { NextcloudAppConfig } from '../../../types/nextcloud';
import { Shield, Server, Database, RefreshCw, Cpu, Activity } from 'lucide-react';

interface NcArchitectureTabProps {
  config: NextcloudAppConfig;
  onChange: (updates: Partial<NextcloudAppConfig>) => void;
}

export const NcArchitectureTab: React.FC<NcArchitectureTabProps> = ({ config, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* REST API & DI Features */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/60">
          <div className="flex items-center gap-2 mb-3">
            <Server size={18} className="text-blue-600" />
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {t('nextcloud.architecture.rest_title')}
            </h4>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableRestApi}
                onChange={e => onChange({ enableRestApi: e.target.checked })}
                className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t('nextcloud.architecture.rest_enable')}</div>
                <div className="text-[11px] text-slate-500">{t('nextcloud.architecture.rest_enable_desc')}</div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enablePublicNoCSRF}
                onChange={e => onChange({ enablePublicNoCSRF: e.target.checked })}
                className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t('nextcloud.architecture.rest_nocsrf')}</div>
                <div className="text-[11px] text-slate-500">{t('nextcloud.architecture.rest_nocsrf_desc')}</div>
              </div>
            </label>
          </div>
        </div>

        {/* Database & Multi-Backend */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/60">
          <div className="flex items-center gap-2 mb-3">
            <Database size={18} className="text-emerald-600" />
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {t('nextcloud.architecture.db_title')}
            </h4>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableMigrations}
                onChange={e => onChange({ enableMigrations: e.target.checked })}
                className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t('nextcloud.architecture.db_migrations')}</div>
                <div className="text-[11px] text-slate-500">{t('nextcloud.architecture.db_migrations_desc')}</div>
              </div>
            </label>

            <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-lg text-xs border border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('nextcloud.architecture.db_engines')}</div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-[10px] font-semibold">MySQL / MariaDB</span>
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 text-[10px] font-semibold">PostgreSQL</span>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-semibold">SQLite 3</span>
              </div>
            </div>
          </div>
        </div>

        {/* Background Jobs & Hooks */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/60">
          <div className="flex items-center gap-2 mb-3">
            <RefreshCw size={18} className="text-indigo-600" />
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {t('nextcloud.architecture.cron_title')}
            </h4>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableCronBackgroundJobs}
                onChange={e => onChange({ enableCronBackgroundJobs: e.target.checked })}
                className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t('nextcloud.architecture.cron_enable')}</div>
                <div className="text-[11px] text-slate-500">{t('nextcloud.architecture.cron_enable_desc')}</div>
              </div>
            </label>
          </div>
        </div>

        {/* Activity & Stream */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900/60">
          <div className="flex items-center gap-2 mb-3">
            <Activity size={18} className="text-amber-600" />
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {t('nextcloud.architecture.activity_title')}
            </h4>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableActivityStream}
                onChange={e => onChange({ enableActivityStream: e.target.checked })}
                className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t('nextcloud.architecture.activity_enable')}</div>
                <div className="text-[11px] text-slate-500">{t('nextcloud.architecture.activity_enable_desc')}</div>
              </div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
