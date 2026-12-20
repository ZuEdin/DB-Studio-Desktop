import React from 'react';
import { useTranslation } from 'react-i18next';
import { NextcloudAppConfig } from '../../../types/nextcloud';

interface NcMetadataTabProps {
  config: NextcloudAppConfig;
  onChange: (updates: Partial<NextcloudAppConfig>) => void;
}

export const NcMetadataTab: React.FC<NcMetadataTabProps> = ({ config, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 rounded-xl p-4 text-xs text-blue-900 dark:text-blue-200">
        <h4 className="font-bold text-sm mb-1 flex items-center gap-1.5">
          <span>☁️</span> {t('nextcloud.metadata.banner_title')}
        </h4>
        <p className="opacity-90">
          {t('nextcloud.metadata.banner_desc')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.app_id')}
          </label>
          <input
            type="text"
            value={config.appId}
            onChange={e => onChange({ appId: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder={t('nextcloud.metadata.app_id_ph')}
          />
          <p className="text-[10px] text-slate-500 mt-1">{t('nextcloud.metadata.app_id_hint')}</p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.app_name')}
          </label>
          <input
            type="text"
            value={config.appName}
            onChange={e => onChange({ appName: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder={t('nextcloud.metadata.app_name_ph')}
          />
          <p className="text-[10px] text-slate-500 mt-1">{t('nextcloud.metadata.app_name_hint')}</p>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.description')}
          </label>
          <textarea
            rows={2}
            value={config.description}
            onChange={e => onChange({ description: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder={t('nextcloud.metadata.description_ph')}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.version')}
          </label>
          <input
            type="text"
            value={config.version}
            onChange={e => onChange({ version: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="1.0.0"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.license')}
          </label>
          <select
            value={config.license}
            onChange={e => onChange({ license: e.target.value as any })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <option value="AGPL-3.0-or-later">{t('nextcloud.metadata.lic_agpl')}</option>
            <option value="GPL-3.0-or-later">{t('nextcloud.metadata.lic_gpl')}</option>
            <option value="MIT">{t('nextcloud.metadata.lic_mit')}</option>
            <option value="Apache-2.0">{t('nextcloud.metadata.lic_apache')}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.author')}
          </label>
          <input
            type="text"
            value={config.author}
            onChange={e => onChange({ author: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="DB Studio Pro"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.author_email')}
          </label>
          <input
            type="email"
            value={config.authorEmail || ''}
            onChange={e => onChange({ authorEmail: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder={t('nextcloud.metadata.author_email_ph')}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.min_nc')}
          </label>
          <input
            type="text"
            value={config.minNextcloudVersion}
            onChange={e => onChange({ minNextcloudVersion: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="27"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.max_nc')}
          </label>
          <input
            type="text"
            value={config.maxNextcloudVersion}
            onChange={e => onChange({ maxNextcloudVersion: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="31"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.category')}
          </label>
          <select
            value={config.category}
            onChange={e => onChange({ category: e.target.value as any })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <option value="organization">{t('nextcloud.metadata.cat_org')}</option>
            <option value="tools">{t('nextcloud.metadata.cat_tools')}</option>
            <option value="office">{t('nextcloud.metadata.cat_office')}</option>
            <option value="multimedia">{t('nextcloud.metadata.cat_media')}</option>
            <option value="custom">{t('nextcloud.metadata.cat_custom')}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('nextcloud.metadata.table_prefix')}
          </label>
          <input
            type="text"
            value={config.tablePrefix}
            onChange={e => onChange({ tablePrefix: e.target.value })}
            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="dbs_"
          />
          <p className="text-[10px] text-slate-500 mt-1">{t('nextcloud.metadata.table_prefix_hint')}</p>
        </div>
      </div>
    </div>
  );
};
