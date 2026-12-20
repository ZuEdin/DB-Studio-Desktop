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

interface CloudBridgeGroupsProps {
  onAction: (action: string) => void;
  isBridgeOnline: boolean;
  isRelayBridge: boolean;
  bridgeLabelText: string;
}

export const CloudBridgeGroups: React.FC<CloudBridgeGroupsProps> = ({
  onAction,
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
              label: '1-Klick Docker & Cloud Deployer',
              description: 'Schlüsselfertige Multi-Container Setups (PostgreSQL, Redis, Nginx & APIs)',
              icon: <Layers size={14} className="text-cyan-600" />,
              onClick: () => onAction('open_docker_deployer'),
              badge: '1-Klick',
              badgeColor: 'teal',
            },
            {
              id: 'cicd_pipeline_generator',
              label: 'CI/CD Pipeline Generator (GitHub & GitLab)',
              description: 'Automatisierte Multi-Arch Docker Builds, Tests & Cloud Run Deployment',
              icon: <GitCommit size={14} className="text-blue-600" />,
              onClick: () => onAction('open_cicd_pipeline'),
              badge: 'CI/CD',
              badgeColor: 'blue',
            },
            {
              id: 'automation_n8n_zapier',
              label: 'n8n & Zapier Workflow Export',
              description: 'No-Code Automation Flows & Event-Bridges exportieren',
              icon: <CloudLightning size={14} className="text-orange-600" />,
              onClick: () => onAction('open_automation_modal'),
              badge: 'NoCode',
              badgeColor: 'amber',
            },
            {
              id: 'webhook_ingestion_hub',
              label: 'Webhook & Event Ingestion Hub',
              description: 'Inbound Webhook-Listener & Schema-Validator für Drittanbieter',
              icon: <Radio size={14} className="text-cyan-600" />,
              onClick: () => onAction('open_webhook_hub'),
              badge: 'Ingest',
              badgeColor: 'teal',
            },
            {
              id: 'cloud_deploy',
              label: 'Cloud Deployment',
              description: 'Vercel, AWS, Azure, GCP & Docker Container deployen',
              icon: <UploadCloud size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_deployment_modal'),
              badge: 'Cloud',
              badgeColor: 'indigo',
            },
            {
              id: 'self_host',
              label: 'Self-Host & On-Premise',
              description: 'Lokales Backend & Container-Instanz bereitstellen',
              icon: <Server size={14} className="text-emerald-600" />,
              onClick: () => onAction('dbstudio_backend'),
              badge: 'Server',
              badgeColor: 'emerald',
            },
            {
              id: 'multi_db_sync',
              label: 'Multi-DB Sync & Hybrid-Replikation',
              description: 'Heterogene Replikation zwischen SQLite (Lokal) und PostgreSQL (Cloud)',
              icon: <RefreshCw size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_sync_matrix'),
              badge: 'Hybrid',
              badgeColor: 'indigo',
            },
            {
              id: 'offline_sync',
              label: 'Offline Sync & PWA',
              description: 'Offline-Replikation & IndexedDB Synchronisation',
              icon: <RefreshCw size={14} className="text-teal-600" />,
              onClick: () => onAction('open_offline_sync'),
              badge: 'Sync',
              badgeColor: 'teal',
            },
            {
              id: 'environments',
              label: 'Umgebungen & Staging',
              description: 'Dev-, Staging- & Produktiv-Konfigurationen verwalten',
              icon: <Server size={14} className="text-blue-600" />,
              onClick: () => onAction('open_envs'),
              badge: 'Stage',
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_local_exec')}>
        {(() => {
          const isTauri = isTauriRuntime();
          const effectiveOnline = isTauri || isBridgeOnline;
          const effectiveSublabel = isTauri
            ? 'Tauri Desktop'
            : isBridgeOnline
              ? `Online (${bridgeLabelText})`
              : `Offline (${bridgeLabelText})`;
          return (
            <RibbonDropdownButton
              icon={<Laptop className={effectiveOnline ? 'text-emerald-600' : 'text-slate-400'} />}
              label={t('deploy_ribbon.local_runner')}
              sublabel={effectiveSublabel}
              menuHeader={isTauri ? 'Lokale Tauri-Ausführung & Zielordner' : isRelayBridge ? 'PHP Relay Gateway & Local Runner' : `Lokale Bridge & Runner (${bridgeLabelText})`}
              onMainClick={() => onAction('deploy_to_bridge')}
              size="large"
              className={effectiveOnline ? 'ring-2 ring-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20' : ''}
              items={[
                {
                  id: 'bridge_run',
                  label: 'Auf lokalem PC starten',
                  description: isTauri
                    ? 'In Projekt-Zielordner generieren, per Shared-Runtime verlinken & im Tauri-Fenster starten'
                    : 'Vollständige App auf lokalem Rechner kompilieren & ausführen',
                  icon: <Laptop size={14} className="text-emerald-600" />,
                  onClick: () => onAction('deploy_to_bridge'),
                  badge: effectiveOnline ? (isTauri ? 'Tauri' : 'Online') : 'Offline',
                  badgeColor: effectiveOnline ? 'emerald' : 'rose',
                },
                ...(isTauri
                  ? [
                      {
                        id: 'deploy_to_bridge_clean',
                        label: 'Clean Rebuild & Start (Strg+F5)',
                        description: 'Runner stoppen, Zielordner säubern, neu generieren & starten',
                        icon: <RotateCcw size={14} className="text-sky-500" />,
                        onClick: () => onAction('deploy_to_bridge_clean'),
                        badge: 'Strg+F5',
                        badgeColor: 'blue' as const,
                      },
                      {
                        id: 'clean_local_deploy_dir',
                        label: 'Projektordner säubern',
                        description: 'Alte Build-Dateien entfernen (.git & .env bleiben erhalten)',
                        icon: <Trash2 size={14} className="text-rose-500" />,
                        onClick: () => onAction('clean_local_deploy_dir'),
                        badge: 'Clean',
                        badgeColor: 'rose' as const,
                      },
                      {
                        id: 'choose_local_deploy_dir',
                        label: 'Zielordner wählen / ändern',
                        description: 'Ordner für Bereitstellung & Ausführung dauerhaft in dieser .dbsp-Datei merken',
                        icon: <FolderOpen size={14} className="text-amber-500" />,
                        onClick: () => onAction('choose_local_deploy_dir'),
                        badge: 'Ordner',
                        badgeColor: 'amber' as const,
                      },
                      {
                        id: 'open_version_control',
                        label: 'Git Sync (Commit, Push, Pull, Clone)',
                        description: 'Lokales Git-Repository & Schema-Versionierung öffnen',
                        icon: <GitCommit size={14} className="text-emerald-500" />,
                        onClick: () => onAction('open_version_control'),
                        badge: 'Git',
                        badgeColor: 'emerald' as const,
                      },
                      {
                        id: 'reveal_deploy_dir',
                        label: 'Zielordner im Explorer öffnen',
                        description: 'Konfigurierten Bereitstellungsordner im Windows Explorer anzeigen',
                        icon: <FolderOpen size={14} className="text-indigo-400" />,
                        onClick: () => onAction('reveal_deploy_dir'),
                        badge: 'Explorer',
                        badgeColor: 'indigo' as const,
                      },
                    ]
                  : []),
                {
                  id: 'bridge_terminal',
                  label: 'Live-Konsole & Terminal',
                  description: 'Echtzeit-Terminalausgabe, Build-Logs & Prozess-Status',
                  icon: <Terminal size={14} className="text-indigo-600" />,
                  onClick: () => onAction('open_bridge_runner'),
                  badge: 'Logs',
                  badgeColor: 'indigo',
                },
                {
                  id: 'bridge_store',
                  label: 'Shared Store (Aktiv)',
                  description: 'Gemeinsamer npm/NuGet Cache & Offline-Abhängigkeiten',
                  icon: <Layers size={14} className="text-emerald-600" />,
                  onClick: () => onAction('open_bridge_options'),
                  badge: 'Shared',
                  badgeColor: 'emerald',
                },
                {
                  id: 'bridge_settings',
                  label: 'Bridge- & Runtime-Einstellungen',
                  description: 'Port, Shared Runtimes & Runner-Optionen konfigurieren',
                  icon: <Settings size={14} className="text-slate-600" />,
                  onClick: () => onAction('open_bridge_options'),
                  badge: isTauri ? 'Desktop' : bridgeLabelText,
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
