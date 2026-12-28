import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CloudLightning,
  FolderOpen,
  GitCommit,
  Laptop,
  Layers,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  Settings,
  Terminal,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { RibbonGroup } from '../../RibbonGroup';
import { RibbonDropdownButton } from '../../RibbonDropdownButton';
import { isTauriRuntime } from '../../../../services/tauriIpc';
import { BackendConfig } from '../../../../types/index';
import { getBackendShortLabel, getDbShortLabel, getFrontendShortLabel } from './deployLabels';

interface CloudBridgeGroupsProps {
  onAction: (action: string) => void;
  backendConfig?: BackendConfig;
  isBridgeOnline: boolean;
  isRelayBridge: boolean;
  bridgeLabelText: string;
}

export const CloudBridgeGroups: React.FC<CloudBridgeGroupsProps> = ({
  onAction,
  backendConfig,
  isBridgeOnline,
  isRelayBridge,
  bridgeLabelText,
}) => {
  const { t } = useTranslation();
  return (
    <>
      <RibbonGroup label={t('deploy_ribbon.group_cloud_devops')}>
        <RibbonDropdownButton
          icon={<UploadCloud className="text-indigo-600" />}
          label={t('deploy_ribbon.group_cloud_devops')}
          menuHeader={t('deploy_ribbon.menu_cloud_devops')}
          onMainClick={() => onAction('open_docker_deployer')}
          size="large"
          items={[
            {
              id: 'docker_compose_deployer',
              label: t('catalog.docker_compose_deployer_label'),
              description: t('catalog.docker_compose_deployer_description'),
              icon: <Layers size={14} className="text-cyan-600" />,
              onClick: () => onAction('open_docker_deployer'),
              badge: t('catalog.docker_compose_deployer_badge'),
              badgeColor: 'teal',
            },
            {
              id: 'cicd_pipeline_generator',
              label: t('catalog.cicd_pipeline_generator_label'),
              description: t('catalog.cicd_pipeline_generator_description'),
              icon: <GitCommit size={14} className="text-blue-600" />,
              onClick: () => onAction('open_cicd_pipeline'),
              badge: t('catalog.cicd_pipeline_generator_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'automation_n8n_zapier',
              label: t('catalog.automation_n8n_zapier_label'),
              description: t('catalog.automation_n8n_zapier_description'),
              icon: <CloudLightning size={14} className="text-orange-600" />,
              onClick: () => onAction('open_automation_modal'),
              badge: t('catalog.automation_n8n_zapier_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'webhook_ingestion_hub',
              label: t('catalog.webhook_ingestion_hub_label'),
              description: t('catalog.webhook_ingestion_hub_description'),
              icon: <Radio size={14} className="text-cyan-600" />,
              onClick: () => onAction('open_webhook_hub'),
              badge: t('catalog.webhook_ingestion_hub_badge'),
              badgeColor: 'teal',
            },
            {
              id: 'cloud_deploy',
              label: t('catalog.cloud_deploy_label'),
              description: t('catalog.cloud_deploy_description'),
              icon: <UploadCloud size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_deployment_modal'),
              badge: t('catalog.cloud_deploy_badge'),
              badgeColor: 'indigo',
            },
            {
              id: 'self_host',
              label: t('catalog.self_host_label'),
              description: t('catalog.self_host_description'),
              icon: <Server size={14} className="text-emerald-600" />,
              onClick: () => onAction('dbstudio_backend'),
              badge: t('catalog.self_host_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'multi_db_sync',
              label: t('catalog.multi_db_sync_label'),
              description: t('catalog.multi_db_sync_description'),
              icon: <RefreshCw size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_sync_matrix'),
              badge: t('catalog.multi_db_sync_badge'),
              badgeColor: 'indigo',
            },
            {
              id: 'offline_sync',
              label: t('catalog.offline_sync_label'),
              description: t('catalog.offline_sync_description'),
              icon: <RefreshCw size={14} className="text-teal-600" />,
              onClick: () => onAction('open_offline_sync'),
              badge: t('catalog.offline_sync_badge'),
              badgeColor: 'teal',
            },
            {
              id: 'environments',
              label: t('catalog.environments_label'),
              description: t('catalog.environments_description'),
              icon: <Server size={14} className="text-blue-600" />,
              onClick: () => onAction('open_envs'),
              badge: t('catalog.environments_badge'),
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_local_exec')}>
        {(() => {
          const isTauri = isTauriRuntime();
          const effectiveOnline = isTauri || isBridgeOnline;
          const apiLabel = backendConfig ? getBackendShortLabel(backendConfig.language, backendConfig.backendVersion) : '';
          const dbLabel = backendConfig ? getDbShortLabel(backendConfig.dbType) : '';
          const fwLabel =
            backendConfig?.frontendFramework && backendConfig.frontendFramework !== 'none'
              ? getFrontendShortLabel(backendConfig.frontendFramework)
              : '';
          const stackSummary = apiLabel
            ? (fwLabel ? `${apiLabel} + ${fwLabel}` : `${apiLabel} (${dbLabel})`)
            : t('catalog.tauriDesktop');
          const menuStackHeader = apiLabel ? `${stackSummary} · ${dbLabel}` : t('catalog.tauri');
          const effectiveSublabel = isTauri
            ? stackSummary
            : isBridgeOnline
              ? `${t('catalog.online')} (${bridgeLabelText})`
              : `${t('catalog.offline')} (${bridgeLabelText})`;
          return (
            <RibbonDropdownButton
              icon={<Laptop className={effectiveOnline ? 'text-emerald-600' : 'text-slate-400'} />}
              label={t('deploy_ribbon.local_runner')}
              sublabel={effectiveSublabel}
              menuHeader={isTauri ? menuStackHeader : isRelayBridge ? t('catalog.relay') : t('catalog.bridge', { bridge: bridgeLabelText })}
              onMainClick={() => onAction('deploy_to_bridge')}
              size="large"
              className={effectiveOnline ? 'ring-2 ring-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20' : ''}
              items={[
                {
                  id: 'bridge_run',
                  label: isTauri && apiLabel ? `${stackSummary} (${t('catalog.bridge_run_label')})` : t('catalog.bridge_run_label'),
                  description: isTauri
                    ? backendConfig?.localDeployDir
                      ? `${stackSummary} → ${backendConfig.localDeployDir}`
                      : apiLabel
                        ? `${stackSummary} · ${t('catalog.runLocal')}`
                        : t('catalog.runTauri')
                    : t('catalog.runLocal'),
                  icon: <Laptop size={14} className="text-emerald-600" />,
                  onClick: () => onAction('deploy_to_bridge'),
                  badge: effectiveOnline ? (isTauri ? 'F5' : t('catalog.online')) : t('catalog.offline'),
                  badgeColor: effectiveOnline ? 'emerald' : 'rose',
                },
                ...(isTauri
                  ? [
                      {
                        id: 'deploy_to_bridge_clean',
                        label: t('catalog.deploy_to_bridge_clean_label'),
                        description: t('catalog.deploy_to_bridge_clean_description'),
                        icon: <RotateCcw size={14} className="text-sky-500" />,
                        onClick: () => onAction('deploy_to_bridge_clean'),
                        badge: t('catalog.deploy_to_bridge_clean_badge'),
                        badgeColor: 'blue' as const,
                      },
                      {
                        id: 'clean_local_deploy_dir',
                        label: t('catalog.clean_local_deploy_dir_label'),
                        description: t('catalog.clean_local_deploy_dir_description'),
                        icon: <Trash2 size={14} className="text-rose-500" />,
                        onClick: () => onAction('clean_local_deploy_dir'),
                        badge: t('catalog.clean_local_deploy_dir_badge'),
                        badgeColor: 'rose' as const,
                      },
                      {
                        id: 'choose_local_deploy_dir',
                        label: t('catalog.choose_local_deploy_dir_label'),
                        description: t('catalog.choose_local_deploy_dir_description'),
                        icon: <FolderOpen size={14} className="text-amber-500" />,
                        onClick: () => onAction('choose_local_deploy_dir'),
                        badge: t('catalog.choose_local_deploy_dir_badge'),
                        badgeColor: 'amber' as const,
                      },
                      {
                        id: 'open_version_control',
                        label: t('catalog.open_version_control_label'),
                        description: t('catalog.open_version_control_description'),
                        icon: <GitCommit size={14} className="text-emerald-500" />,
                        onClick: () => onAction('open_version_control'),
                        badge: t('catalog.open_version_control_badge'),
                        badgeColor: 'emerald' as const,
                      },
                      {
                        id: 'reveal_deploy_dir',
                        label: t('catalog.reveal_deploy_dir_label'),
                        description: t('catalog.reveal_deploy_dir_description'),
                        icon: <FolderOpen size={14} className="text-indigo-400" />,
                        onClick: () => onAction('reveal_deploy_dir'),
                        badge: t('catalog.reveal_deploy_dir_badge'),
                        badgeColor: 'indigo' as const,
                      },
                    ]
                  : []),
                {
                  id: 'bridge_terminal',
                  label: t('catalog.bridge_terminal_label'),
                  description: t('catalog.bridge_terminal_description'),
                  icon: <Terminal size={14} className="text-indigo-600" />,
                  onClick: () => onAction('open_bridge_runner'),
                  badge: t('catalog.bridge_terminal_badge'),
                  badgeColor: 'indigo',
                },
                {
                  id: 'bridge_store',
                  label: t('catalog.bridge_store_label'),
                  description: t('catalog.bridge_store_description'),
                  icon: <Layers size={14} className="text-emerald-600" />,
                  onClick: () => onAction('open_bridge_options'),
                  badge: t('catalog.bridge_store_badge'),
                  badgeColor: 'emerald',
                },
                {
                  id: 'bridge_settings',
                  label: t('catalog.bridge_settings_label'),
                  description: t('catalog.bridge_settings_description'),
                  icon: <Settings size={14} className="text-slate-600" />,
                  onClick: () => onAction('open_bridge_options'),
                  badge: isTauri ? t('catalog.desktop') : bridgeLabelText,
                  badgeColor: 'blue',
                },
              ]}
            />
          );
        })()}
      </RibbonGroup>
    </>
  );
};
