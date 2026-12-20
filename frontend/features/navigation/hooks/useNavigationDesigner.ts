import { useState, useEffect } from 'react';
import {
  Table,
  Query,
  Report,
  Form,
  NavigationItem,
  BackendConfig
} from '../../../types/index';
import { useProjectStore } from '../../../stores/useProjectStore';
import { toCamelCase, toKebabCase } from '../../../utils/generators/common';
import {
  getFlatItems,
  getMissingItems,
  findItemById,
  moveItemToFolder,
  deleteFromTree,
  moveElementInTree,
  getAllFolders,
  buildInitialNavigationItems,
  buildMissingNavigationItems
} from '../utils/navigationTreeUtils';

interface UseNavigationDesignerParams {
  tables: Table[];
  queries: Query[];
  reports: Report[];
  forms: Form[];
  backendConfig: BackendConfig;
  onUpdateBackendConfig: (config: BackendConfig) => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export const useNavigationDesigner = ({
  tables,
  queries,
  reports,
  forms,
  backendConfig,
  onUpdateBackendConfig,
  showMessage
}: UseNavigationDesignerParams) => {
  const pages = useProjectStore(state => state.pages || []);
  const rolesTable = tables.find(t => t.name === 'sys_roles');
  const availableRoles =
    rolesTable && rolesTable.data && rolesTable.data.length > 0
      ? rolesTable.data.map((r: any) => r.Name || String(r.Id))
      : ['Admin', 'Manager', 'Editor', 'User', 'Guest'];

  const [menuItems, setMenuItems] = useState<NavigationItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [inspectorTab, setInspectorTab] = useState<'general' | 'power_ups'>('general');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [quickMoveMenuId, setQuickMoveMenuId] = useState<string | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [commandSearch, setCommandSearch] = useState('');
  const [selectedLayout, setSelectedLayout] = useState<'sidebar' | 'top_nav' | 'double_rail'>(
    backendConfig.navigationPreset || 'sidebar'
  );

  const saveToConfig = (items: NavigationItem[], layout: 'sidebar' | 'top_nav' | 'double_rail') => {
    onUpdateBackendConfig({
      ...backendConfig,
      navigationConfig: items,
      navigationPreset: layout
    });
  };

  useEffect(() => {
    if (backendConfig.navigationConfig && backendConfig.navigationConfig.length > 0) {
      let currentConfig = [...backendConfig.navigationConfig];
      const flatItems = getFlatItems(currentConfig);

      const missingQueries = queries.filter(
        q =>
          (q.type === 'SELECT' || q.type === 'UPDATE' || !q.type) &&
          !flatItems.some(
            item =>
              (item.targetType === 'query' && item.targetId === q.id) ||
              item.id === `query-${q.id}` ||
              item.route === `/queries/${toCamelCase(q.name)}`
          )
      );

      const missingForms = forms.filter(
        f => !flatItems.some(item => (item.targetType === 'form' && item.targetId === f.id) || item.id === `form-${f.id}`)
      );

      let hasNew = false;
      if (missingQueries.length > 0) {
        const newQueryItems: NavigationItem[] = missingQueries.map(q => ({
          id: `query-${q.id}`,
          type: 'page',
          title: q.name,
          icon: 'search',
          route: `/queries/${toCamelCase(q.name)}`,
          requiredRoles: ['User', 'Admin'],
          targetId: q.id,
          targetType: 'query',
          translations: { de: q.name, en: q.name }
        }));
        currentConfig = [...currentConfig, ...newQueryItems];
        hasNew = true;
      }

      if (missingForms.length > 0) {
        const newFormItems: NavigationItem[] = missingForms.map(f => ({
          id: `form-${f.id}`,
          type: 'page',
          title: f.name,
          icon: 'form',
          route: `/form/${f.id}`,
          requiredRoles: ['User', 'Admin'],
          targetId: f.id,
          targetType: 'form',
          translations: { de: f.name, en: `${f.name} Form` }
        }));
        currentConfig = [...currentConfig, ...newFormItems];
        hasNew = true;
      }

      if (hasNew) {
        saveToConfig(currentConfig, selectedLayout);
      }
      setMenuItems(currentConfig);
    } else {
      const initialItems = buildInitialNavigationItems(tables, queries, forms, reports);
      setMenuItems(initialItems);
      saveToConfig(initialItems, selectedLayout);
    }
  }, [tables, queries, reports, forms]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleUpdateItems = (updated: NavigationItem[]) => {
    setMenuItems(updated);
    saveToConfig(updated, selectedLayout);
  };

  const handleLayoutChange = (layout: 'sidebar' | 'top_nav' | 'double_rail') => {
    setSelectedLayout(layout);
    saveToConfig(menuItems, layout);
    const label = layout === 'sidebar' ? 'Modern Sidebar' : layout === 'top_nav' ? 'Top Navigation' : 'Double Rail';
    showMessage('Layout aktualisiert', `Das Shell Preset "${label}" wurde gespeichert.`, 'success');
  };

  const toggleFolder = (id: string) => {
    setExpandedFolders(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedItem = selectedItemId ? findItemById(selectedItemId, menuItems) : null;

  const addFolder = () => {
    const newFolder: NavigationItem = {
      id: `folder-${crypto.randomUUID()}`,
      type: 'folder',
      title: 'Neuer Ordner',
      icon: 'folder',
      route: '#',
      requiredRoles: ['User', 'Admin'],
      children: [],
      translations: { de: 'Neuer Ordner', en: 'New Folder', fr: 'Nouveau dossier' }
    };

    if (selectedItem && selectedItem.type === 'folder') {
      const updated = moveItemToFolder(newFolder.id, selectedItem.id, [...menuItems, newFolder]);
      handleUpdateItems(updated);
      setExpandedFolders(prev => ({ ...prev, [selectedItem.id]: true }));
      showMessage('Unterordner erstellt', `Ordner wurde in "${selectedItem.title}" angelegt.`, 'success');
    } else {
      handleUpdateItems([...menuItems, newFolder]);
      showMessage('Ordner erstellt', 'Neuer Hauptordner wurde hinzugefügt.', 'success');
    }
    setSelectedItemId(newFolder.id);
  };

  const addCustomLink = () => {
    const newLink: NavigationItem = {
      id: `custom-${crypto.randomUUID()}`,
      type: 'page',
      title: 'Benutzerdefinierte Seite',
      icon: 'link',
      route: '/custom-page',
      requiredRoles: ['User', 'Admin'],
      targetType: 'custom',
      translations: { de: 'Eigene Seite', en: 'Custom Page', fr: 'Page personnalisée' }
    };

    if (selectedItem && selectedItem.type === 'folder') {
      const updated = moveItemToFolder(newLink.id, selectedItem.id, [...menuItems, newLink]);
      handleUpdateItems(updated);
      setExpandedFolders(prev => ({ ...prev, [selectedItem.id]: true }));
    } else {
      handleUpdateItems([...menuItems, newLink]);
    }
    setSelectedItemId(newLink.id);
    showMessage('Seite erstellt', 'Neue benutzerdefinierte Seite hinzugefügt.', 'success');
  };

  const handleDeleteItem = (id: string) => {
    handleUpdateItems(deleteFromTree(id, menuItems));
    if (selectedItemId === id) setSelectedItemId(null);
    showMessage('Element entfernt', 'Das Navigationselement wurde gelöscht.', 'success');
  };

  const handleMove = (id: string, direction: 'up' | 'down') => {
    handleUpdateItems(moveElementInTree(id, direction, menuItems));
  };

  const handleAddToolboxItem = (type: 'table' | 'query' | 'form' | 'report' | 'page', item: any) => {
    let iconName = 'database';
    let path = `/${item.name?.toLowerCase() || item.id}`;
    if (type === 'query') {
      iconName = 'search';
      path = `/queries/${toCamelCase(item.name || item.id)}`;
    }
    if (type === 'form') {
      iconName = 'form';
      path = `/form/${item.id}`;
    }
    if (type === 'report') {
      iconName = 'file-text';
      path = `/report/${item.id}`;
    }
    if (type === 'page') {
      iconName = 'layout';
      path = `/custom/${toKebabCase(item.name || item.id)}`;
    }

    const newNavItem: NavigationItem = {
      id: `${type}-${item.id}`,
      type: 'page',
      title: item.name || item.title || 'Neue Seite',
      icon: iconName,
      route: path,
      requiredRoles: ['User', 'Admin'],
      targetId: item.id,
      targetType: type === 'page' ? 'custom' : type,
      translations: { de: item.name || item.title, en: item.name || item.title }
    };

    if (selectedItem && selectedItem.type === 'folder') {
      const updated = moveItemToFolder(newNavItem.id, selectedItem.id, [...menuItems, newNavItem]);
      handleUpdateItems(updated);
      setExpandedFolders(prev => ({ ...prev, [selectedItem.id]: true }));
      showMessage('In Ordner eingefügt', `"${newNavItem.title}" wurde in den Ordner "${selectedItem.title}" abgelegt.`, 'success');
    } else {
      handleUpdateItems([...menuItems, newNavItem]);
      showMessage('Menüpunkt hinzugefügt', `"${newNavItem.title}" wurde der Hauptebene hinzugefügt.`, 'success');
    }
    setSelectedItemId(newNavItem.id);
  };

  const handleSyncAllMissing = () => {
    const missing = getMissingItems(menuItems, tables, queries, forms, reports, pages);
    const newItems = buildMissingNavigationItems(missing);

    if (newItems.length > 0) {
      handleUpdateItems([...menuItems, ...newItems]);
      showMessage(
        'Synchronisation abgeschlossen',
        `${newItems.length} fehlende(s) Element(e) wurden erfolgreich zur Navigation hinzugefügt.`,
        'success'
      );
    } else {
      showMessage(
        'Alles aktuell',
        'Alle Tabellen, Formulare, Abfragen, Berichte und Seiten sind bereits in der Navigation vorhanden.',
        'info'
      );
    }
  };

  const missingInfo = getMissingItems(menuItems, tables, queries, forms, reports, pages);
  const allFoldersList = getAllFolders(menuItems);
  const flatListForSearch = getFlatItems(menuItems);
  const filteredSearchList = flatListForSearch.filter(
    it =>
      it.title.toLowerCase().includes(commandSearch.toLowerCase()) ||
      it.route.toLowerCase().includes(commandSearch.toLowerCase())
  );

  return {
    pages,
    availableRoles,
    menuItems,
    selectedItemId,
    setSelectedItemId,
    selectedItem,
    expandedFolders,
    setExpandedFolders,
    inspectorTab,
    setInspectorTab,
    draggedItemId,
    setDraggedItemId,
    dragOverFolderId,
    setDragOverFolderId,
    quickMoveMenuId,
    setQuickMoveMenuId,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    commandSearch,
    setCommandSearch,
    selectedLayout,
    missingInfo,
    allFoldersList,
    filteredSearchList,
    handleUpdateItems,
    handleLayoutChange,
    toggleFolder,
    addFolder,
    addCustomLink,
    handleDeleteItem,
    handleMove,
    handleAddToolboxItem,
    handleSyncAllMissing
  };
};
