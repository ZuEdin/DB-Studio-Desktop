import React from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Shield, 
  ShieldCheck, 
  ShieldAlert, 
  Key, 
  Users, 
  UserCheck, 
  Lock, 
  History, 
  FileCode, 
  Database, 
  Sliders, 
  UserCog, 
  Server, 
  FolderLock, 
  RotateCcw,
  Sparkles,
  Layers,
  Fingerprint
} from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { RibbonDropdownButton } from '../RibbonDropdownButton';

interface SecurityTabProps {
  onAction: (action: string, payload?: any) => void;
}

export const SecurityTab: React.FC<SecurityTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  return (
    <div id="security_tab_container" className="flex gap-3 items-center h-full relative">
      
      {/* 1. Identität, Login & Active Directory */}
      <RibbonGroup label={t('security_ribbon.group_identity')}>
        <RibbonDropdownButton
          icon={<Key className="text-emerald-600" />}
          label={t('security_ribbon.login_auth')}
          sublabel={t('security_ribbon.ad_session')}
          menuHeader={t('security_ribbon.auth_header')}
          onMainClick={() => onAction('open_security_auth')}
          size="large"
          items={[
            {
              id: 'auth_settings',
              label: t('security_ribbon.auth_methods'),
              description: t('security_ribbon.auth_methods_desc'),
              icon: <Key size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_security_auth'),
              badge: t('ribbonButtons.auth'),
              badgeColor: 'emerald'
            },
            {
              id: 'ad_windows_auth',
              label: t('security_ribbon.win_ad'),
              description: t('security_ribbon.win_ad_desc'),
              icon: <Server size={14} className="text-blue-600" />,
              onClick: () => onAction('open_security_ad'),
              badge: t('ribbonButtons.adLdap'),
              badgeColor: 'blue'
            },
            {
              id: 'session_marker',
              label: t('security_ribbon.session_track'),
              description: t('security_ribbon.session_track_desc'),
              icon: <UserCheck size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_security_auth'),
              badge: t('ribbonButtons.session'),
              badgeColor: 'indigo'
            },
            {
              id: 'auth_forms_quickgen',
              label: t('security_ribbon.auth_forms'),
              description: t('security_ribbon.auth_forms_desc'),
              icon: <UserCog size={14} className="text-amber-600" />,
              onClick: () => onAction('open_security_auth'),
              badge: t('ribbonButtons.ui'),
              badgeColor: 'amber'
            }
          ]}
        />
      </RibbonGroup>

      {/* 2. Rollen & RBAC Matrix */}
      <RibbonGroup label={t('security_ribbon.group_rbac')}>
        <RibbonDropdownButton
          icon={<ShieldCheck className="text-blue-600" />}
          label={t('security_ribbon.permissions')}
          sublabel={t('security_ribbon.crud_roles')}
          menuHeader={t('security_ribbon.rbac_header')}
          onMainClick={() => onAction('open_security_matrix')}
          size="large"
          items={[
            {
              id: 'matrix_view',
              label: t('security_ribbon.crud_matrix'),
              description: t('security_ribbon.crud_matrix_desc'),
              icon: <ShieldCheck size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_security_matrix'),
              badge: t('ribbonButtons.matrix'),
              badgeColor: 'emerald'
            },
            {
              id: 'roles_manager',
              label: t('security_ribbon.roles_def'),
              description: t('security_ribbon.roles_def_desc'),
              icon: <Users size={14} className="text-blue-600" />,
              onClick: () => onAction('open_security_roles'),
              badge: t('ribbonButtons.sysRoles'),
              badgeColor: 'blue'
            },
            {
              id: 'group_permissions',
              label: t('security_ribbon.group_perms'),
              description: t('security_ribbon.group_perms_desc'),
              icon: <FolderLock size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_security_matrix'),
              badge: t('ribbonButtons.rbac'),
              badgeColor: 'indigo'
            },
            {
              id: 'reset_rbac',
              label: t('security_ribbon.reset_rbac'),
              description: t('security_ribbon.reset_rbac_desc'),
              icon: <RotateCcw size={14} className="text-rose-600" />,
              onClick: () => onAction('open_security_roles'),
              badge: t('ribbonButtons.reset'),
              badgeColor: 'rose'
            }
          ]}
        />
      </RibbonGroup>

      {/* 3. Row Level Security (RLS) & Mandanten */}
      <RibbonGroup label={t('security_ribbon.group_rls')}>
        <RibbonDropdownButton
          icon={<ShieldAlert className="text-rose-600" />}
          label={t('security_ribbon.rls_tenants')}
          sublabel={t('security_ribbon.row_filter')}
          menuHeader={t('security_ribbon.rls_header')}
          onMainClick={() => onAction('open_security_rls')}
          size="large"
          items={[
            {
              id: 'rls_designer',
              label: t('security_ribbon.rls_sep'),
              description: t('security_ribbon.rls_sep_desc'),
              icon: <ShieldAlert size={14} className="text-rose-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: t('ribbonButtons.rls'),
              badgeColor: 'rose'
            },
            {
              id: 'rls_sql_policies',
              label: t('security_ribbon.rls_sql'),
              description: t('security_ribbon.rls_sql_desc'),
              icon: <Database size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: t('ribbonButtons.sqlDdl'),
              badgeColor: 'indigo'
            },
            {
              id: 'rls_middleware_guards',
              label: t('security_ribbon.rls_guards'),
              description: t('security_ribbon.rls_guards_desc'),
              icon: <FileCode size={14} className="text-teal-600" />,
              onClick: () => onAction('open_security_rls'),
              badge: t('ribbonButtons.guards'),
              badgeColor: 'teal'
            }
          ]}
        />
      </RibbonGroup>

      {/* 4. Audit Trail & Governance */}
      <RibbonGroup label={t('security_ribbon.group_audit')}>
        <RibbonDropdownButton
          icon={<History className="text-purple-600" />}
          label={t('security_ribbon.audit_trail')}
          sublabel={t('security_ribbon.time_travel')}
          menuHeader={t('security_ribbon.audit_header')}
          onMainClick={() => onAction('open_audit_trail')}
          size="large"
          items={[
            {
              id: 'audit_timeline',
              label: t('security_ribbon.audit_timeline'),
              description: t('security_ribbon.audit_timeline_desc'),
              icon: <History size={14} className="text-purple-600" />,
              onClick: () => onAction('open_audit_trail'),
              badge: t('ribbonButtons.audit'),
              badgeColor: 'purple'
            },
            {
              id: 'audit_timetravel',
              label: t('security_ribbon.audit_tt'),
              description: t('security_ribbon.audit_tt_desc'),
              icon: <RotateCcw size={14} className="text-blue-600" />,
              onClick: () => onAction('open_audit_trail'),
              badge: t('ribbonButtons.timeTravel'),
              badgeColor: 'blue'
            },
            {
              id: 'audit_export',
              label: t('security_ribbon.audit_export'),
              description: t('security_ribbon.audit_export_desc'),
              icon: <FileCode size={14} className="text-emerald-600" />,
              onClick: () => onAction('open_audit_trail'),
              badge: t('ribbonButtons.export'),
              badgeColor: 'emerald'
            }
          ]}
        />
      </RibbonGroup>

      {/* 5. Sicherheits-Cockpit & Export */}
      <RibbonGroup label={t('security_ribbon.group_cockpit')} isLast>
        <RibbonButton
          icon={<Shield className="text-indigo-600" />}
          label={t('security_ribbon.cockpit')}
          onClick={() => onAction('security_manager')}
          size="large"
        />
        <RibbonDropdownButton
          icon={<FileCode className="text-slate-700 dark:text-slate-300" />}
          label={t('security_ribbon.scripts')}
          sublabel={t('security_ribbon.ddl_code')}
          menuHeader={t('security_ribbon.scripts_header')}
          onMainClick={() => onAction('open_security_scripts')}
          size="large"
          items={[
            {
              id: 'scripts_sql',
              label: t('security_ribbon.scripts_sql'),
              description: t('security_ribbon.scripts_sql_desc'),
              icon: <Database size={14} className="text-blue-600" />,
              onClick: () => onAction('open_security_scripts'),
              badge: t('ribbonButtons.ddl'),
              badgeColor: 'blue'
            },
            {
              id: 'scripts_middleware',
              label: t('security_ribbon.scripts_mw'),
              description: t('security_ribbon.scripts_mw_desc'),
              icon: <FileCode size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_security_scripts'),
              badge: t('ribbonButtons.backend'),
              badgeColor: 'indigo'
            }
          ]}
        />
      </RibbonGroup>

    </div>
  );
};
