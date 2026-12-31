import React from 'react';
import { navigationBadgeCount } from '../utils/navigationBadge';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  CornerUpLeft,
  FolderInput,
  Layers as LayersIcon,
  Check,
  Folder,
  Shield,
  ArrowUp,
  ArrowDown,
  Trash2
} from 'lucide-react';
import { NavigationItem } from '../../../types/index';
import { useProjectStore } from '../../../stores/useProjectStore';
import { renderNavIconComponent } from '../utils/navigationIcons';
import {
  findParentFolderId,
  isDescendantOf,
  moveItemToFolder
} from '../utils/navigationTreeUtils';

interface NavigationTreeItemProps {
  item: NavigationItem;
  depth?: number;
  menuItems: NavigationItem[];
  allFoldersList: { folder: NavigationItem; depth: number }[];
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
  expandedFolders: Record<string, boolean>;
  setExpandedFolders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  toggleFolder: (id: string) => void;
  draggedItemId: string | null;
  setDraggedItemId: (id: string | null) => void;
  dragOverFolderId: string | null;
  setDragOverFolderId: (id: string | null) => void;
  quickMoveMenuId: string | null;
  setQuickMoveMenuId: (id: string | null) => void;
  onUpdateItems: (items: NavigationItem[]) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onDeleteItem: (id: string) => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export const NavigationTreeItem: React.FC<NavigationTreeItemProps> = ({
  item,
  depth = 0,
  menuItems,
  allFoldersList,
  selectedItemId,
  setSelectedItemId,
  expandedFolders,
  setExpandedFolders,
  toggleFolder,
  draggedItemId,
  setDraggedItemId,
  dragOverFolderId,
  setDragOverFolderId,
  quickMoveMenuId,
  setQuickMoveMenuId,
  onUpdateItems,
  onMove,
  onDeleteItem,
  showMessage
}) => {
  const { t } = useTranslation();
  const isFolder = item.type === 'folder';
  const isExpanded = expandedFolders[item.id] !== false;
  const isSelected = selectedItemId === item.id;
  const isDragOverThisFolder = dragOverFolderId === item.id;
  const isCurrentlyDragged = draggedItemId === item.id;
  const parentFolderId = findParentFolderId(item.id, menuItems);
  const isInFolder = parentFolderId !== 'root';
  const badgeCount = useProjectStore(state => navigationBadgeCount(item.badgeCountQuery, state.tables));
  const isQuickMenuOpen = quickMoveMenuId === item.id;

  const handleRowClick = () => {
    setSelectedItemId(item.id);
    if (item.title.toLowerCase() === 'cms') {
      const store = useProjectStore.getState();
      if (!store.tables.find(t => t.name === 'sys_user_devices')) {
        store.addTable({
          id: crypto.randomUUID(),
          name: 'sys_user_devices',
          fields: [
            { id: crypto.randomUUID(), name: 'Id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
            { id: crypto.randomUUID(), name: 'user_id', type: 'INTEGER', allowNull: false },
            { id: crypto.randomUUID(), name: 'device_token', type: 'VARCHAR', length: 255 },
            { id: crypto.randomUUID(), name: 'platform', type: 'VARCHAR', length: 255 },
            { id: crypto.randomUUID(), name: 'last_active', type: 'TIMESTAMP' }
          ],
          data: []
        });
      }
      if (!store.tables.find(t => t.name === 'sys_user_tokens')) {
        store.addTable({
          id: crypto.randomUUID(),
          name: 'sys_user_tokens',
          fields: [
            { id: crypto.randomUUID(), name: 'Id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
            { id: crypto.randomUUID(), name: 'user_id', type: 'INTEGER', allowNull: false },
            { id: crypto.randomUUID(), name: 'token', type: 'VARCHAR', length: 255 },
            { id: crypto.randomUUID(), name: 'expires_at', type: 'TIMESTAMP' }
          ],
          data: []
        });
      }
      showMessage(
        t('navigation.tree.cms_title'),
        t('navigation.tree.cms_msg'),
        'success'
      );
    }
  };

  return (
    <div className="group flex flex-col relative">
      <div
        draggable
        onDragStart={e => {
          e.dataTransfer.setData('text/plain', item.id);
          setDraggedItemId(item.id);
        }}
        onDragOver={e => {
          e.preventDefault();
          if (isFolder && item.id !== draggedItemId) {
            setDragOverFolderId(item.id);
          }
        }}
        onDragLeave={() => {
          if (dragOverFolderId === item.id) {
            setDragOverFolderId(null);
          }
        }}
        onDrop={e => {
          e.preventDefault();
          e.stopPropagation();
          if (draggedItemId && draggedItemId !== item.id && isFolder) {
            const updated = moveItemToFolder(draggedItemId, item.id, menuItems);
            onUpdateItems(updated);
            setExpandedFolders(prev => ({ ...prev, [item.id]: true }));
            setSelectedItemId(draggedItemId);
            showMessage(
              t('navigation.tree.moved_folder_title'),
              t('navigation.tree.moved_folder_msg', { title: item.title }),
              'success'
            );
          }
          setDraggedItemId(null);
          setDragOverFolderId(null);
        }}
        onDragEnd={() => {
          setDraggedItemId(null);
          setDragOverFolderId(null);
        }}
        onClick={handleRowClick}
        className={`flex items-center justify-between p-2.5 mx-2 my-0.5 rounded-lg cursor-pointer border select-none transition-all duration-150 ${
          isCurrentlyDragged
            ? 'opacity-40 border-dashed border-sky-400 bg-sky-50'
            : isDragOverThisFolder
            ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-300 text-amber-950 font-bold scale-[1.01]'
            : isSelected
            ? 'bg-sky-50 border-sky-300 shadow-sm text-sky-950 font-medium'
            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 hover:bg-slate-50'
        }`}
        style={{ marginLeft: `${depth * 20 + 8}px` }}
      >
        <div className="flex items-center gap-2 overflow-hidden flex-1">
          <div className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-600 p-0.5" title={t('navigation.tree.drag_title')}>
            <GripVertical size={14} />
          </div>

          {isFolder ? (
            <button
              onClick={e => {
                e.stopPropagation();
                toggleFolder(item.id);
              }}
              className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition-colors"
              title={isExpanded ? t('navigation.tree.close_folder') : t('navigation.tree.open_folder')}
            >
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="w-2" />
          )}

          {renderNavIconComponent(item.icon, 16, isSelected ? 'text-sky-600' : isFolder ? 'text-amber-500' : 'text-slate-400')}

          <span className="truncate text-xs font-medium">{item.title}</span>
          <span className="text-[10px] text-slate-400 font-mono italic">({item.route})</span>

          {item.badgeCountQuery?.trim() && (
            <span className="inline-flex items-center gap-1 ml-2 px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-red-500 text-white animate-pulse shadow-sm">
              <span title={badgeCount === null ? 'Zähler nicht verfügbar' : 'Geladene Projektzeilen'}>{badgeCount ?? '—'}</span>
            </span>
          )}

          {isDragOverThisFolder && (
            <span className="ml-auto text-[10px] font-bold text-amber-700 bg-amber-200/80 px-2 py-0.5 rounded-md animate-pulse">
              {t('navigation.tree.drop_here')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 opacity-20 sm:opacity-100 group-hover:opacity-100 transition-opacity">
          {isInFolder && (
            <button
              onClick={e => {
                e.stopPropagation();
                onUpdateItems(moveItemToFolder(item.id, null, menuItems));
                showMessage(
                  t('navigation.tree.moved_root_title'),
                  t('navigation.tree.moved_root_msg', { title: item.title }),
                  'success'
                );
              }}
              className="p-1 hover:bg-sky-100 text-sky-600 rounded text-[10px] flex items-center gap-0.5"
              title={t('navigation.tree.move_out_title')}
            >
              <CornerUpLeft size={13} />
            </button>
          )}

          <div className="relative">
            <button
              onClick={e => {
                e.stopPropagation();
                setQuickMoveMenuId(isQuickMenuOpen ? null : item.id);
              }}
              className={`p-1 rounded transition-colors ${isQuickMenuOpen ? 'bg-sky-200 text-sky-800' : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'}`}
              title={t('navigation.tree.move_to_title')}
            >
              <FolderInput size={13} />
            </button>

            {isQuickMenuOpen && (
              <div
                onClick={e => e.stopPropagation()}
                className="absolute right-0 top-7 z-50 bg-white border border-slate-300 shadow-xl rounded-xl p-2 w-56 flex flex-col gap-1 text-xs animate-scale-up"
              >
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  {t('navigation.tree.move_to_header')}
                </div>

                <button
                  onClick={() => {
                    onUpdateItems(moveItemToFolder(item.id, null, menuItems));
                    setQuickMoveMenuId(null);
                    showMessage(
                      t('navigation.tree.moved_title'),
                      t('navigation.tree.moved_root_short', { title: item.title }),
                      'success'
                    );
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-slate-100 transition-colors ${!isInFolder ? 'bg-sky-50 font-bold text-sky-700' : 'text-slate-700'}`}
                >
                  <span className="flex items-center gap-1.5">
                    <LayersIcon size={12} className="text-slate-500" />
                    {t('navigation.tree.root_label')}
                  </span>
                  {!isInFolder && <Check size={12} className="text-sky-600" />}
                </button>

                {allFoldersList
                  .filter(({ folder }) => {
                    if (folder.id === item.id) return false;
                    if (isFolder && isDescendantOf(item.id, folder.id, menuItems)) return false;
                    return true;
                  })
                  .map(({ folder }) => {
                    const isCurrentParent = parentFolderId === folder.id;
                    return (
                      <button
                        key={folder.id}
                        onClick={() => {
                          onUpdateItems(moveItemToFolder(item.id, folder.id, menuItems));
                          setExpandedFolders(prev => ({ ...prev, [folder.id]: true }));
                          setQuickMoveMenuId(null);
                          showMessage(
                            t('navigation.tree.moved_title'),
                            t('navigation.tree.moved_into_folder', { title: item.title, folder: folder.title }),
                            'success'
                          );
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-sky-50 transition-colors ${isCurrentParent ? 'bg-sky-50 font-bold text-sky-700' : 'text-slate-700'}`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <Folder size={12} className="text-amber-500 shrink-0" />
                          <span className="truncate">{folder.title}</span>
                        </span>
                        {isCurrentParent && <Check size={12} className="text-sky-600 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {item.requiredRoles.length > 0 && (
            <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold font-mono bg-amber-50 text-amber-800 border border-amber-200">
              <Shield size={8} className="mr-0.5" />
              {item.requiredRoles.length} R
            </span>
          )}

          <button
            onClick={e => {
              e.stopPropagation();
              onMove(item.id, 'up');
            }}
            className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded"
            title={t('navigation.tree.move_up')}
          >
            <ArrowUp size={12} />
          </button>
          <button
            onClick={e => {
              e.stopPropagation();
              onMove(item.id, 'down');
            }}
            className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded"
            title={t('navigation.tree.move_down')}
          >
            <ArrowDown size={12} />
          </button>
          <button
            onClick={e => {
              e.stopPropagation();
              onDeleteItem(item.id);
            }}
            className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded transition-colors"
            title={t('navigation.tree.delete')}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {isFolder &&
        isExpanded &&
        item.children &&
        item.children.map(child => (
          <NavigationTreeItem
            key={child.id}
            item={child}
            depth={depth + 1}
            menuItems={menuItems}
            allFoldersList={allFoldersList}
            selectedItemId={selectedItemId}
            setSelectedItemId={setSelectedItemId}
            expandedFolders={expandedFolders}
            setExpandedFolders={setExpandedFolders}
            toggleFolder={toggleFolder}
            draggedItemId={draggedItemId}
            setDraggedItemId={setDraggedItemId}
            dragOverFolderId={dragOverFolderId}
            setDragOverFolderId={setDragOverFolderId}
            quickMoveMenuId={quickMoveMenuId}
            setQuickMoveMenuId={setQuickMoveMenuId}
            onUpdateItems={onUpdateItems}
            onMove={onMove}
            onDeleteItem={onDeleteItem}
            showMessage={showMessage}
          />
        ))}
    </div>
  );
};
