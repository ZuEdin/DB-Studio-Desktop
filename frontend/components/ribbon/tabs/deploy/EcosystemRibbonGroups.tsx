import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CircuitBoard,
  Cloud,
  Database,
  Download,
  FileCode,
  Globe,
  Laptop,
  Layers,
  LayoutGrid,
  Package,
} from 'lucide-react';
import { RibbonGroup } from '../../RibbonGroup';
import { RibbonDropdownButton } from '../../RibbonDropdownButton';

interface EcosystemRibbonGroupsProps {
  onAction: (action: string) => void;
}

export const EcosystemRibbonGroups: React.FC<EcosystemRibbonGroupsProps> = ({ onAction }) => {
  const { t } = useTranslation();
  return (
    <>
      <RibbonGroup label={t('deploy_ribbon.group_cms')}>
        <RibbonDropdownButton
          icon={<Layers className="text-purple-600" />}
          label={t('deploy_ribbon.group_cms')}
          sublabel={t('catalog.cmsShort')}
          menuHeader={t('catalog.cms')}
          onMainClick={() => onAction('open_wordpress_generator')}
          size="large"
          items={[
            {
              id: 'wp_studio',
              label: t('catalog.wp_studio_label'),
              description: t('catalog.wp_studio_description'),
              icon: <Package size={14} className="text-blue-600" />,
              onClick: () => onAction('open_wordpress_generator'),
              badge: t('catalog.wp_studio_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'wp_acf',
              label: t('catalog.wp_acf_label'),
              description: t('catalog.wp_acf_description'),
              icon: <FileCode size={14} className="text-amber-600" />,
              onClick: () => onAction('open_wordpress_generator'),
              badge: t('catalog.wp_acf_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'strapi_v5',
              label: t('catalog.strapi_v5_label'),
              description: t('catalog.strapi_v5_description'),
              icon: <Layers size={14} className="text-purple-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.strapi_v5_badge'),
              badgeColor: 'purple',
            },
            {
              id: 'directus_10',
              label: t('catalog.directus_10_label'),
              description: t('catalog.directus_10_description'),
              icon: <Database size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.directus_10_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'nc_studio',
              label: t('catalog.nc_studio_label'),
              description: t('catalog.nc_studio_description'),
              icon: <Cloud size={14} className="text-sky-600" />,
              onClick: () => onAction('open_nextcloud_generator'),
              badge: t('catalog.nc_studio_badge'),
              badgeColor: 'teal',
            },
            {
              id: 'nc_apidoc',
              label: t('catalog.nc_apidoc_label'),
              description: t('catalog.nc_apidoc_description'),
              icon: <Download size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_nextcloud_generator'),
              badge: t('catalog.nc_apidoc_badge'),
              badgeColor: 'indigo',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.adminGroup')}>
        <RibbonDropdownButton
          icon={<LayoutGrid className="text-amber-600" />}
          label={t('catalog.admin')}
          sublabel={t('catalog.adminShort')}
          menuHeader={t('catalog.adminMenu')}
          onMainClick={() => onAction('backend_generate')}
          size="large"
          items={[
            {
              id: 'laravel_filament_v3',
              label: t('catalog.laravel_filament_v3_label'),
              description: t('catalog.laravel_filament_v3_description'),
              icon: <FileCode size={14} className="text-amber-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.laravel_filament_v3_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'nextjs15_refine',
              label: t('catalog.nextjs15_refine_label'),
              description: t('catalog.nextjs15_refine_description'),
              icon: <Globe size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.nextjs15_refine_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'supabase_pocketbase',
              label: t('catalog.supabase_pocketbase_label'),
              description: t('catalog.supabase_pocketbase_description'),
              icon: <Database size={14} className="text-emerald-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.supabase_pocketbase_badge'),
              badgeColor: 'emerald',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_desktop')} isLast>
        <RibbonDropdownButton
          icon={<Download className="text-emerald-600" />}
          label={t('deploy_ribbon.desktop_pkg')}
          sublabel={t('catalog.generate')}
          menuHeader={t('catalog.source')}
          onMainClick={() => onAction('backend_generate')}
          size="large"
          items={[
            {
              id: 'efcore_export',
              label: t('catalog.efcore_export_label'),
              description: t('catalog.efcore_export_description'),
              icon: <CircuitBoard size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_efcore_generator'),
              badge: t('catalog.efcore_export_badge'),
              badgeColor: 'indigo',
            },
            {
              id: 'desktop_package',
              label: t('catalog.desktop_package_label'),
              description: t('catalog.desktop_package_description'),
              icon: <Laptop size={14} className="text-teal-600" />,
              onClick: () => onAction('open_desktop_packaging'),
              badge: t('catalog.desktop_package_badge'),
              badgeColor: 'teal',
            },
            {
              id: 'export_code',
              label: t('catalog.export_code_label'),
              description: t('catalog.export_code_description'),
              icon: <FileCode size={14} className="text-emerald-600" />,
              onClick: () => onAction('backend_generate'),
              badge: t('catalog.export_code_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'export_zip',
              label: t('catalog.export_zip_label'),
              description: t('catalog.export_zip_description'),
              icon: <Download size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_export'),
              badge: t('catalog.export_zip_badge'),
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>
    </>
  );
};
