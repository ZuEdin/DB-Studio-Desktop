import React from 'react';
import {
  Sparkles,
  FolderInput,
  Folder,
  UserCheck,
  Globe,
  HelpCircle
} from 'lucide-react';
import { NavigationItem } from '../../../types/index';
import { AVAILABLE_NAV_ICONS } from '../utils/navigationIcons';
import {
  updateItemInTree,
  findParentFolderId,
  getAllFolders,
  isDescendantOf,
  moveItemToFolder
} from '../utils/navigationTreeUtils';

interface NavigationInspectorProps {
  selectedItem: NavigationItem | null;
  menuItems: NavigationItem[];
  allFoldersList: { folder: NavigationItem; depth: number }[];
  availableRoles: string[];
  inspectorTab: 'general' | 'power_ups';
  setInspectorTab: (tab: 'general' | 'power_ups') => void;
  setExpandedFolders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  onUpdateItems: (items: NavigationItem[]) => void;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export const NavigationInspector: React.FC<NavigationInspectorProps> = ({
  selectedItem,
  menuItems,
  allFoldersList,
  availableRoles,
  inspectorTab,
  setInspectorTab,
  setExpandedFolders,
  onUpdateItems,
  showMessage
}) => {
  return (
    <div className="w-80 border-l border-slate-300 bg-white flex flex-col shrink-0 overflow-y-auto">
      <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
        <button
          onClick={() => setInspectorTab('general')}
          className={`flex-1 py-2 text-center text-xs font-bold transition-all ${
            inspectorTab === 'general'
              ? 'bg-white text-slate-800 border-b-2 border-slate-800 font-extrabold shadow-sm rounded-t'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Allgemein
        </button>
        <button
          onClick={() => setInspectorTab('power_ups')}
          className={`flex-1 py-1 px-1 text-center text-[11px] font-bold transition-all relative ${
            inspectorTab === 'power_ups'
              ? 'bg-white text-purple-900 border-b-2 border-purple-600 font-extrabold shadow-sm rounded-t'
              : 'text-slate-500 hover:text-purple-600'
          }`}
        >
          <Sparkles className="inline mr-1 text-yellow-500 fill-yellow-200" size={12} />
          Power-Ups
        </button>
      </div>

      {selectedItem ? (
        <div className="p-4 flex flex-col gap-4">
          {inspectorTab === 'general' ? (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-600">Menü-Beschriftung (Label)</label>
                <input
                  type="text"
                  value={selectedItem.title}
                  onChange={e => onUpdateItems(updateItemInTree(selectedItem.id, { title: e.target.value }, menuItems))}
                  className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white text-slate-800 outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-600">Routen-Pfad (Relative URL)</label>
                <input
                  type="text"
                  value={selectedItem.route}
                  disabled={selectedItem.type === 'folder'}
                  onChange={e => onUpdateItems(updateItemInTree(selectedItem.id, { route: e.target.value }, menuItems))}
                  className={`w-full text-xs p-2 rounded-lg border text-slate-800 outline-none focus:border-sky-500 ${
                    selectedItem.type === 'folder'
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-white border-slate-300'
                  }`}
                />
              </div>

              {(selectedItem.type === 'page' || selectedItem.type === 'folder') && (
                <div className="flex flex-col gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <FolderInput size={13} className="text-amber-500" />
                      Ordner-Zugehörigkeit
                    </label>
                    {findParentFolderId(selectedItem.id, menuItems) !== 'root' && (
                      <button
                        onClick={() => {
                          onUpdateItems(moveItemToFolder(selectedItem.id, null, menuItems));
                          showMessage('Auf Hauptebene verschoben', `"${selectedItem.title}" liegt nun auf der Hauptebene.`, 'success');
                        }}
                        className="text-[10px] text-sky-700 hover:text-sky-900 font-bold underline"
                      >
                        Auf Hauptebene
                      </button>
                    )}
                  </div>

                  <select
                    className="w-full text-xs p-2 bg-white rounded-lg border border-slate-300 outline-none focus:border-sky-500 text-slate-800 font-medium"
                    onChange={e => {
                      const targetId = e.target.value === 'root' ? null : e.target.value;
                      onUpdateItems(moveItemToFolder(selectedItem.id, targetId, menuItems));
                      if (targetId) {
                        setExpandedFolders(prev => ({ ...prev, [targetId]: true }));
                      }
                      showMessage('Ordner geändert', 'Zugehörigkeit wurde aktualisiert.', 'success');
                    }}
                    value={findParentFolderId(selectedItem.id, menuItems)}
                  >
                    <option value="root">📂 Hauptmenü (Hauptebene / Root)</option>
                    {getAllFolders(menuItems)
                      .filter(({ folder }) => {
                        if (folder.id === selectedItem.id) return false;
                        if (selectedItem.type === 'folder' && isDescendantOf(selectedItem.id, folder.id, menuItems)) return false;
                        return true;
                      })
                      .map(({ folder, depth }) => (
                        <option key={folder.id} value={folder.id}>
                          {'\u00A0'.repeat(depth * 3)} 📁 {depth > 0 ? '↳ ' : ''}
                          {folder.title}
                        </option>
                      ))}
                  </select>

                  {allFoldersList.length > 0 && (
                    <div className="flex flex-col gap-1 mt-1">
                      <span className="text-[10px] text-slate-400 font-semibold uppercase">Schnellzuweisung:</span>
                      <div className="flex flex-wrap gap-1">
                        {allFoldersList
                          .filter(({ folder }) => folder.id !== selectedItem.id && !isDescendantOf(selectedItem.id, folder.id, menuItems))
                          .map(({ folder }) => (
                            <button
                              key={folder.id}
                              onClick={() => {
                                onUpdateItems(moveItemToFolder(selectedItem.id, folder.id, menuItems));
                                setExpandedFolders(prev => ({ ...prev, [folder.id]: true }));
                                showMessage('In Ordner verschoben', `"${selectedItem.title}" wurde in "${folder.title}" abgelegt.`, 'success');
                              }}
                              className="text-[10px] bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-slate-700 px-2 py-1 rounded-md flex items-center gap-1 font-medium transition-all"
                            >
                              <Folder size={10} className="text-amber-500" />
                              <span>In "{folder.title}"</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-slate-600 mb-1">Menü-Symbol (Icon)</label>
                <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg">
                  {AVAILABLE_NAV_ICONS.map(i => {
                    const isSelected = selectedItem.icon === i.name;
                    return (
                      <button
                        key={i.name}
                        onClick={() => onUpdateItems(updateItemInTree(selectedItem.id, { icon: i.name }, menuItems))}
                        className={`p-2 rounded-lg border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-sky-100 border-sky-400 text-sky-800 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-500'
                        }`}
                        title={i.label}
                      >
                        <i.icon size={16} />
                        <span className="text-[8px] truncate max-w-full text-slate-500">{i.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 border-t border-slate-200 pt-3">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <UserCheck size={14} className="text-slate-500" />
                  Sichtbarkeit & Rollen (Userlevels)
                </span>
                <p className="text-[10px] leading-normal font-medium text-slate-500 mb-1">
                  Zuweisung der Sichtbarkeit an Admin, Editor, etc.
                </p>

                <div className="flex flex-col gap-1 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  {availableRoles.map(role => {
                    const isChecked = selectedItem.requiredRoles.includes(role);
                    return (
                      <label
                        key={role}
                        className="flex items-center justify-between text-xs text-slate-700 hover:text-slate-900 cursor-pointer select-none p-1 rounded hover:bg-slate-100/60"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={e => {
                              let newRoles = [...selectedItem.requiredRoles];
                              if (e.target.checked) {
                                newRoles.push(role);
                              } else {
                                newRoles = newRoles.filter(r => r !== role);
                              }
                              onUpdateItems(updateItemInTree(selectedItem.id, { requiredRoles: newRoles }, menuItems));
                            }}
                            className="rounded text-sky-600 focus:ring-sky-500"
                          />
                          <span className="font-medium">{role}</span>
                        </span>
                        {role === 'Admin' && <span className="text-[9px] bg-red-100 text-red-800 font-bold px-1.5 py-0.5 rounded">Vollzugriff</span>}
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex flex-col gap-2">
                <span className="font-bold text-xs text-purple-900 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-purple-600" />
                  Dynamische Badges (Counter)
                </span>
                <p className="text-[11px] text-purple-700 leading-relaxed">
                  Lassen Sie Menüpunkte wie "Offene Bestellungen" mit einer dynamischen Anzahl oder Warn-Plakette pulsieren.
                </p>
                <div className="flex flex-col gap-1 mt-1">
                  <label className="text-[10px] font-bold text-purple-900 uppercase">Zähler-Abfrage / Bedingung</label>
                  <input
                    type="text"
                    placeholder="Z. B. SELECT COUNT(*) FROM orders WHERE status='open'"
                    value={selectedItem.badgeCountQuery || ''}
                    onChange={e => onUpdateItems(updateItemInTree(selectedItem.id, { badgeCountQuery: e.target.value }, menuItems))}
                    className="w-full text-xs p-2 rounded-lg border border-purple-300 bg-white text-slate-800 outline-none focus:border-purple-500 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-teal-50 rounded-xl border border-teal-200 flex flex-col gap-2">
                <span className="font-bold text-xs text-teal-900 flex items-center gap-1.5">
                  <Globe size={14} className="text-teal-600" />
                  Mehrsprachigkeit (i18n)
                </span>
                <p className="text-[11px] text-teal-700 leading-relaxed">
                  Lokalisierte Bezeichnungen für mehrsprachige Benutzer-Oberflächen.
                </p>
                <div className="flex flex-col gap-2 mt-1">
                  {(['de', 'en', 'fr'] as const).map(lang => (
                    <div key={lang} className="flex flex-col gap-0.5">
                      <label className="text-[10px] font-bold text-teal-900">
                        {lang === 'de' ? 'Deutsch (DE)' : lang === 'en' ? 'Englisch (EN)' : 'Französisch (FR)'}
                      </label>
                      <input
                        type="text"
                        placeholder={lang === 'de' ? 'Z. B. Übersicht' : lang === 'en' ? 'Z. B. Overview' : 'Z. B. Tableau de bord'}
                        value={selectedItem.translations?.[lang] || ''}
                        onChange={e => {
                          const currentTrans = selectedItem.translations || {};
                          onUpdateItems(
                            updateItemInTree(
                              selectedItem.id,
                              { translations: { ...currentTrans, [lang]: e.target.value } },
                              menuItems
                            )
                          );
                        }}
                        className="w-full text-xs p-1.5 rounded-lg border border-teal-300 bg-white text-slate-800 outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="p-8 text-center text-slate-400 my-auto">
          <HelpCircle className="mx-auto mb-1 text-slate-300" size={24} />
          <span className="text-xs">
            Wählen Sie ein Navigations-Element aus dem Baum aus, um die Eigenschaften (Titel, Route, AD-Gruppen und Rollensichtbarkeit) anzupassen.
          </span>
        </div>
      )}
    </div>
  );
};
