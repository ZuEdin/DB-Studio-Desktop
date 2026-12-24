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
      <RibbonGroup label="Multi-DB Sync & Replikation">
        <RibbonButton 
          icon={<ArrowLeftRight className="text-indigo-600" />} 
          label="Sync Matrix & Replikation" 
          onClick={() => onAction('open_sync_matrix')} 
        />
        <RibbonButton 
          icon={<WifiOff className="text-amber-600" />} 
          label="Baustelle Offline-Sync" 
          onClick={() => onAction('open_construction_offline')} 
        />
      </RibbonGroup>

      <RibbonGroup label="Baubranche & Schnittstellen">
        <RibbonButton 
          icon={<Layers className="text-emerald-600" />} 
          label="GAEB / DATANORM / ZUGFeRD" 
          onClick={() => onAction('open_gaeb_interfaces')} 
        />
      </RibbonGroup>

      <RibbonGroup label="Lokaler Import &amp; Export">
        <RibbonDropdownButton
          icon={<FileSpreadsheet className="text-blue-600" />}
          label="Import &amp; Export"
          sublabel="Lokal &amp; Schema"
          menuHeader="Lokaler Import &amp; Export"
          onMainClick={() => onAction('import_smart_multiformat')}
          size="large"
          items={[
            {
              id: 'import_smart_multiformat',
              label: 'Smart CSV/JSON Import',
              description: 'Automatischer Import von CSV- und JSON-Dateien mit Schema-Erkennung',
              icon: <FileSpreadsheet size={14} className="text-blue-600" />,
              onClick: () => onAction('import_smart_multiformat'),
              badge: 'Import',
              badgeColor: 'blue',
            },
            {
              id: 'import_excel',
              label: 'Excel Import',
              description: 'Tabellenblätter und Daten aus .xlsx / .xls Dateien importieren',
              icon: <FileSpreadsheet size={14} className="text-green-600" />,
              onClick: () => onAction('import_excel'),
              badge: 'Excel',
              badgeColor: 'emerald',
            },
            {
              id: 'open_csv_migration',
              label: 'CSV Migration',
              description: 'Geführte Datenmigration und Feld-Mapping aus CSV-Dateien',
              icon: <Wand2 size={14} className="text-amber-600" />,
              onClick: () => onAction('open_csv_migration'),
              badge: 'Migration',
              badgeColor: 'amber',
            },
            {
              id: 'open_access_mdb',
              label: 'MS Access (MDB/ACCDB)',
              description: 'Tabellen, Beziehungen, Abfragen und Formulare aus Access übernehmen',
              icon: <Database size={14} className="text-red-700" />,
              onClick: () => onAction('open_access_mdb'),
              badge: 'Access',
              badgeColor: 'rose',
            },
            {
              id: 'import_schema',
              label: 'Schema/SQL/JSON Import',
              description: 'Tabellenstrukturen aus SQL-DDL oder JSON-Schema importieren',
              icon: <FileCode size={14} className="text-purple-600" />,
              onClick: () => onAction('import_schema'),
              badge: 'Schema',
              badgeColor: 'purple',
            },
            {
              id: 'open_ast_sync',
              label: 'AST Code Sync',
              description: 'Round-Trip Code-Synchronisation zurück ins Datenbank-Metamodell',
              icon: <ArrowLeftRight size={14} className="text-purple-600" />,
              onClick: () => onAction('open_ast_sync'),
              badge: 'Sync',
              badgeColor: 'purple',
            },
            {
              id: 'export_excel',
              label: 'Excel Export',
              description: 'Daten und Tabellen als Microsoft Excel (.xlsx) exportieren',
              icon: <FileSpreadsheet size={14} className="text-emerald-700" />,
              onClick: () => onAction('export_excel'),
              badge: 'Export',
              badgeColor: 'emerald',
              divider: true,
            },
            {
              id: 'export_access',
              label: 'XML Export',
              description: 'Strukturierte XML-Datenexporte erzeugen',
              icon: <Database size={14} className="text-orange-700" />,
              onClick: () => onAction('export_access'),
              badge: 'XML',
              badgeColor: 'amber',
            },
            {
              id: 'export_sql',
              label: 'SQL Dump / Schema',
              description: 'Vollständigen SQL-Dump inklusive Schema und Datensätzen speichern',
              icon: <FileCode size={14} className="text-indigo-600" />,
              onClick: () => onAction('export_sql'),
              badge: 'SQL',
              badgeColor: 'indigo',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label="Cloud &amp; APIs">
        <RibbonButton icon={<Cloud className="text-sky-600" />} label="Nextcloud App" onClick={() => onAction('open_nextcloud_generator')} />
        <RibbonButton icon={<Globe className="text-blue-600" />} label="API Import" onClick={() => onAction('api_import')} />
        <RibbonButton icon={<Share2 className="text-teal-600" />} label="SharePoint" onClick={() => onAction('sharepoint_import')} />
        <RibbonButton icon={<RefreshCw className="text-cyan-600" />} label="Live DB Sync" onClick={() => onAction('live_sync')} />
      </RibbonGroup>

      <RibbonGroup label="No-Code &amp; Webhooks">
        <RibbonButton icon={<Globe className="text-cyan-500" />} label="Webhook Hub" onClick={() => onAction('open_webhook_hub')} />
        <RibbonButton icon={<Layers className="text-orange-500" />} label="n8n / Zapier" onClick={() => onAction('open_automation_modal')} />
      </RibbonGroup>

      <RibbonGroup label="Speichern & Sichern" isLast>
        <RibbonButton icon={<Save className="text-blue-700 font-bold" />} label="Daten speichern" onClick={() => onAction('save')} />
        <RibbonButton icon={<Download className="text-violet-600" />} label="Backup laden" onClick={() => onAction('load_backup')} />
      </RibbonGroup>
    </div>
  );
};


