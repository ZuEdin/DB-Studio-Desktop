import React from 'react';
import { useTranslation } from 'react-i18next';
import { Settings } from 'lucide-react';
import { BackendConfig } from '../../../../types/index';
import {
  getBackendLabel,
  getBackendShortLabel,
  getDbLabel,
  getDbShortLabel,
  getFrontendFullLabel,
  getFrontendShortLabel,
  getProtocolLabel,
} from './deployLabels';

interface ActiveConfigCardProps {
  backendConfig: BackendConfig;
  onOpenSettingsModal: () => void;
}

export const ActiveConfigCard: React.FC<ActiveConfigCardProps> = ({
  backendConfig,
  onOpenSettingsModal,
}) => {
  const { t } = useTranslation();
  return (
    <div className="relative flex flex-col justify-between h-[88px] w-[270px] shrink-0 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-extrabold uppercase tracking-wider truncate">
            {t('deploy_ribbon.active_config')}
          </span>
        </div>
        <button
          onClick={onOpenSettingsModal}
          className="text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 p-0.5 rounded transition-colors cursor-pointer"
          title={t('deploy_ribbon.adjust_settings')}
        >
          <Settings size={12} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs py-0.5">
        <div className="flex items-center gap-1 min-w-0" title={`Datenbank: ${getDbLabel(backendConfig.dbType)}`}>
          <span className="text-[10px] text-slate-400 font-semibold shrink-0">DB:</span>
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate text-[11px]">
            {getDbShortLabel(backendConfig.dbType)}
          </span>
        </div>
        <div
          className="flex items-center gap-1 min-w-0"
          title={`Backend API: ${getBackendLabel(backendConfig.language)} ${
            backendConfig.language === 'dotnet' ? backendConfig.backendVersion || '10.0' : ''
          }`}
        >
          <span className="text-[10px] text-slate-400 font-semibold shrink-0">API:</span>
          <span className="font-bold text-blue-600 dark:text-blue-400 truncate text-[11px]">
            {getBackendShortLabel(backendConfig.language, backendConfig.backendVersion)}
          </span>
        </div>
        <div
          className="flex items-center gap-1 min-w-0"
          title={`Frontend: ${getFrontendFullLabel(backendConfig.frontendFramework, backendConfig.stylingFramework)}`}
        >
          <span className="text-[10px] text-slate-400 font-semibold shrink-0">Web:</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400 truncate text-[11px]">
            {getFrontendShortLabel(backendConfig.frontendFramework)}
          </span>
        </div>
        <div
          className="flex items-center gap-1 min-w-0"
          title={`Port: ${backendConfig.port}${backendConfig.language === 'dotnet' ? ` / ${backendConfig.port + 1}` : ''}`}
        >
          <span className="text-[10px] text-slate-400 font-semibold shrink-0">Port:</span>
          <span className="font-mono text-slate-600 dark:text-slate-300 truncate text-[11px]">
            {backendConfig.port}
            {backendConfig.language === 'dotnet' ? `/${backendConfig.port + 1}` : ''}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800/80 overflow-hidden">
        <span className="text-[9px] leading-tight bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 rounded font-bold shrink-0 whitespace-nowrap">
          {getProtocolLabel(backendConfig.protocolMode)}
        </span>
        {backendConfig.useSwagger && (
          <span className="text-[9px] leading-tight bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded font-bold shrink-0 whitespace-nowrap">
            Swagger
          </span>
        )}
        <span
          className="text-[9px] leading-tight bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded font-medium ml-auto shrink-0 whitespace-nowrap truncate"
          title={`Styling: ${backendConfig.stylingFramework || 'tailwind'}`}
        >
          {backendConfig.stylingFramework || 'tailwind'}
        </span>
      </div>
    </div>
  );
};
