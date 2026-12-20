import {
  Table,
  Query,
  Report,
  Form,
  NavigationItem,
  CustomPage
} from '../../../types/index';
import { toCamelCase, toKebabCase } from '../../../utils/generators/common';

export const cloneTree = (tree: NavigationItem[]): NavigationItem[] => {
  return tree.map(item => ({
    ...item,
    children: item.children ? cloneTree(item.children) : undefined
  }));
};

export const getFlatItems = (items: NavigationItem[]): NavigationItem[] => {
  const flat: NavigationItem[] = [];
  const recurse = (list: NavigationItem[]) => {
    list.forEach(i => {
      flat.push(i);
      if (i.children) recurse(i.children);
    });
  };
  recurse(items);
  return flat;
};

export interface MissingNavItems {
  tables: Table[];
  queries: Query[];
  forms: Form[];
  reports: Report[];
  pages: CustomPage[];
  total: number;
}

export const getMissingItems = (
  currentItems: NavigationItem[],
  tables: Table[],
  queries: Query[],
  forms: Form[],
  reports: Report[],
  pages: CustomPage[]
): MissingNavItems => {
  const flat = getFlatItems(currentItems);
  const missingTables = tables.filter(
    t => !t.name.startsWith('sys_') && !flat.some(i => (i.targetType === 'table' && i.targetId === t.id) || i.id === `table-${t.id}`)
  );
  const missingQueries = queries.filter(
    q => (q.type === 'SELECT' || q.type === 'UPDATE' || !q.type) && !flat.some(i => (i.targetType === 'query' && i.targetId === q.id) || i.id === `query-${q.id}`)
  );
  const missingForms = forms.filter(
    f => !flat.some(i => (i.targetType === 'form' && i.targetId === f.id) || i.id === `form-${f.id}`)
  );
  const missingReports = reports.filter(
    r => !flat.some(i => (i.targetType === 'report' && i.targetId === r.id) || i.id === `report-${r.id}`)
  );
  const missingPages = pages.filter(
    p => !flat.some(i => (i.targetType === 'custom' && i.targetId === p.id) || i.id === `page-${p.id}` || i.route === `/custom/${toKebabCase(p.name)}`)
  );

  return {
    tables: missingTables,
    queries: missingQueries,
    forms: missingForms,
    reports: missingReports,
    pages: missingPages,
    total: missingTables.length + missingQueries.length + missingForms.length + missingReports.length + missingPages.length
  };
};

export const findItemById = (id: string, items: NavigationItem[]): NavigationItem | null => {
  for (const item of items) {
    if (item.id === id) return item;
    if (item.children) {
      const found = findItemById(id, item.children);
      if (found) return found;
    }
  }
  return null;
};

export const updateItemInTree = (
  id: string,
  fields: Partial<NavigationItem>,
  items: NavigationItem[]
): NavigationItem[] => {
  return items.map(item => {
    if (item.id === id) {
      return { ...item, ...fields };
    }
    if (item.children) {
      return { ...item, children: updateItemInTree(id, fields, item.children) };
    }
    return item;
  });
};

export const moveItemToFolder = (
  itemId: string,
  targetFolderId: string | null,
  items: NavigationItem[]
): NavigationItem[] => {
  let draggedItem: NavigationItem | null = null;
  const clonedItems = cloneTree(items);

  const findAndRemove = (list: NavigationItem[]): NavigationItem[] => {
    return list.filter(item => {
      if (item.id === itemId) {
        draggedItem = item;
        return false;
      }
      if (item.children) {
        item.children = findAndRemove(item.children);
      }
      return true;
    });
  };

  const pristineList = findAndRemove(clonedItems);
  if (!draggedItem) return items;

  if (targetFolderId === null || targetFolderId === 'root') {
    return [...pristineList, draggedItem];
  }

  const insertInFolder = (list: NavigationItem[]): NavigationItem[] => {
    return list.map(item => {
      if (item.id === targetFolderId && item.type === 'folder') {
        return {
          ...item,
          children: [...(item.children || []), draggedItem!]
        };
      }
      if (item.children) {
        return {
          ...item,
          children: insertInFolder(item.children)
        };
      }
      return item;
    });
  };

  return insertInFolder(pristineList);
};

export const deleteFromTree = (id: string, items: NavigationItem[]): NavigationItem[] => {
  const filtered: NavigationItem[] = [];
  for (const item of items) {
    if (item.id === id) {
      continue;
    }
    if (item.children) {
      filtered.push({
        ...item,
        children: deleteFromTree(id, item.children)
      });
    } else {
      filtered.push(item);
    }
  }
  return filtered;
};

export const moveElementInTree = (
  id: string,
  direction: 'up' | 'down',
  items: NavigationItem[]
): NavigationItem[] => {
  const idx = items.findIndex(item => item.id === id);
  if (idx !== -1) {
    const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (nextIdx >= 0 && nextIdx < items.length) {
      const result = [...items];
      const temp = result[idx];
      result[idx] = result[nextIdx];
      result[nextIdx] = temp;
      return result;
    }
    return items;
  }

  return items.map(item => {
    if (item.children && item.children.length > 0) {
      return {
        ...item,
        children: moveElementInTree(id, direction, item.children)
      };
    }
    return item;
  });
};

