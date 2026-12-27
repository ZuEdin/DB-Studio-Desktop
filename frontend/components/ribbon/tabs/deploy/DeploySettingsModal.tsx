import { useProjectStore } from '../../../../stores/useProjectStore';
import { typeWarnings } from '../../../../config/sqlTypes';
import { FrontendPalette } from '../../../FrontendPalette';
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { Check, Database, Settings, X } from 'lucide-react';
import { BackendConfig, DbType, FrontendFramework } from '../../../../types/index';
import { getDefaultPort } from './deployLabels';
import { DotnetSdkSelector } from './DotnetSdkSelector';

interface DeploySettingsModalProps {
  backendConfig: BackendConfig;
  setBackendConfig: (config: BackendConfig) => void;
  onClose: () => void;
  onOpenSettings: () => void;
}

export const DeploySettingsModal: React.FC<DeploySettingsModalProps> = ({
  backendConfig,
  setBackendConfig,
  onClose,
  onOpenSettings,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'backend' | 'frontend' | 'connection'>('backend');

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-[520px] max-w-full overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 rounded">
              <Settings size={16} />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                {t('dialogText.deploySettings.generatorAndBackendConfiguration')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('dialogText.deploySettings.chooseTheTargetTechnologiesAnd')}
              </p>
            </div>
          </div>
          <button
            title={t('tables.common.close')}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {(['backend', 'frontend', 'connection'] as const).map((tabKey) => (
            <button
              key={tabKey}
              className={`flex-1 py-2 text-xs font-bold cursor-pointer transition-colors ${
                activeTab === tabKey
                  ? 'border-b-2 border-blue-600 text-blue-600 dark:text-blue-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              onClick={() => setActiveTab(tabKey)}
            >
              {tabKey === 'backend' ? t('ribbonButtons.backend') : tabKey === 'frontend' ? t('ribbonButtons.frontend') : t('ribbonButtons.connectionString')}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs h-[400px]">
          {activeTab === 'backend' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{t('dialogText.deploySettings.databaseType')}</label>
                  <select
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.dbType}
                    onChange={e => {
                      const dbType = e.target.value as DbType;
                      const notes = typeWarnings(useProjectStore.getState().tables, dbType);
                      if (notes.length && !window.confirm([
                        'Datentypen vor dem Wechsel prüfen (' + notes.length + ')',
                        ...notes.slice(0,8), 'Die Felddefinitionen bleiben erhalten. Trotzdem wechseln?',
                      ].join('\n'))) return;
                      setBackendConfig({ ...backendConfig, dbType });
                    }}
                  >
                    <option value="SQL">SQL Server</option>
                    <option value="MySQL">MySQL</option>
                    <option value="SQLite">SQLite</option>
                    <option value="PostgreSQL">PostgreSQL</option>
                    <option value="NoSQL">NoSQL (Mongo)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{t('dialogText.deploySettings.backendTechnology')}</label>
                  <select
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.language}
                    onChange={(e) => {
                      const lang = e.target.value as any;
                      let newFrontend = backendConfig.frontendFramework;
                      if (lang !== 'dotnet' && ['blazor', 'mudblazor', 'maui', 'maui-native'].includes(newFrontend)) {
                        newFrontend = 'react';
                      }
                      const updatedConfig = { ...backendConfig, language: lang, frontendFramework: newFrontend };
                      if (lang === 'electron') {
                        updatedConfig.deploymentConfig = {
                          ...(backendConfig.deploymentConfig || { target: 'electron' }),
                          target: 'electron',
                        };
                      } else if (lang === 'tauri') {
                        updatedConfig.deploymentConfig = {
                          ...(backendConfig.deploymentConfig || { target: 'tauri' }),
                          target: 'tauri',
                        };
                      } else if (backendConfig.language === 'electron' || backendConfig.language === 'tauri') {
                        if (
                          backendConfig.deploymentConfig?.target === 'electron' ||
                          backendConfig.deploymentConfig?.target === 'tauri'
                        ) {
                          updatedConfig.deploymentConfig = {
                            ...backendConfig.deploymentConfig,
                            target: 'docker',
                          };
                        }
                      }
                      setBackendConfig(updatedConfig);
                    }}
                  >
                    <option value="dotnet">.NET API</option>
                    <option value="nodejs">Node.js</option>
                    <option value="python">Python</option>
                    <option value="php">PHP</option>
                    <option value="laravel">Laravel</option>
                    <option value="electron">Electron</option>
                    <option value="tauri">Tauri (Rust)</option>
                  </select>
                </div>
              </div>

              {backendConfig.language === 'dotnet' && (
                <DotnetSdkSelector
                  value={backendConfig.backendVersion}
                  onChange={(ver) => setBackendConfig({ ...backendConfig, backendVersion: ver })}
                  contextLabel=".NET SDK Version (Backend)"
                />
              )}

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
                <label className="block font-bold text-slate-700 dark:text-slate-200">
                  {t('dialogText.deploySettings.developmentProtocolsAndSwagger')}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <select
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    value={backendConfig.protocolMode || 'both'}
                    onChange={(e) => setBackendConfig({ ...backendConfig, protocolMode: e.target.value as any })}
                  >
                    <option value="both">{t('dialogText.deploySettings.offerHttpAndHttpsDefault')}</option>
                    <option value="http">{t('dialogText.deploySettings.httpOnlyEGHttp')}</option>
                    <option value="https">{t('dialogText.deploySettings.httpsOnlyEGHttps')}</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="checkbox"
                    id="useSwaggerCheckbox"
                    className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                    checked={backendConfig.useSwagger}
                    onChange={(e) => setBackendConfig({ ...backendConfig, useSwagger: e.target.checked })}
                  />
                  <label
                    htmlFor="useSwaggerCheckbox"
                    className="font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                  >
                    {t('dialogText.deploySettings.enableSwaggerOpenapiDocumentationAnd')}
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">API Port (Localhost)</label>
                  <input
                    type="number"
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.port}
                    onChange={(e) => setBackendConfig({ ...backendConfig, port: parseInt(e.target.value) || 5000 })}
                  />
                  {backendConfig.language === 'dotnet' && (
                    <span className="text-[10px] text-slate-400 mt-0.5 block">HTTPS Port: {backendConfig.port + 1}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'frontend' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">{t('dialogText.deploySettings.frontendFramework')}</label>
                  <select
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.frontendFramework}
                    onChange={(e) => {
                      const fw = e.target.value as FrontendFramework;
                      setBackendConfig({
                        ...backendConfig,
                        frontendFramework: fw,
                        frontendPort: getDefaultPort(fw),
                      });
                    }}
                  >
                    {backendConfig.language === 'dotnet' && (
                      <optgroup label=".NET Exklusive Frontends">
                        <option value="blazor">Blazor (Bootstrap 5 WASM)</option>
                        <option value="mudblazor">MudBlazor (Material Design WASM)</option>
                        <option value="maui">.NET MAUI (Blazor Hybrid)</option>
                        <option value="maui-native">.NET MAUI (XAML / Native)</option>
                      </optgroup>
                    )}
                    <optgroup label="Universelle Web-Frontends">
                      <option value="react">React</option>
                      <option value="vue">Vue.js</option>
                      <option value="angular-modern">Angular 19 (Standalone &amp; Signals)</option>
                      <option value="angular">{t('dialogText.deploySettings.angularClassicNgmodule')}</option>
                      <option value="none">{t('dialogText.deploySettings.noneApiOnly')}</option>
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Styling Framework</label>
                  <select
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.stylingFramework || 'tailwind'}
                    onChange={(e) => setBackendConfig({ ...backendConfig, stylingFramework: e.target.value as any })}
                  >
                    <option value="tailwind">Tailwind CSS</option>
                    <option value="bootstrap">Bootstrap</option>
                    <option value="none">{t('dialogText.deploySettings.noneCustom')}</option>
                  </select>
                </div>
              </div>

              {backendConfig.frontendFramework !== 'none' && (
                <div className="text-slate-700 dark:text-slate-200">
                  <FrontendPalette config={backendConfig}
                    onChange={frontendColors => setBackendConfig({ ...backendConfig, frontendColors })} />
                </div>
              )}

              {backendConfig.language === 'dotnet' &&
                ['blazor', 'mudblazor', 'maui', 'maui-native'].includes(backendConfig.frontendFramework) && (
                  <DotnetSdkSelector
                    value={backendConfig.backendVersion}
                    onChange={(ver) => setBackendConfig({ ...backendConfig, backendVersion: ver })}
                    contextLabel=".NET SDK Version (Frontend: Blazor / MAUI)"
                  />
                )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Frontend Port (Localhost)
                  </label>
                  <input
                    type="number"
                    className="w-full border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    value={backendConfig.frontendPort || 3000}
                    onChange={(e) =>
                      setBackendConfig({ ...backendConfig, frontendPort: parseInt(e.target.value) || 3000 })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'connection' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-4">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                  {t('dialogText.deploySettings.connectionString')}
                </h4>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mb-3">
                  {t('dialogText.deploySettings.enterTheDatabaseConnectionString')}
                </p>

                <textarea
                  className="w-full border border-slate-300 dark:border-slate-700 rounded-lg p-3 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-mono text-xs focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  rows={4}
                  placeholder="Server=localhost;Database=my_db;User Id=root;Password=***;"
                  value={backendConfig.dbConnection || ''}
                  onChange={(e) => setBackendConfig({ ...backendConfig, dbConnection: e.target.value })}
                />

                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-bold flex items-center gap-1 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 px-3 py-1.5 rounded transition-colors cursor-pointer"
                  >
                    <Database size={12} />
                    {t('ribbonButtons.openAdvancedWizard')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="bg-slate-800 hover:bg-slate-900 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Check size={14} /> {t('relationships.enums.save_close')}
          </button>
        </div>
      </div>
    </div>
  );
};
