import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Home,
  Database,
  Search,
  FileText,
  Frame,
  BookOpen,
  BarChart2,
  CheckSquare,
  Sliders,
  Link,
  Shield,
  Settings,
  Folder,
  Calendar
} from 'lucide-react';

export const AVAILABLE_NAV_ICONS = [
  { name: 'home', icon: Home, labelKey: 'navigation.icons.home' },
  { name: 'database', icon: Database, labelKey: 'navigation.icons.database' },
  { name: 'search', icon: Search, labelKey: 'navigation.icons.search' },
  { name: 'file-text', icon: FileText, labelKey: 'navigation.icons.file_text' },
  { name: 'form', icon: Frame, labelKey: 'navigation.icons.form' },
  { name: 'calendar', icon: Calendar, labelKey: 'navigation.icons.calendar' },
  { name: 'chart', icon: BarChart2, labelKey: 'navigation.icons.chart' },
  { name: 'shield', icon: Shield, labelKey: 'navigation.icons.shield' },
  { name: 'settings', icon: Settings, labelKey: 'navigation.icons.settings' },
  { name: 'folder', icon: Folder, labelKey: 'navigation.icons.folder' },
  { name: 'tasks', icon: CheckSquare, labelKey: 'navigation.icons.tasks' },
  { name: 'sliders', icon: Sliders, labelKey: 'navigation.icons.sliders' },
  { name: 'link', icon: Link, labelKey: 'navigation.icons.link' }
];

export const NavIconLabel: React.FC<{ labelKey: string }> = ({ labelKey }) => {
  const { t } = useTranslation();
  return <>{t(labelKey)}</>;
};

export const renderNavIconComponent = (
  iconName: string,
  size = 16,
  className = 'text-slate-500'
): React.ReactNode => {
  const found = AVAILABLE_NAV_ICONS.find(i => i.name === iconName);
  const IconComponent = found ? found.icon : BookOpen;
  return <IconComponent size={size} className={className} />;
};
