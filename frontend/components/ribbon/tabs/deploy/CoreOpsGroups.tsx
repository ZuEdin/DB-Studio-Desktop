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
              label: 'Visueller Schema-Diff',
              description: 'Vergleich mit gespeicherten Snapshots & Tabellenstrukturen',
              icon: <GitCommit size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_schema_diff'),
              badge: 'Diff',
              badgeColor: 'indigo',
            },
            {
              id: 'preflight_check',
              label: 'Pre-Flight Risk Check',
              description: 'Risikoanalyse & Zero-Downtime Validierung vor Ausführung',
              icon: <ShieldCheck size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_schema_diff'),
              badge: 'Sicher',
              badgeColor: 'emerald',
            },
            {
              id: 'migrations',
              label: 'Migrationen & SQL Code',
              description: 'Flyway, Liquibase & native DDL Migrationsskripte',
              icon: <Database size={14} className="text-blue-600" />,
              onClick: () => onAction('open_migrations'),
              badge: 'DDL',
              badgeColor: 'blue',
            },
            {
              id: 'ast_code_sync',
              label: 'Round-Trip AST Code Sync',
              description: '2-Wege Reverse Sync von manuell getuntem Code zurück ins Metamodell',
              icon: <GitCommit size={14} className="text-purple-600" />,
              onClick: () => onAction('open_ast_sync'),
              badge: '2-Wege',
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
              label: 'OpenAPI 3.1 & Swagger',
              description: 'Interaktive Spezifikation & API-Dokumentation aller Endpunkte',
              icon: <Globe size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: 'v3.1',
              badgeColor: 'emerald',
            },
            {
              id: 'mock_server',
              label: 'Live Mock Server',
              description: 'In-Browser REST-Server für sofortige Frontend-Tests mit Testdaten',
              icon: <Radio size={14} className="text-teal-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: 'Mock',
              badgeColor: 'blue',
            },
            {
              id: 'postman_curl',
              label: 'Postman Collection & cURL',
              description: 'Postman JSON & vorkonfigurierte cURL Befehle exportieren',
              icon: <FileCode size={14} className="text-orange-600" />,
              onClick: () => onAction('open_openapi_mock'),
              badge: 'Export',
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
              label: 'RLS & Rollen',
              description: 'Row Level Security & Mandantentrennung für alle Tabellen',
              icon: <ShieldAlert size={14} className="text-rose-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: 'RLS',
              badgeColor: 'rose',
            },
            {
              id: 'crud_matrix',
              label: 'CRUD Matrix',
              description: 'Granulare Berechtigungen (Create, Read, Update, Delete) je Rolle',
              icon: <ShieldCheck size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: 'Rollen',
              badgeColor: 'emerald',
            },
            {
              id: 'audit_trail',
              label: 'Audit & Time-Travel',
              description: 'Revisionssichere Änderungshistorie und Point-in-Time Wiederherstellung',
              icon: <History size={14} className="text-purple-600" />,
              onClick: () => onAction('open_audit_trail'),
              badge: 'Audit',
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
              label: 'Integrations Hub',
              description: 'Konnektoren, Webhooks & Drittanbieter-Anbindungen verwalten',
              icon: <CircuitBoard size={14} className="text-purple-600" />,
              onClick: () => onAction('open_integrations'),
              badge: 'Hub',
              badgeColor: 'purple',
            },
            {
              id: 'ai_llm',
              label: 'AI & LLM Services',
              description: 'Gemini, OpenAI, Vector DB & KI-Funktionen für Datenbank & SDUI',
              icon: <CloudLightning size={14} className="text-amber-500" />,
              onClick: () => onAction('open_integrations'),
              badge: 'AI',
              badgeColor: 'amber',
            },
            {
              id: 'chat_realtime',
              label: 'Chat / Realtime Sync',
              description: 'WebSockets, SSE & Echtzeit-Kollaboration für Multi-User',
              icon: <Radio size={14} className="text-blue-500" />,
              onClick: () => onAction('open_integrations'),
              badge: 'Realtime',
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>
    </>
  );
};
