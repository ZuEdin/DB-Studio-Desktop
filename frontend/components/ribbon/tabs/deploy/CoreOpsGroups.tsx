import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CircuitBoard,
  CloudLightning,
  Database,
  FileCode,
  GitCommit,
  Globe,
  History,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { RibbonGroup } from '../../RibbonGroup';
import { RibbonDropdownButton } from '../../RibbonDropdownButton';

interface CoreOpsGroupsProps {
  onAction: (action: string) => void;
}

export const CoreOpsGroups: React.FC<CoreOpsGroupsProps> = ({ onAction }) => {
  const { t } = useTranslation();
  return (
    <>
      <RibbonGroup label={t('deploy_ribbon.group_schema_ops')}>
        <RibbonDropdownButton
          icon={<GitCommit className="text-indigo-600" />}
          label={t('deploy_ribbon.group_schema_ops')}
          menuHeader={t('deploy_ribbon.menu_schema_ops')}
          onMainClick={() => onAction('open_schema_diff')}
          size="large"
          items={[
            {
              id: 'schema_diff',
              label: t('catalog.schema_diff_label'),
              description: t('catalog.schema_diff_description'),
              icon: <GitCommit size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_schema_diff'),
              badge: t('catalog.schema_diff_badge'),
              badgeColor: 'indigo',
            },
            {
              id: 'preflight_check',
              label: t('catalog.preflight_check_label'),
              description: t('catalog.preflight_check_description'),
              icon: <ShieldCheck size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_schema_diff'),
              badge: t('catalog.preflight_check_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'migrations',
              label: t('catalog.migrations_label'),
              description: t('catalog.migrations_description'),
              icon: <Database size={14} className="text-blue-600" />,
              onClick: () => onAction('open_migrations'),
              badge: t('catalog.migrations_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'ast_code_sync',
              label: t('catalog.ast_code_sync_label'),
              description: t('catalog.ast_code_sync_description'),
              icon: <GitCommit size={14} className="text-purple-600" />,
              onClick: () => onAction('open_ast_sync'),
              badge: t('catalog.ast_code_sync_badge'),
              badgeColor: 'purple',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_live_api')}>
        <RibbonDropdownButton
          icon={<Globe className="text-emerald-600" />}
          label={t('deploy_ribbon.group_live_api')}
          menuHeader={t('deploy_ribbon.menu_live_api')}
          onMainClick={() => onAction('open_openapi_mock')}
          size="large"
          items={[
            {
              id: 'openapi_spec',
              label: t('catalog.openapi_spec_label'),
              description: t('catalog.openapi_spec_description'),
              icon: <Globe size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: t('catalog.openapi_spec_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'mock_server',
              label: t('catalog.mock_server_label'),
              description: t('catalog.mock_server_description'),
              icon: <Radio size={14} className="text-teal-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: t('catalog.mock_server_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'postman_curl',
              label: t('catalog.postman_curl_label'),
              description: t('catalog.postman_curl_description'),
              icon: <FileCode size={14} className="text-orange-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: t('catalog.postman_curl_badge'),
              badgeColor: 'amber',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_sec_gov')}>
        <RibbonDropdownButton
          icon={<ShieldAlert className="text-rose-600" />}
          label={t('deploy_ribbon.group_sec_gov')}
          menuHeader={t('deploy_ribbon.menu_sec_gov')}
          onMainClick={() => onAction('open_security_rls')}
          size="large"
          items={[
            {
              id: 'rls_roles',
              label: t('catalog.rls_roles_label'),
              description: t('catalog.rls_roles_description'),
              icon: <ShieldAlert size={14} className="text-rose-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: t('catalog.rls_roles_badge'),
              badgeColor: 'rose',
            },
            {
              id: 'crud_matrix',
              label: t('catalog.crud_matrix_label'),
              description: t('catalog.crud_matrix_description'),
              icon: <ShieldCheck size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: t('catalog.crud_matrix_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'audit_trail',
              label: t('catalog.audit_trail_label'),
              description: t('catalog.audit_trail_description'),
              icon: <History size={14} className="text-purple-600" />,
              onClick: () => onAction('open_audit_trail'),
              badge: t('catalog.audit_trail_badge'),
              badgeColor: 'purple',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_extensions')}>
        <RibbonDropdownButton
          icon={<CircuitBoard className="text-purple-600" />}
          label={t('deploy_ribbon.integrations_hub')}
          menuHeader={t('deploy_ribbon.menu_extensions')}
          onMainClick={() => onAction('open_integrations')}
          size="large"
          items={[
            {
              id: 'integrations_hub',
              label: t('catalog.integrations_hub_label'),
              description: t('catalog.integrations_hub_description'),
              icon: <CircuitBoard size={14} className="text-purple-600" />,
              onClick: () => onAction('open_integrations'),
              badge: t('catalog.integrations_hub_badge'),
              badgeColor: 'purple',
            },
            {
              id: 'ai_llm',
              label: t('catalog.ai_llm_label'),
              description: t('catalog.ai_llm_description'),
              icon: <CloudLightning size={14} className="text-amber-500" />,
              onClick: () => onAction('open_integrations'),
              badge: t('catalog.ai_llm_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'chat_realtime',
              label: t('catalog.chat_realtime_label'),
              description: t('catalog.chat_realtime_description'),
              icon: <Radio size={14} className="text-blue-500" />,
              onClick: () => onAction('open_integrations'),
              badge: t('catalog.chat_realtime_badge'),
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>
    </>
  );
};
