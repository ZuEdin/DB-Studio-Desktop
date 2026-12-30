import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Project, DbType } from '../../types/index';
import { useProjectStore } from '../../stores/useProjectStore';
import { useUIStore } from '../../stores/useUIStore';
import { useConfigStore } from '../../stores/useConfigStore';
import { useWorkspaceTabsStore } from '../../stores/useWorkspaceTabsStore';
import { getAllProjects, requireFullProject, deleteProjectFromStorage, saveProjectToStorage, updateProjectScope } from '../../services/storageService';
import { isTauriRuntime } from '../../services/tauriIpc';
import { exitDesktopApp } from '../../services/windowControlService';
import { BackstageNavSidebar, BackstageTabType } from './components/BackstageNavSidebar';
import { StartseiteTab } from './components/StartseiteTab';
import { NeuTab } from './components/NeuTab';
import { OeffnenTab } from './components/OeffnenTab';
import { InfoTab } from './components/InfoTab';
import { UeberDbStudioTab } from './components/UeberDbStudioTab';
import { KontoTab } from './components/KontoTab';
import { OptionenTab } from './components/OptionenTab';
import { ExportTab } from './components/ExportTab';
import { FeedbackBugReportTab } from './components/FeedbackBugReportTab';
import { NewDatabaseModal, NewDatabaseOptions } from './components/NewDatabaseModal';
import { createTableFromTemplate, getAllTemplates } from '../../services/tableTemplateService';
import { getTemplates } from '../../data/templates/index';
import { externalTemplateService } from '../../services/externalTemplateService';
import { findEducationTemplateById } from '../../data/educationTemplates';

interface AccessBackstageViewProps {
  onCloseBackstage?: () => void;
}

