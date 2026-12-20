import React from 'react';
import { useTranslation } from 'react-i18next';
import { WordPressPluginConfig } from '../../../types/wordpress';
import { Package, Globe, Tag, User, Layers, Shield } from 'lucide-react';

interface WpPluginMetadataTabProps {
  config: WordPressPluginConfig;
  onChange: (updates: Partial<WordPressPluginConfig>) => void;
}

export const WpPluginMetadataTab: React.FC<WpPluginMetadataTabProps> = ({ config, onChange }) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="bg-slate-50 dark:bg-slate-800/60 p-4 border border-slate-200 dark:border-slate-700 rounded-lg">
        <div className="flex items-center gap-2 mb-2 text-slate-800 dark:text-slate-100 font-semibold text-sm">
          <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          {t('wordpress.metadata.header_title')}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {t('wordpress.metadata.header_desc')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.plugin_name')}
          </label>
          <input
            type="text"
            value={config.pluginName}
            onChange={(e) => onChange({ pluginName: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
            placeholder={t('wordpress.metadata.plugin_name_ph')}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.plugin_slug')}
          </label>
          <input
            type="text"
            value={config.pluginSlug}
            onChange={(e) => onChange({ pluginSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '') })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-slate-900 dark:text-slate-100"
            placeholder={t('wordpress.metadata.plugin_slug_ph')}
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.description')}
          </label>
          <textarea
            rows={2}
            value={config.description}
            onChange={(e) => onChange({ description: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
            placeholder={t('wordpress.metadata.description_ph')}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.version')}
          </label>
          <input
            type="text"
            value={config.version}
            onChange={(e) => onChange({ version: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
            placeholder="1.0.0"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.author_license')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={config.author}
              onChange={(e) => onChange({ author: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
              placeholder={t('wordpress.metadata.author_ph')}
            />
            <input
              type="text"
              value={config.license}
              onChange={(e) => onChange({ license: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
              placeholder="GPL-2.0+"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.menu_title')}
          </label>
          <input
            type="text"
            value={config.menuTitle}
            onChange={(e) => onChange({ menuTitle: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
            placeholder="DB Studio"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.dashicon')}
          </label>
          <select
            value={config.menuIcon}
            onChange={(e) => onChange({ menuIcon: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
          >
            <option value="dashicons-database">{t('wordpress.metadata.icon_db')}</option>
            <option value="dashicons-forms">{t('wordpress.metadata.icon_forms')}</option>
            <option value="dashicons-chart-bar">{t('wordpress.metadata.icon_chart')}</option>
            <option value="dashicons-layout">{t('wordpress.metadata.icon_layout')}</option>
            <option value="dashicons-admin-generic">{t('wordpress.metadata.icon_generic')}</option>
            <option value="dashicons-admin-plugins">{t('wordpress.metadata.icon_plugins')}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.table_prefix')}
          </label>
          <input
            type="text"
            value={config.tablePrefix}
            onChange={(e) => onChange({ tablePrefix: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-slate-900 dark:text-slate-100"
            placeholder="dbs_"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t('wordpress.metadata.min_req')}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={config.requiresPhp}
              onChange={(e) => onChange({ requiresPhp: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
              placeholder="PHP 7.4+"
            />
            <input
              type="text"
              value={config.requiresWp}
              onChange={(e) => onChange({ requiresWp: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 dark:text-slate-100"
              placeholder="WP 5.8+"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
