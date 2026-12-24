import React from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase, ClipboardList, Route, Zap, Database, Layers, LogIn, Cloud, User as UserIcon, FileText, ShieldCheck, Server, Wand2, GitMerge } from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useUIStore } from '../../../stores/useUIStore';

interface ProjectsTabProps {
  onAction: (action: string) => void;
}

export const ProjectsTab: React.FC<ProjectsTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const { setIsChatOpen } = useUIStore();

  return (
    <div className="flex gap-4 h-full">
      <RibbonGroup label={t('projects_ribbon.group_federation')}>
        <RibbonButton 
          icon={<GitMerge className="text-indigo-600" />} 
          label={t('projects_ribbon.merge_projects')}
          onClick={() => onAction('open_project_merger')} 
          size="large" 
          sublabel={t('projects_ribbon.merge_sub')}
        />
      </RibbonGroup>

      <RibbonGroup label={t('projects_ribbon.group_control')}>
        <RibbonButton 
          icon={<Briefcase className="text-emerald-600" />} 
          label={t('projects_ribbon.dashboard_stages')}
          onClick={() => onAction('project_dashboard')} 
          size="large" 
        />
        <RibbonButton 
          icon={<ClipboardList className="text-indigo-600" />} 
          label={t('projects_ribbon.requirements')}
          onClick={() => onAction('project_requirements')} 
          size="large" 
        />
        <RibbonButton 
          icon={<Route className="text-blue-600" />} 
          label={t('projects_ribbon.vmodel')}
          onClick={() => onAction('project_vmodel')} 
          size="large" 
        />
      </RibbonGroup>

      <RibbonGroup label={t('projects_ribbon.group_agency')}>
        <RibbonButton 
          icon={<FileText className="text-blue-600" />} 
          label={t('projects_ribbon.whitelabel_doc')}
          onClick={() => onAction('open_whitelabel_doc')} 
          size="large" 
        />
        <RibbonButton 
          icon={<ShieldCheck className="text-emerald-600" />} 
          label={t('projects_ribbon.client_approval')}
          onClick={() => onAction('open_client_approval')} 
          size="large" 
        />
        <RibbonButton 
          icon={<Server className="text-indigo-600" />} 
          label={t('projects_ribbon.openapi')}
          onClick={() => onAction('open_openapi_exporter')} 
          size="large" 
        />
        <RibbonButton 
          icon={<Wand2 className="text-amber-600" />} 
          label={t('projects_ribbon.csv_wizard')}
          onClick={() => onAction('open_csv_migration')} 
          size="large" 
        />
      </RibbonGroup>

      <RibbonGroup label={t('projects_ribbon.group_arch')}>
        <RibbonButton 
          icon={<Zap className="text-amber-600" />} 
          label={t('projects_ribbon.dotnet_signalr')}
          onClick={() => onAction('project_dotnet')} 
          size="large" 
        />
        <RibbonButton 
          icon={<Database className="text-teal-600" />} 
          label={t('projects_ribbon.sqlite_dbs')}
          onClick={() => onAction('project_sqlite')} 
          size="large" 
        />
      </RibbonGroup>

      <RibbonGroup label={t('projects_ribbon.group_selfhost')}>
        <RibbonButton 
          icon={<Layers className="text-purple-600" />} 
          label={t('projects_ribbon.rebuild_studio')}
          onClick={() => onAction('project_rebuild')} 
          size="large" 
        />
      </RibbonGroup>

      <RibbonGroup label={t('projects_ribbon.group_cloud')} isLast>
        {user?.isAuthenticated ? (
          <RibbonButton 
            icon={<Cloud className="text-blue-500" />} 
            label={t('ribbonButtons.cloudUser', { name: user.name })}
            onClick={() => setIsChatOpen(true)} 
            size="large" 
            sublabel={user.role === 'admin' ? t('projects_ribbon.role_admin') : t('projects_ribbon.role_user')}
          />
        ) : (
          <RibbonButton 
            icon={<LogIn className="text-blue-600" />} 
            label={t('projects_ribbon.cloud_login')}
            onClick={() => setIsChatOpen(true)} 
            size="large" 
            sublabel={t('projects_ribbon.team_features')}
          />
        )}
      </RibbonGroup>
    </div>
  );
};