export const AccessBackstageView: React.FC<AccessBackstageViewProps> = ({
  onCloseBackstage,
}) => {
  const { t } = useTranslation();
  const store = useProjectStore();
  const ui = useUIStore();
  
  const [projects, setProjects] = useState<Project[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('access_pinned_projects');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [activeSubTab, setActiveSubTab] = useState<BackstageTabType>(
    ui.backstageActiveTab || 'startseite'
  );
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  const hasActiveProject = Boolean(store.projectId);
  const hideRecentOnStart = useConfigStore((s) => s.config.privacy?.hideRecentProjectsOnStart ?? false);
  const workspaceProfile = useWorkspaceTabsStore((s) => s.workspaceProfile);
  const visibleStartProjects =
    hideRecentOnStart || workspaceProfile === 'education' ? [] : projects;

  // Load all projects from IndexedDB
  const refreshProjects = async () => {
    try {
      const list = await getAllProjects();
      setProjects(list);
    } catch (e) {
      console.error("Failed to load projects from IndexedDB", e);
    }
  };

  useEffect(() => {
    refreshProjects();
  }, []);

  // Sync sub tab with UI store
  useEffect(() => {
    if (ui.backstageActiveTab) {
      setActiveSubTab(ui.backstageActiveTab);
    }
  }, [ui.backstageActiveTab]);

  // Handle ESC key to exit backstage when project is active
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hasActiveProject) {
        if (onCloseBackstage) {
          onCloseBackstage();
        } else {
          ui.setIsBackstageOpen(false);
          if (ui.activeTab === 'file') {
            ui.setActiveTab('home');
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasActiveProject, onCloseBackstage, ui]);

  // Toggle Pin Favorite
  const handleTogglePin = (id: string) => {
    setPinnedIds((prev) => {
      const updated = prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
      try {
        localStorage.setItem('access_pinned_projects', JSON.stringify(updated));
      } catch (e) {
        console.warn("Could not save pinned projects", e);
      }
      return updated;
    });
  };

  // Open existing project
  const handleOpenProject = async (id: string) => {
    try {
      const proj = await requireFullProject(id);
      if (proj) {
        store.loadProject(proj);
        ui.setIsBackstageOpen(false);
        ui.setActiveTab('home');
        const loadedTables = proj.data?.tables || [];
        if (loadedTables.length > 0) {
          ui.setCurrentView({ type: 'table_data', tableId: loadedTables[0].id });
        } else {
          ui.setCurrentView({ type: 'welcome' });
        }
        ui.addToast(t('fileOptions.opened'), 'success');
        if (onCloseBackstage) onCloseBackstage();
      } else {
        ui.addToast(t('fileOptions.notFound'), 'error');
      }
    } catch (e) {
      console.error("Failed to open project", e);
      ui.addToast(t('fileOptions.openError'), 'error');
    }
  };

  // Create new blank database
  const handleCreateDatabase = async (
    name: string,
    dbType: DbType,
    language: 'csharp' | 'typescript' | 'php' | 'python',
    isCloud?: boolean,
    options?: NewDatabaseOptions
  ) => {
    setIsNewModalOpen(false);
    try {
      const newId = crypto.randomUUID();
      const defaultTableId = crypto.randomUUID();
      const mode = options?.initialMode || 'design_first';

      const initialTable = {
        id: defaultTableId,
        name: 'Tabelle1',
        description: 'Standard-Tabelle',
        fields: [
          {
            id: crypto.randomUUID(),
            name: 'ID',
            type: 'INTEGER' as const,
            isPrimaryKey: true,
            isAutoIncrement: true,
            comment: 'AutoWert Primärschlüssel',
          },
          {
            id: crypto.randomUUID(),
            name: 'Feld1',
            type: 'VARCHAR' as const,
            length: 255,
            comment: 'Kurzer Text',
          },
        ],
        data: [
          { ID: 1, Feld1: 'Beispieldatensatz 1' },
          { ID: 2, Feld1: 'Beispieldatensatz 2' },
        ],
      };

      const settingsTableId = crypto.randomUUID();
      const starterTables = [
        {
          id: defaultTableId,
          name: 'Kunden',
          description: 'Kundenstamm',
          fields: [
            { id: crypto.randomUUID(), name: 'ID', type: 'INTEGER' as const, isPrimaryKey: true, isAutoIncrement: true },
            { id: crypto.randomUUID(), name: 'Name', type: 'VARCHAR' as const, length: 200, required: true },
            { id: crypto.randomUUID(), name: 'Email', type: 'VARCHAR' as const, length: 255 },
            { id: crypto.randomUUID(), name: 'Aktiv', type: 'BOOLEAN' as const },
          ],
          data: [{ ID: 1, Name: 'Muster GmbH', Email: 'kontakt@muster.de', Aktiv: true }],
        },
        {
          id: settingsTableId,
          name: 'Einstellungen',
          description: 'Systemkonfiguration',
          fields: [
            { id: crypto.randomUUID(), name: 'ID', type: 'INTEGER' as const, isPrimaryKey: true, isAutoIncrement: true },
            { id: crypto.randomUUID(), name: 'Schluessel', type: 'VARCHAR' as const, length: 120, required: true },
            { id: crypto.randomUUID(), name: 'Wert', type: 'VARCHAR' as const, length: 500 },
          ],
          data: [{ ID: 1, Schluessel: 'AppName', Wert: name }],
        },
      ];

      const tables =
        mode === 'empty'
          ? []
          : mode === 'starter_schema'
          ? starterTables
          : [initialTable];

      const records: Record<string, any[]> = {};
      if (mode === 'starter_schema') {
        records[defaultTableId] = starterTables[0].data;
        records[settingsTableId] = starterTables[1].data;
      } else if (mode !== 'empty') {
        records[defaultTableId] = [
          { ID: 1, Feld1: 'Beispieldatensatz 1' },
          { ID: 2, Feld1: 'Beispieldatensatz 2' },
        ];
      }

      const newProject: Project = {
        id: newId,
        name,
        isCloud: Boolean(isCloud),
        lastModified: Date.now(),
        data: {
          tables,
          relationships: [],
          queries: [],
          forms: [],
          reports: [],
          charts: [],
          workflows: [],
          records,
          layout: [],
          tableGroups: [],
          backendConfig: {
            dbType,
            language: language === 'csharp' ? 'dotnet' : (language === 'typescript' ? 'nodejs' : (language as any)),
            backendVersion: language === 'csharp' ? '10.0' : undefined,
            projectName: name,
            port: 5000,
            dbConnection: '',
            useSwagger: options?.useSwagger ?? true,
            frontendFramework: options?.frontendFramework || 'react',
            frontendColors: options?.frontendColors,
            ...(options?.useAuth ? { authConfig: { useUserLogin: true, enableRegistration: true } as any } : {}),
          },
        },
      };

      // 1. Save directly to IndexedDB
      await saveProjectToStorage(newProject);
      // 2. Load into state
      store.loadProject(newProject);

      ui.setIsBackstageOpen(false);
      ui.setActiveTab('home');
      if (mode === 'empty') {
        ui.setCurrentView({ type: 'welcome' } as any);
      } else if (mode === 'design_first') {
        ui.setCurrentView({ type: 'table_edit', tableId: defaultTableId });
      } else {
        ui.setCurrentView({ type: 'table_data', tableId: defaultTableId });
      }
      ui.addToast(`Datenbank "${name}" (${dbType} · ${isCloud ? 'Cloud Workspace' : 'Lokal'}) erstellt und geöffnet.`, 'success');
      if (onCloseBackstage) onCloseBackstage();
      refreshProjects();
    } catch (e) {
      console.error("Failed to create database", e);
      ui.addToast("Fehler beim Erstellen der Datenbank.", 'error');
    }
  };

  const handleToggleScope = async (id: string, newIsCloud: boolean) => {
    try {
      await updateProjectScope(id, newIsCloud);
      ui.addToast(
        newIsCloud
          ? t('fileOptions.cloudSet')
          : t('fileOptions.privateSet'),
        'info'
      );
      refreshProjects();
    } catch (e) {
      console.error('Failed to update project scope', e);
      ui.addToast(t('fileOptions.storageError'), 'error');
    }
  };

  // Create from business template or single table template
  const handleApplyTemplate = async (templateId: string, templateName: string) => {
    try {
      const newId = crypto.randomUUID();
      const eduTemplate = findEducationTemplateById(templateId);
      const projectTemplates = externalTemplateService.getAllAvailableProjectTemplates('de');
      const projTemplate = projectTemplates.find(t => t.id === templateId);

      let newProject: Project;

      if (eduTemplate) {
        const recordsObj: Record<string, any[]> = {};
        eduTemplate.tables.forEach((tbl) => {
          recordsObj[tbl.id] = tbl.data || [];
        });
        newProject = {
          id: newId,
          name: eduTemplate.name,
          lastModified: Date.now(),
          data: {
            tables: eduTemplate.tables,
            relationships: eduTemplate.relationships,
            queries: [],
            forms: [],
            reports: [],
            charts: [],
            workflows: [],
            records: recordsObj,
            layout: [],
            tableGroups: [],
            backendConfig: {
              dbType: DbType.SQLite,
              language: 'python',
              projectName: eduTemplate.name,
              port: 5000,
              dbConnection: '',
              useSwagger: true,
              frontendFramework: 'react',
            },
          },
        };
      } else if (projTemplate) {
        // Full project template with multiple tables, forms, reports, relationships, etc.
        const recordsObj: Record<string, any[]> = {};
        (projTemplate.data.tables || []).forEach(tbl => {
          recordsObj[tbl.id] = tbl.data || [];
        });

        newProject = {
          id: newId,
          name: projTemplate.name,
          lastModified: Date.now(),
          data: {
            tables: projTemplate.data.tables || [],
            relationships: projTemplate.data.relationships || [],
            queries: projTemplate.data.queries || [],
            forms: projTemplate.data.forms || [],
            reports: projTemplate.data.reports || [],
            charts: projTemplate.data.charts || [],
            workflows: projTemplate.data.workflows || [],
            records: recordsObj,
            layout: projTemplate.data.layout || [],
            tableGroups: projTemplate.data.tableGroups || [],
            backendConfig: projTemplate.data.backendConfig || {
              dbType: DbType.SQL,
              language: 'dotnet',
              projectName: projTemplate.name,
              port: 5000,
              dbConnection: '',
              useSwagger: true,
              frontendFramework: 'react',
            },
          },
        };
      } else {
        // Single table template fallback
        const allTemplates = getAllTemplates();
        const matched = allTemplates.find(t => t.id === templateId) || allTemplates[0];
        const table = matched ? createTableFromTemplate(matched, [], true) : {
          id: crypto.randomUUID(),
          name: templateName,
          description: 'Aus Vorlage erstellt',
          fields: [
            { id: crypto.randomUUID(), name: 'ID', type: 'INTEGER' as const, isPrimaryKey: true, isAutoIncrement: true },
            { id: crypto.randomUUID(), name: 'Titel', type: 'VARCHAR' as const, length: 255 }
          ],
          data: []
        };

        newProject = {
          id: newId,
          name: templateName,
          lastModified: Date.now(),
          data: {
            tables: [table],
            relationships: [],
            queries: [],
            forms: [],
            reports: [],
            charts: [],
            workflows: [],
            records: {
              [table.id]: table.data || []
            },
            layout: [],
            tableGroups: [],
            backendConfig: {
              dbType: DbType.SQLite,
              language: 'dotnet',
              projectName: templateName,
              port: 5000,
              dbConnection: '',
              useSwagger: true,
              frontendFramework: 'react',
            },
          },
        };
      }

      await saveProjectToStorage(newProject);
      store.loadProject(newProject);

      ui.setIsBackstageOpen(false);
      ui.setActiveTab('home');
      const loadedTables = useProjectStore.getState().tables;
      if (loadedTables && loadedTables.length > 0) {
        ui.setCurrentView({ type: 'table_data', tableId: loadedTables[0].id });
      } else {
        ui.setCurrentView({ type: 'welcome' });
      }
      ui.addToast(`Vorlage "${newProject.name}" erfolgreich importiert.`, 'success');
      if (onCloseBackstage) onCloseBackstage();
      refreshProjects();
    } catch (e) {
      console.error("Failed to apply template", e);
      ui.addToast("Fehler beim Laden der Vorlage.", 'error');
    }
  };

  // Delete project
  const handleDeleteProject = async (id: string) => {
    ui.setConfirmationModal({
      title: t('fileOptions.deleteTitle'),
      message: t('fileOptions.deleteMessage'),
      confirmClass: "bg-red-600 hover:bg-red-700 text-white font-bold",
      confirmText: t('backstage.home.row_delete'),
      onConfirm: async () => {
        try {
          await deleteProjectFromStorage(id);
          ui.addToast(t('fileOptions.deleted'), 'warning');
          refreshProjects();
        } catch (e) {
          ui.addToast(t('fileOptions.deleteFailed'), 'error');
        }
      },
    });
  };

  // Duplicate project
  const handleDuplicateProject = async (project: Project) => {
    try {
      const newId = crypto.randomUUID();
      const duplicate: Project = {
        ...await requireFullProject(project.id),
        id: newId,
        name: t('fileOptions.copy', { name: project.name }),
        lastModified: Date.now(),
      };
      await saveProjectToStorage(duplicate);
      ui.addToast(t('fileOptions.duplicated', { name: duplicate.name }), 'success');
      refreshProjects();
    } catch (e) {
      ui.addToast(t('fileOptions.duplicateError'), 'error');
    }
  };

  // Rename project
  const handleRenameProject = (id: string, currentName: string) => {
    ui.setNameInput({
      title: t('fileOptions.rename'),
      label: t('fileOptions.newName'),
      initialValue: currentName,
      onConfirm: async (newName: string) => {
        const clean = newName.trim();
        if (!clean) return;
        try {
          // If currently loaded
          if (store.projectId === id) {
            await store.renameProject(clean);
          } else {
            const target = await requireFullProject(id);
            await saveProjectToStorage({ ...target, name: clean, lastModified: Date.now() });
          }
          ui.setNameInput(null);
          ui.addToast(t('fileOptions.renamed'), 'success');
          refreshProjects();
        } catch (e) {
          ui.addToast(t('fileOptions.renameError'), 'error');
        }
      },
      onCancel: () => ui.setNameInput(null),
    });
  };

  // Export project file (.dbsp / .json)
  const handleExportProject = async (id: string) => {
    try {
      const target = await requireFullProject(id);
      if (target) {
        const dataStr = JSON.stringify(target, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${target.name}.dbsp`;
        a.click();
        URL.revokeObjectURL(url);
        ui.addToast(t('fileOptions.downloading'), 'success');
      }
    } catch (e) {
      ui.addToast(t('fileOptions.exportError'), 'error');
    }
  };

  // Import file
  const handleImportFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.accdb') || lower.endsWith('.mdb')) {
      ui.setPendingAccessFile(file);
      ui.setShowAccessMdbModal(true);
      return;
    }
    if (lower.endsWith('.sqlite') || lower.endsWith('.db') || lower.endsWith('.sqlite3')) {
      ui.setPendingSqliteFile(file);
      ui.setShowSqliteWasmModal(true);
      return;
    }
    if (lower.endsWith('.sql')) {
      ui.setShowSchemaWizard(true);
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.id) parsed.id = crypto.randomUUID();
      if (!parsed.name) parsed.name = file.name.replace(/\.[^/.]+$/, "");
      parsed.lastModified = Date.now();

      await saveProjectToStorage(parsed);
      store.loadProject(parsed);

      ui.setIsBackstageOpen(false);
      ui.setActiveTab('home');
      const loadedTables = useProjectStore.getState().tables;
      if (loadedTables && loadedTables.length > 0) {
        ui.setCurrentView({ type: 'table_data', tableId: loadedTables[0].id });
      } else {
        ui.setCurrentView({ type: 'welcome' });
      }
      ui.addToast(`Datenbank "${parsed.name}" importiert und geöffnet.`, 'success');
      if (onCloseBackstage) onCloseBackstage();
      refreshProjects();
    } catch (e) {
      console.error("Import error", e);
      ui.addToast("Import fehlgeschlagen: " + String(e), 'error');
    }
  };

  // Close active project & stay on Backstage
  const handleCloseProject = () => {
    ui.setConfirmationModal({
      title: t('dialogText.confirm.closeDatabase'),
      message: t('dialogText.confirm.closeDatabasePrompt'),
      confirmText: t('tables.common.close'),
      onConfirm: () => {
        store.closeProject();
        setActiveSubTab('startseite');
        ui.setBackstageActiveTab('startseite');
        ui.addToast(t('dialogText.confirm.closed'), 'info');
      },
    });
  };

  // Save active project
  const handleSaveActiveProject = async () => {
    try {
      await store.saveProject();
      ui.setIsDirty(false);
      ui.addToast(
        isTauriRuntime()
          ? "Datenbank auf dem PC (.dbsp) gespeichert."
          : "Datenbank in IndexedDB gespeichert.",
        'success'
      );
    } catch (e) {
      ui.addToast("Fehler beim Speichern: " + String(e), 'error');
    }
  };

  // Return to workspace
  const handleBackToProject = () => {
    if (onCloseBackstage) {
      onCloseBackstage();
    } else {
      ui.setIsBackstageOpen(false);
      if (ui.activeTab === 'file') {
        ui.setActiveTab('home');
      }
    }
  };

  // Exit Desktop Application
  const handleExitApp = async () => {
    if (ui.isDirty) {
      const confirmed = window.confirm(
        t('backstage.exit_confirm', 'Es gibt ungespeicherte Änderungen. Möchten Sie DB Studio Pro trotzdem beenden?')
      );
      if (!confirmed) return;
    }
    await exitDesktopApp();
  };

  return (
    <div className="fixed inset-0 z-[100] flex bg-[#2b2b2b] text-neutral-100 select-none overflow-hidden animate-in fade-in duration-100">
      {/* Left Backstage Navigation Sidebar */}
      <BackstageNavSidebar
        activeTab={activeSubTab}
        onSelectTab={(tab) => {
          setActiveSubTab(tab);
          ui.setBackstageActiveTab(tab);
        }}
        hasActiveProject={hasActiveProject}
        onBackToProject={handleBackToProject}
        onSaveProject={handleSaveActiveProject}
        onCloseProject={handleCloseProject}
        onExitApp={handleExitApp}
      />

      {/* Main Backstage Content Area based on active tab */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#2b2b2b]">
        {activeSubTab === 'startseite' && (
          <StartseiteTab
            projects={visibleStartProjects}
            pinnedIds={hideRecentOnStart || workspaceProfile === 'education' ? [] : pinnedIds}
            onTogglePin={handleTogglePin}
            onOpenNewModal={() => setIsNewModalOpen(true)}
            onOpenProject={handleOpenProject}
            onDeleteProject={handleDeleteProject}
            onDuplicateProject={handleDuplicateProject}
            onRenameProject={handleRenameProject}
            onExportProject={handleExportProject}
            onGoToTemplates={() => setActiveSubTab('neu')}
            onGoToOpenTab={() => setActiveSubTab('oeffnen')}
            onToggleScope={handleToggleScope}
            onApplyTemplate={handleApplyTemplate}
          />
        )}

        {activeSubTab === 'neu' && (
          <NeuTab
            onOpenNewModal={() => setIsNewModalOpen(true)}
            onApplyTemplate={handleApplyTemplate}
          />
        )}

        {activeSubTab === 'oeffnen' && (
          <OeffnenTab
            projects={projects}
            pinnedIds={pinnedIds}
            onTogglePin={handleTogglePin}
            onOpenProject={handleOpenProject}
            onDeleteProject={handleDeleteProject}
            onDuplicateProject={handleDuplicateProject}
            onRenameProject={handleRenameProject}
            onExportProject={handleExportProject}
            onImportFile={handleImportFile}
            onToggleScope={handleToggleScope}
          />
        )}

        {activeSubTab === 'info' && (
          <InfoTab
            onSelectTab={(tab) => {
              setActiveSubTab(tab);
              ui.setBackstageActiveTab(tab);
            }}
          />
        )}
        {activeSubTab === 'ueber_db_studio' && (
          <UeberDbStudioTab onOpenNewModal={() => setIsNewModalOpen(true)} />
        )}
        {activeSubTab === 'feedback_bug' && (
          <FeedbackBugReportTab
            onGoToTickets={() => {
              ui.setIsBackstageOpen(false);
              ui.setCurrentView({ type: 'tickets_board' });
            }}
          />
        )}
        {activeSubTab === 'konto' && <KontoTab onRestored={refreshProjects} />}
        {activeSubTab === 'optionen' && <OptionenTab />}

        {activeSubTab === 'speichern_unter' && (
          <div className="p-10 max-w-xl">
            <h1 className="text-2xl font-light text-white mb-2">{t('backstage.save_as.title')}</h1>
            <p className="text-xs text-neutral-400 mb-6">{t('backstage.save_as.subtitle')}</p>
            <div className="space-y-4">
              <button
                onClick={() => {
                  if (store.projectId) handleExportProject(store.projectId);
                }}
                className="w-full p-4 rounded-xl bg-[#333333] hover:bg-[#3d3d3d] border border-[#444444] text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <h3 className="text-sm font-semibold text-white">{t('backstage.save_as.dbsp_title')}</h3>
                  <p className="text-xs text-neutral-400">{t('backstage.save_as.dbsp_desc')}</p>
                </div>
                <span className="text-xs font-bold text-indigo-400">{t('backstage.save_as.export_action')}</span>
              </button>
            </div>
          </div>
        )}

        {activeSubTab === 'export' && (
          <ExportTab onExportDbsp={handleExportProject} />
        )}

        {activeSubTab === 'drucken' && (
          <div className="p-10 max-w-xl">
            <h1 className="text-2xl font-light text-white mb-2">{t('backstage.print.title')}</h1>
            <p className="text-xs text-neutral-400 mb-6">{t('backstage.print.subtitle')}</p>
            <button
              onClick={() => {
                window.print();
              }}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-md shadow-xs transition-colors"
            >
              {t('backstage.print.open_btn')}
            </button>
          </div>
        )}
      </div>

      {/* Modal for Creating New Empty Database */}
      <NewDatabaseModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onCreate={handleCreateDatabase}
      />
    </div>
  );
};
