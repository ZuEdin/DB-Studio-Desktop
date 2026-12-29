import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CircuitBoard,
  Cloud,
  Download,
  Laptop,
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
    <RibbonGroup label={t('deploy_ribbon.group_desktop')} isLast>
      <RibbonDropdownButton
        icon={<Package className="text-indigo-600" />}
        label={t('deploy_ribbon.desktop_pkg')}
        sublabel="WP, NC, Desktop & ORM"
        menuHeader={t('deploy_ribbon.group_desktop')}
        onMainClick={() => onAction('open_desktop_packaging')}
        size="large"
        items={[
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
            id: 'wp_studio',
            label: t('catalog.wp_studio_label'),
            description: t('catalog.wp_studio_description'),
            icon: <Package size={14} className="text-blue-600" />,
            onClick: () => onAction('open_wordpress_generator'),
            badge: t('catalog.wp_studio_badge'),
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
            id: 'efcore_export',
            label: t('catalog.efcore_export_label'),
            description: t('catalog.efcore_export_description'),
            icon: <CircuitBoard size={14} className="text-indigo-600" />,
            onClick: () => onAction('open_efcore_generator'),
            badge: t('catalog.efcore_export_badge'),
            badgeColor: 'indigo',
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
  );
};
