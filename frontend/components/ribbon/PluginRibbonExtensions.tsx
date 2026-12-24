import React from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Code,
  Database,
  FileText,
  Globe,
  Layers,
  Play,
  Printer,
  Puzzle,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePluginStore } from '../../stores/usePluginStore';
import { useUIStore } from '../../stores/useUIStore';
import { executePluginButton } from '../../services/pluginRuntimeService';
import { DbStudioPlugin, PluginRibbonButton } from '../../types/plugins';
import { RibbonGroup } from './RibbonGroup';
import { RibbonButton } from './RibbonButton';

const ICON_MAP: Record<string, LucideIcon> = {
  Puzzle,
  ShieldCheck,
  Activity,
  Printer,
  Zap,
  Database,
  Code,
  FileText,
  Settings,
  Sparkles,
  Play,
  Globe,
  Wrench,
  Layers,
  Terminal,
  CheckCircle2,
  Bell,
};

export function renderPluginIcon(iconName: string, size = 18): React.ReactNode {
  const IconComp = ICON_MAP[iconName] || Puzzle;
  return <IconComp size={size} className="text-indigo-500 dark:text-indigo-400" />;
}

interface PluginRibbonExtensionsProps {
  targetTab: string;
  isDedicatedPluginsTab?: boolean;
}

export const PluginRibbonExtensions: React.FC<PluginRibbonExtensionsProps> = ({
  targetTab,
  isDedicatedPluginsTab = false,
}) => {
  const { t } = useTranslation();
  const plugins = usePluginStore((s) => s.plugins);
  const setIsBackstageOpen = useUIStore((s) => s.setIsBackstageOpen);
  const setBackstageActiveTab = useUIStore((s) => s.setBackstageActiveTab);

  const items: Array<{ plugin: DbStudioPlugin; button: PluginRibbonButton }> = [];
  for (const plugin of plugins) {
    if (!plugin.enabled) continue;
    for (const button of plugin.buttons || []) {
      if (button.targetTab === targetTab) {
        items.push({ plugin, button });
      }
    }
  }

  items.sort((a, b) => (a.button.order ?? 0) - (b.button.order ?? 0));

  const openAddInsSettings = () => {
    setBackstageActiveTab('optionen');
    setIsBackstageOpen(true);
  };

  if (items.length === 0) {
    if (!isDedicatedPluginsTab) return null;
    return (
      <RibbonGroup label={t('ribbon_tabs.plugins', 'Add-Ins')} isLast>
        <RibbonButton
          icon={<Settings size={18} className="text-indigo-500 dark:text-indigo-400" />}
          label={t('backstage.addins.manage_btn', 'Add-Ins verwalten')}
          onClick={openAddInsSettings}
          size="large"
          title={t(
            'backstage.addins.manage_tooltip',
            'Datei > Optionen > Add-Ins & Plugins öffnen'
          )}
        />
      </RibbonGroup>
    );
  }

  const grouped = new Map<
    string,
    Array<{ plugin: DbStudioPlugin; button: PluginRibbonButton }>
  >();

  for (const entry of items) {
    const groupLabel = (entry.button.groupName || entry.plugin.name || 'Add-Ins').trim();
    if (!grouped.has(groupLabel)) {
      grouped.set(groupLabel, []);
    }
    grouped.get(groupLabel)!.push(entry);
  }

  const groups = Array.from(grouped.entries());

  return (
    <>
      {groups.map(([groupLabel, groupItems], idx) => (
        <RibbonGroup
          key={groupLabel}
          label={groupLabel}
          isLast={isDedicatedPluginsTab && idx === groups.length - 1}
        >
          {groupItems.map(({ plugin, button }) => (
            <RibbonButton
              key={`${plugin.id}:${button.id}`}
              icon={renderPluginIcon(button.icon, 18)}
              label={button.label}
              size={button.size === 'large' ? 'large' : 'normal'}
              title={button.tooltip || t('ribbonButtons.pluginVersion', { name: plugin.name, version: plugin.version })}
              onClick={() => executePluginButton(plugin, button)}
            />
          ))}
        </RibbonGroup>
      ))}
      {isDedicatedPluginsTab && (
        <RibbonGroup label={t('backstage.addins.config_group', 'Verwaltung')} isLast>
          <RibbonButton
            icon={<Settings size={18} className="text-slate-500 dark:text-slate-300" />}
            label={t('backstage.addins.manage_btn', 'Add-Ins verwalten')}
            onClick={openAddInsSettings}
            size="normal"
            title={t(
              'backstage.addins.manage_tooltip',
              'Datei > Optionen > Add-Ins & Plugins öffnen'
            )}
          />
        </RibbonGroup>
      )}
    </>
  );
};
