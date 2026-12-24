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
          sublabel="WP, Strapi & NC"
          menuHeader="CMS, Headless & Nextcloud Generatoren"
          onMainClick={() => onAction('open_wordpress_generator')}
          size="large"
          items={[
            {
              id: 'wp_studio',
              label: 'WP Plugin Studio (CPT, ACF & Blocks)',
              description: 'Visueller Generator für Custom Post Types, acf-json Feldgruppen, Gutenberg-Blöcke & ZIP',
              icon: <Package size={14} className="text-blue-600" />,
              onClick: () => onAction('open_wordpress_generator'),
              badge: 'WordPress',
              badgeColor: 'blue',
            },
            {
              id: 'wp_acf',
              label: 'WordPress ACF Pro & Gutenberg',
              description: 'Automatische acf-json Felddefinitionen & Gutenberg-Scaffolding exportieren',
              icon: <FileCode size={14} className="text-amber-600" />,
              onClick: () => onAction('open_wordpress_generator'),
              badge: 'ACF / Blocks',
              badgeColor: 'amber',
            },
            {
              id: 'strapi_v5',
              label: 'Strapi v5 Schema Engine',
              description: 'Native schema.json Content-Types, Controllers & RBAC-Permissions',
              icon: <Layers size={14} className="text-purple-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Strapi v5',
              badgeColor: 'purple',
            },
            {
              id: 'directus_10',
              label: 'Directus 10 Schema Snapshot',
              description: '1-Klick Directus Collections, Field Interfaces & Docker Setup',
              icon: <Database size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Directus',
              badgeColor: 'blue',
            },
            {
              id: 'nc_studio',
              label: 'Nextcloud App Studio (OCP REST & Vue)',
              description: 'Visueller Generator für OCP REST API, Migrations, @nextcloud/vue & App-ZIP (NC 28–30)',
              icon: <Cloud size={14} className="text-sky-600" />,
              onClick: () => onAction('open_nextcloud_generator'),
              badge: 'Nextcloud',
              badgeColor: 'teal',
            },
            {
              id: 'nc_apidoc',
              label: 'Nextcloud API-Doku & ZIP Export',
              description: 'NEXTCLOUD_API.md Spezifikation & installationsbereites apps/ ZIP-Archiv',
              icon: <Download size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_nextcloud_generator'),
              badge: 'NC ZIP',
              badgeColor: 'indigo',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label="Admin & Dashboards">
        <RibbonDropdownButton
          icon={<LayoutGrid className="text-amber-600" />}
          label="Admin Panels"
          sublabel="Filament & Refine"
          menuHeader="Modern Admin-Panel & Dashboard Frameworks"
          onMainClick={() => onAction('backend_generate')}
          size="large"
          items={[
            {
              id: 'laravel_filament_v3',
              label: 'Laravel Filament v3 Resource',
              description: 'Filament v3 Resources, Pages, Forms (Inputs, Selects, Toggles) & Table Filters',
              icon: <FileCode size={14} className="text-amber-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Filament v3',
              badgeColor: 'amber',
            },
            {
              id: 'nextjs15_refine',
              label: 'Next.js 15 & Refine Boilerplate',
              description: 'App-Router Dashboard mit Server Actions, TanStack Table v8 & Zod Validierung',
              icon: <Globe size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Next.js 15',
              badgeColor: 'blue',
            },
            {
              id: 'supabase_pocketbase',
              label: 'Supabase RLS & PocketBase Bootstrap',
              description: 'Supabase SQL Migrationen mit RLS Policies & PocketBase Schema JSON',
              icon: <Database size={14} className="text-emerald-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Supabase',
              badgeColor: 'emerald',
            },
          ]}
        />
      </RibbonGroup>

      <RibbonGroup label={t('deploy_ribbon.group_desktop')} isLast>
        <RibbonDropdownButton
          icon={<Download className="text-emerald-600" />}
          label={t('deploy_ribbon.desktop_pkg')}
          sublabel="Codegenerierung"
          menuHeader="Projekt-Export & Quellcode"
          onMainClick={() => onAction('backend_generate')}
          size="large"
          items={[
            {
              id: 'efcore_export',
              label: 'C# .NET 10 EF Core Generator',
              description: 'Generiert Domain Entities, Fluent-API DbContext & ASP.NET Core Controller',
              icon: <CircuitBoard size={14} className="text-indigo-600" />,
              onClick: () => onAction('open_efcore_generator'),
              badge: '.NET 10',
              badgeColor: 'indigo',
            },
            {
              id: 'desktop_package',
              label: '1-Klick Desktop Wrapper (Tauri/Electron)',
              description: 'Generiert Native Installer (.msi, .dmg) mit Offline-Dateisystem GAEB-Zugriff',
              icon: <Laptop size={14} className="text-teal-600" />,
              onClick: () => onAction('open_desktop_packaging'),
              badge: 'Desktop',
              badgeColor: 'teal',
            },
            {
              id: 'export_code',
              label: 'Codegenerierung starten',
              description: 'Backend- & Frontend-Dateien gemäß Ziel-Stack kompilieren',
              icon: <FileCode size={14} className="text-emerald-600" />,
              onClick: () => onAction('backend_generate'),
              badge: 'Code',
              badgeColor: 'emerald',
            },
            {
              id: 'export_zip',
              label: 'Projekt als ZIP exportieren',
              description: 'Gesamte Projektstruktur inklusive Configs & DDL als ZIP sichern',
              icon: <Download size={14} className="text-blue-600" />,
              onClick: () => onAction('backend_export'),
              badge: 'ZIP',
              badgeColor: 'blue',
            },
          ]}
        />
      </RibbonGroup>
    </>
  );
};
