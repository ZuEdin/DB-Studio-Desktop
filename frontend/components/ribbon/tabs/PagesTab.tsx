import React from 'react';
import { Layers, Settings, ShieldCheck, Box, PlusCircle, Route, Zap, Users, Database, Briefcase, Wand2 } from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { useTranslation } from 'react-i18next';

interface PagesTabProps {
  onAction: (action: string) => void;
}

export const PagesTab: React.FC<PagesTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-4 h-full">
      <RibbonGroup label={t('ribbonButtons.appStructureAndPages')}>
        <RibbonButton icon={<Layers className="text-indigo-600" />} label={t('ribbonButtons.navigationAndPages')} onClick={() => onAction('navigation_designer')} size="large" />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.customComponentsSdui')}>
        <RibbonButton icon={<PlusCircle className="text-emerald-600" />} label={t('ribbonButtons.createComponent')} onClick={() => onAction('create_custom_component')} size="large" />
        <RibbonButton icon={<Box className="text-blue-600" />} label={t('ribbonButtons.myComponents')} onClick={() => onAction('manage_custom_components')} size="large" />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.appSettings')}>
        <RibbonButton icon={<Settings className="text-slate-600" />} label={t('ribbonButtons.globalLogic')} onClick={() => onAction('logic_designer')} />
        <RibbonButton icon={<ShieldCheck className="text-emerald-600" />} label={t('navigation.icons.shield')} onClick={() => onAction('security_manager')} />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.architecture')}>
        <RibbonButton icon={<Route className="text-cyan-600" />} label={t('ribbonButtons.apiRouter')} onClick={() => onAction('api_routing_designer')} />
        <RibbonButton icon={<Zap className="text-purple-600" />} label={t('ribbonButtons.lifecycleStates')} onClick={() => onAction('lifecycle_designer')} />
        <RibbonButton icon={<Users className="text-amber-600" />} label={t('ribbonButtons.multiTenant')} onClick={() => onAction('multi_tenancy_wizard')} />
        <RibbonButton icon={<Database className="text-emerald-600" />} label={t('ribbonButtons.dataSeeder')} onClick={() => onAction('data_seeder_view')} />
      </RibbonGroup>

      <RibbonGroup label={t('ribbonButtons.personalization')}>
        <RibbonButton icon={<Briefcase className="text-pink-600" />} label={t('ribbonButtons.brandingAndTheme')} onClick={() => onAction('theme_designer')} />
      </RibbonGroup>

      <RibbonGroup label={t('table_design_ribbon.group_testdata')} isLast>
        <RibbonButton icon={<Wand2 className="text-purple-600" />} label={t('ribbonButtons.generateTestData')} onClick={() => onAction('generate_dummy')} />
      </RibbonGroup>
    </div>
  );
};
