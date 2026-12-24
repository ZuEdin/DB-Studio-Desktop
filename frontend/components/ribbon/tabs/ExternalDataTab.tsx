import React from 'react';
import { FileSpreadsheet, Database, Globe, Share2, FileCode, RefreshCw, Download, Save, Layers, WifiOff, ArrowLeftRight, Cloud, Wand2 } from 'lucide-react';
import { RibbonButton } from '../RibbonButton';
import { RibbonGroup } from '../RibbonGroup';
import { RibbonDropdownButton } from '../RibbonDropdownButton';
import { useTranslation } from 'react-i18next';

interface ExternalDataTabProps {
  onAction: (action: string) => void;
}

export const ExternalDataTab: React.FC<ExternalDataTabProps> = ({ onAction }) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-4 h-full">
      <RibbonGroup label={t('catalog.multi')}>
        <RibbonButton 
          icon={<ArrowLeftRight className="text-indigo-600" />} 
          label={t('catalog.matrix')}
          onClick={() => onAction('open_sync_matrix')} 
        />
        <RibbonButton 
          icon={<WifiOff className="text-amber-600" />} 
          label={t('catalog.site')}
          onClick={() => onAction('open_construction_offline')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.constructionGroup')}>
        <RibbonButton 
          icon={<Layers className="text-emerald-600" />} 
          label={t('catalog.standards')}
          onClick={() => onAction('open_gaeb_interfaces')} 
        />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.local')}>
        <RibbonDropdownButton
          icon={<FileSpreadsheet className="text-blue-600" />}
          label={t('catalog.importExport')}
          sublabel={t('catalog.localSchema')}
          menuHeader={t('catalog.local')}
          onMainClick={() => onAction('import_smart_multiformat')}
          size="large"
          items={[
            {
              id: 'import_smart_multiformat',
              label: t('catalog.import_smart_multiformat_label'),
              description: t('catalog.import_smart_multiformat_description'),
              icon: <FileSpreadsheet size={14} className="text-blue-600" />,
              onClick: () => onAction('import_smart_multiformat'),
              badge: t('catalog.import_smart_multiformat_badge'),
              badgeColor: 'blue',
            },
            {
              id: 'import_excel',
              label: t('catalog.import_excel_label'),
              description: t('catalog.import_excel_description'),
              icon: <FileSpreadsheet size={14} className="text-green-600" />,
              onClick: () => onAction('import_excel'),
              badge: t('catalog.import_excel_badge'),
              badgeColor: 'emerald',
            },
            {
              id: 'open_csv_migration',
              label: t('catalog.open_csv_migration_label'),
              description: t('catalog.open_csv_migration_description'),
              icon: <Wand2 size={14} className="text-amber-600" />,
              onClick: () => onAction('open_csv_migration'),
              badge: t('catalog.open_csv_migration_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'open_access_mdb',
              label: t('catalog.open_access_mdb_label'),
              description: t('catalog.open_access_mdb_description'),
              icon: <Database size={14} className="text-red-700" />,
              onClick: () => onAction('open_access_mdb'),
              badge: t('catalog.open_access_mdb_badge'),
              badgeColor: 'rose',
            },
            {
              id: 'import_schema',
              label: t('catalog.import_schema_label'),
              description: t('catalog.import_schema_description'),
              icon: <FileCode size={14} className="text-purple-600" />,
              onClick: () => onAction('import_schema'),
              badge: t('catalog.import_schema_badge'),
              badgeColor: 'purple',
            },
            {
              id: 'open_ast_sync',
              label: t('catalog.open_ast_sync_label'),
              description: t('catalog.open_ast_sync_description'),
              icon: <ArrowLeftRight size={14} className="text-purple-600" />,
              onClick: () => onAction('open_ast_sync'),
              badge: t('catalog.open_ast_sync_badge'),
              badgeColor: 'purple',
            },
            {
              id: 'export_excel',
              label: t('catalog.export_excel_label'),
              description: t('catalog.export_excel_description'),
              icon: <FileSpreadsheet size={14} className="text-emerald-700" />,
              onClick: () => onAction('export_excel'),
              badge: t('catalog.export_excel_badge'),
              badgeColor: 'emerald',
              divider: true,
            },
            {
              id: 'export_access',
              label: t('catalog.export_access_label'),
              description: t('catalog.export_access_description'),
              icon: <Database size={14} className="text-orange-700" />,
              onClick: () => onAction('export_access'),
              badge: t('catalog.export_access_badge'),
              badgeColor: 'amber',
            },
            {
              id: 'export_sql',
              label: t('catalog.export_sql_label'),
              description: t('catalog.export_sql_description'),
              icon: <FileCode size={14} className="text-indigo-600" />,
              onClick: () => onAction('export_sql'),
              badge: t('catalog.export_sql_badge'),
              badgeColor: 'indigo',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.cloud')}>
        <RibbonButton icon={<Cloud className="text-sky-600" />} label={t('catalog.nextcloud')} onClick={() => onAction('open_nextcloud_generator')} />
        <RibbonButton icon={<Globe className="text-blue-600" />} label={t('catalog.api')} onClick={() => onAction('api_import')} />
        <RibbonButton icon={<Share2 className="text-teal-600" />} label={t('catalog.sharepoint')} onClick={() => onAction('sharepoint_import')} />
        <RibbonButton icon={<RefreshCw className="text-cyan-600" />} label={t('catalog.live')} onClick={() => onAction('live_sync')} />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.noCode')}>
        <RibbonButton icon={<Globe className="text-cyan-500" />} label={t('catalog.webhook')} onClick={() => onAction('open_webhook_hub')} />
        <RibbonButton icon={<Layers className="text-orange-500" />} label={t('catalog.automation')} onClick={() => onAction('open_automation_modal')} />
      </RibbonGroup>

      <RibbonGroup label={t('catalog.saveGroup')} isLast>
        <RibbonButton icon={<Save className="text-blue-700 font-bold" />} label={t('catalog.save')} onClick={() => onAction('save')} />
        <RibbonButton icon={<Download className="text-violet-600" />} label={t('catalog.load')} onClick={() => onAction('load_backup')} />
      </RibbonGroup>
    </div>
  );
};
