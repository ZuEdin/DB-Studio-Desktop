import React from 'react';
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
  { name: 'home', icon: Home, label: 'Start/Home' },
  { name: 'database', icon: Database, label: 'Datenbank' },
  { name: 'search', icon: Search, label: 'Suche/Abfrage' },
  { name: 'file-text', icon: FileText, label: 'Dokument/Bericht' },
  { name: 'form', icon: Frame, label: 'Formular' },
  { name: 'calendar', icon: Calendar, label: 'Zeitplanung' },
  { name: 'chart', icon: BarChart2, label: 'Graph/Diagramm' },
  { name: 'shield', icon: Shield, label: 'Sicherheit' },
  { name: 'settings', icon: Settings, label: 'Optionen' },
  { name: 'folder', icon: Folder, label: 'Ordner' },
  { name: 'tasks', icon: CheckSquare, label: 'Aufgaben' },
  { name: 'sliders', icon: Sliders, label: 'Parameter' },
  { name: 'link', icon: Link, label: 'Verknüpfung' }
];

export const renderNavIconComponent = (
  iconName: string,
  size = 16,
  className = 'text-slate-500'
): React.ReactNode => {
  const found = AVAILABLE_NAV_ICONS.find(i => i.name === iconName);
  const IconComponent = found ? found.icon : BookOpen;
  return <IconComponent size={size} className={className} />;
};