export const findParentFolderId = (itemId: string, items: NavigationItem[]): string => {
  for (const item of items) {
    if (item.children && item.children.some(child => child.id === itemId)) {
      return item.id;
    }
    if (item.children) {
      const found = findParentFolderId(itemId, item.children);
      if (found !== 'root') return found;
    }
  }
  return 'root';
};

export const getAllFolders = (
  items: NavigationItem[],
  depth = 0
): { folder: NavigationItem; depth: number }[] => {
  let folders: { folder: NavigationItem; depth: number }[] = [];
  for (const item of items) {
    if (item.type === 'folder') {
      folders.push({ folder: item, depth });
      if (item.children) {
        folders = [...folders, ...getAllFolders(item.children, depth + 1)];
      }
    }
  }
  return folders;
};

export const isDescendantOf = (
  ancestorId: string,
  targetId: string,
  items: NavigationItem[]
): boolean => {
  const ancestor = findItemById(ancestorId, items);
  if (!ancestor || !ancestor.children) return false;
  if (ancestor.children.some(c => c.id === targetId)) return true;
  return ancestor.children.some(c => isDescendantOf(c.id, targetId, items));
};

export const buildInitialNavigationItems = (
  tables: Table[],
  queries: Query[],
  forms: Form[],
  reports: Report[]
): NavigationItem[] => {
  const initialItems: NavigationItem[] = [
    {
      id: 'home-dashboard',
      type: 'page',
      title: 'Cockpit / Dashboard',
      icon: 'home',
      route: '/dashboard',
      requiredRoles: ['User', 'Admin'],
      targetType: 'custom',
      translations: { de: 'Cockpit', en: 'Dashboard', fr: 'Tableau de bord' }
    }
  ];

  tables.filter(t => !t.name.startsWith('sys_')).forEach(table => {
    initialItems.push({
      id: `table-${table.id}`,
      type: 'page',
      title: table.name.replace(/_/g, ' '),
      icon: 'database',
      route: `/${table.name.toLowerCase()}`,
      requiredRoles: ['User', 'Admin'],
      targetId: table.id,
      targetType: 'table',
      translations: { de: table.name.replace(/_/g, ' '), en: table.name.replace(/_/g, ' ') }
    });
  });

  queries.filter(q => q.type === 'SELECT' || q.type === 'UPDATE' || !q.type).forEach(query => {
    initialItems.push({
      id: `query-${query.id}`,
      type: 'page',
      title: query.name,
      icon: 'search',
      route: `/queries/${toCamelCase(query.name)}`,
      requiredRoles: ['User', 'Admin'],
      targetId: query.id,
      targetType: 'query',
      translations: { de: query.name, en: query.name }
    });
  });

  forms.forEach(form => {
    initialItems.push({
      id: `form-${form.id}`,
      type: 'page',
      title: form.name,
      icon: 'form',
      route: `/form/${form.id}`,
      requiredRoles: ['User', 'Admin'],
      targetId: form.id,
      targetType: 'form',
      translations: { de: form.name, en: `${form.name} Form` }
    });
  });

  reports.forEach(report => {
    initialItems.push({
      id: `report-${report.id}`,
      type: 'page',
      title: report.name,
      icon: 'file-text',
      route: `/report/${report.id}`,
      requiredRoles: ['User', 'Admin'],
      targetId: report.id,
      targetType: 'report',
      translations: { de: report.name, en: `${report.name} Report` }
    });
  });

  return initialItems;
};

export const buildMissingNavigationItems = (missing: MissingNavItems): NavigationItem[] => {
  const newItems: NavigationItem[] = [];

  missing.tables.forEach(t => {
    newItems.push({
      id: `table-${t.id}`,
      type: 'page',
      title: t.name.replace(/_/g, ' '),
      icon: 'database',
      route: `/${t.name.toLowerCase()}`,
      requiredRoles: ['User', 'Admin'],
      targetId: t.id,
      targetType: 'table',
      translations: { de: t.name.replace(/_/g, ' '), en: t.name.replace(/_/g, ' ') }
    });
  });

  missing.queries.forEach(q => {
    newItems.push({
      id: `query-${q.id}`,
      type: 'page',
      title: q.name,
      icon: 'search',
      route: `/queries/${toCamelCase(q.name)}`,
      requiredRoles: ['User', 'Admin'],
      targetId: q.id,
      targetType: 'query',
      translations: { de: q.name, en: q.name }
    });
  });

  missing.forms.forEach(f => {
    newItems.push({
      id: `form-${f.id}`,
      type: 'page',
      title: f.name,
      icon: 'form',
      route: `/form/${f.id}`,
      requiredRoles: ['User', 'Admin'],
      targetId: f.id,
      targetType: 'form',
      translations: { de: f.name, en: `${f.name} Form` }
    });
  });

  missing.reports.forEach(r => {
    newItems.push({
      id: `report-${r.id}`,
      type: 'page',
      title: r.name,
      icon: 'file-text',
      route: `/report/${r.id}`,
      requiredRoles: ['User', 'Admin'],
      targetId: r.id,
      targetType: 'report',
      translations: { de: r.name, en: `${r.name} Report` }
    });
  });

  missing.pages.forEach(p => {
    newItems.push({
      id: `page-${p.id}`,
      type: 'page',
      title: p.name,
      icon: 'layout',
      route: `/custom/${toKebabCase(p.name)}`,
      requiredRoles: ['User', 'Admin'],
      targetId: p.id,
      targetType: 'custom',
      translations: { de: p.name, en: p.name }
    });
  });

  return newItems;
};
