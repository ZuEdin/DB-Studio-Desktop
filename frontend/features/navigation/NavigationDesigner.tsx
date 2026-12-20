import React from 'react';
import {
  FolderPlus,
  Plus,
  Layers,
  Database,
  Sliders,
  ShieldAlert,
  Sparkles,
  Command,
  RefreshCw
} from 'lucide-react';
import { Table, Query, Report, Form, BackendConfig } from '../../types/index';
import { useNavigationDesigner } from './hooks/useNavigationDesigner';
import { moveItemToFolder } from './utils/navigationTreeUtils';
import { NavigationToolbox } from './components/NavigationToolbox';
import { NavigationTreeItem } from './components/NavigationTreeItem';
import { NavigationInspector } from './components/NavigationInspector';
import { NavigationCommandPalette } from './components/NavigationCommandPalette';

interface NavigationDesignerProps {
  tables: Table[];
  queries: Query[];
  reports: Report[];
  forms: Form[];
  backendConfig: BackendConfig;
  onUpdateBackendConfig: (config: BackendConfig) => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export const NavigationDesigner: React.FC<NavigationDesignerProps> = ({
  tables,
  queries,
  reports,
  forms,
  backendConfig,
  onUpdateBackendConfig,
  showMessage
}) => {
  const nav = useNavigationDesigner({
    tables,
    queries,
    reports,
    forms,
    backendConfig,
    onUpdateBackendConfig,
    showMessage
  });

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-100 text-slate-800 relative">
      {/* Header with metadata, command palette and layout buttons */}
      <div className="bg-white border-b border-slate-300 p-4 shrink-0 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles size={18} className="text-yellow-500 fill-yellow-100" />
              Navigations- &amp; Menü-Designer
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hierarchische Menüs mit Drag &amp; Drop, Ordnern, Rollenberechtigungen, Formular-Verknüpfungen und dynamischen Badges gestalten.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {nav.missingInfo.total > 0 && (
              <button
                onClick={nav.handleSyncAllMissing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
                title="Fügt alle neu erstellten Tabellen, Formulare, Abfragen und Berichte automatisch ein"
              >
                <RefreshCw size={13} />
                <span>{nav.missingInfo.total} fehlende synchronisieren</span>
              </button>
            )}

            <button
              onClick={() => nav.setIsCommandPaletteOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-300 hover:bg-slate-100 text-xs font-semibold rounded-lg text-slate-600 transition-all shadow-sm cursor-pointer"
              title="Cmd + K oder STRG + K drücken"
            >
              <Command size={14} className="text-slate-500" />
              <span>Suche Palette</span>
              <span className="hidden sm:inline bg-slate-200 text-slate-500 text-[10px] px-1.5 py-0.5 rounded font-mono">Strg + K</span>
            </button>
            <button
              onClick={nav.addFolder}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 border border-sky-300 text-sky-700 hover:bg-sky-100 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <FolderPlus size={14} />
              Ordner
            </button>
            <button
              onClick={nav.addCustomLink}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-100 text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Plus size={14} />
              Eigene Seite
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-3 flex flex-col md:flex-row md:items-center gap-3">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
            <Layers size={14} className="text-sky-500" />
            Shell-Layout Preset (Navigationstyp):
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => nav.handleLayoutChange('sidebar')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                nav.selectedLayout === 'sidebar'
                  ? 'bg-sky-600 border-sky-700 text-white shadow'
                  : 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Database size={13} />
              Modern Sidebar
            </button>
            <button
              onClick={() => nav.handleLayoutChange('top_nav')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                nav.selectedLayout === 'top_nav'
                  ? 'bg-sky-600 border-sky-700 text-white shadow'
                  : 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Sliders size={13} />
              Top Navigation Dropdown
            </button>
            <button
              onClick={() => nav.handleLayoutChange('double_rail')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                nav.selectedLayout === 'double_rail'
                  ? 'bg-sky-600 border-sky-700 text-white shadow'
                  : 'bg-white border-slate-300 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Layers size={13} />
              Double Rail
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Areas split 3 columns */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <NavigationToolbox
          forms={forms}
          tables={tables}
          queries={queries}
          reports={reports}
          pages={nav.pages}
          selectedItem={nav.selectedItem}
          onAddToolboxItem={nav.handleAddToolboxItem}
        />

        {/* Center Canvas */}
        <div className="flex-1 flex flex-col bg-slate-100 overflow-y-auto">
          <div className="p-3 border-b border-slate-200 bg-white shrink-0 flex items-center justify-between">
            <span className="font-bold text-xs text-slate-700 uppercase tracking-wider">
              Aktive Navigationsstruktur (Sidebar &amp; Menü-Hierarchie)
            </span>
            <span className="text-xs text-slate-400">
              💡 Tipp: Ziehen Sie Elemente einfach per Drag &amp; Drop auf einen Ordner!
            </span>
          </div>

          <div className="flex-1 p-4 flex flex-col">
            {nav.menuItems.length === 0 ? (
              <div className="my-auto p-12 text-center max-w-sm mx-auto border-2 border-dashed border-slate-300 rounded-xl bg-white shadow">
                <ShieldAlert className="mx-auto text-slate-400 mb-2" size={32} />
                <span className="text-sm font-bold block text-slate-700">Navigations-Menü ist leer</span>
                <span className="text-xs text-slate-500 mt-1 block">
                  Fügen Sie Ordner oder vorhandene Seiten über das linke Panel hinzu oder klicken Sie oben auf „Ordner“ / „Eigene Seite“.
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-0.5 max-w-3xl w-full mx-auto bg-slate-50 p-3 rounded-xl border border-slate-200 shadow-sm min-h-[400px]">
                {nav.menuItems.map(item => (
                  <NavigationTreeItem
                    key={item.id}
                    item={item}
                    depth={0}
                    menuItems={nav.menuItems}
                    allFoldersList={nav.allFoldersList}
                    selectedItemId={nav.selectedItemId}
                    setSelectedItemId={nav.setSelectedItemId}
                    expandedFolders={nav.expandedFolders}
                    setExpandedFolders={nav.setExpandedFolders}
                    toggleFolder={nav.toggleFolder}
                    draggedItemId={nav.draggedItemId}
                    setDraggedItemId={nav.setDraggedItemId}
                    dragOverFolderId={nav.dragOverFolderId}
                    setDragOverFolderId={nav.setDragOverFolderId}
                    quickMoveMenuId={nav.quickMoveMenuId}
                    setQuickMoveMenuId={nav.setQuickMoveMenuId}
                    onUpdateItems={nav.handleUpdateItems}
                    onMove={nav.handleMove}
                    onDeleteItem={nav.handleDeleteItem}
                    showMessage={showMessage}
                  />
                ))}

                <div
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    if (nav.draggedItemId) {
                      nav.handleUpdateItems(moveItemToFolder(nav.draggedItemId, null, nav.menuItems));
                      nav.setSelectedItemId(nav.draggedItemId);
                      showMessage('Auf Hauptebene verschoben', 'Element wurde erfolgreich auf die Hauptebene (Root) gelegt.', 'success');
                    }
                    nav.setDraggedItemId(null);
                    nav.setDragOverFolderId(null);
                  }}
                  onClick={() =>
                    nav.selectedItemId && nav.handleUpdateItems(moveItemToFolder(nav.selectedItemId, null, nav.menuItems))
                  }
                  className="mt-4 border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50/60 p-3 rounded-xl text-center text-xs text-slate-500 hover:text-sky-800 cursor-pointer select-none font-medium transition-all"
                >
                  📥 Element hier ablegen oder anklicken, um es auf die Hauptebene (Root) zu verschieben
                </div>
              </div>
            )}
          </div>
        </div>

        <NavigationInspector
          selectedItem={nav.selectedItem}
          menuItems={nav.menuItems}
          allFoldersList={nav.allFoldersList}
          availableRoles={nav.availableRoles}
          inspectorTab={nav.inspectorTab}
          setInspectorTab={nav.setInspectorTab}
          setExpandedFolders={nav.setExpandedFolders}
          onUpdateItems={nav.handleUpdateItems}
          showMessage={showMessage}
        />
      </div>

      <NavigationCommandPalette
        isOpen={nav.isCommandPaletteOpen}
        onClose={() => nav.setIsCommandPaletteOpen(false)}
        commandSearch={nav.commandSearch}
        setCommandSearch={nav.setCommandSearch}
        filteredSearchList={nav.filteredSearchList}
        showMessage={showMessage}
      />
    </div>
  );
};
