import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Layers, RefreshCw, Sun, Moon, Printer, AlertCircle, X, Save } from 'lucide-react';
import { useProjectStore } from '../../stores/useProjectStore';
import { useUIStore } from '../../stores/useUIStore';
import { ViewType, DbType } from '../../types/index';
import { ViewRouter } from '../ViewRouter';
import { ThemeInjector } from '../ThemeInjector';
import { ToastContainer } from '../Toast';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { AccessMdbMigrationModal } from '../../features/access-migration/components/AccessMdbMigrationModal';
import { SchemaDiffModal } from '../../features/schema-diff/SchemaDiffModal';
import { createAutoPreActionBackup } from '../../services/localOpsService';
import { invokeIpc, isTauriRuntime } from '../../services/tauriIpc';
import {
  initProjectMultiWindowSync,
  loadDetachedBootstrapAsync,
} from '../../services/multiWindowSyncService';

export const DetachedWindowView: React.FC = () => {
  const token = useMemo(() => {
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    const search = qIdx >= 0 ? hash.slice(qIdx) : window.location.search;
    return new URLSearchParams(search).get('token');
  }, []);

  const [initialized, setInitialized] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [localView, setLocalView] = useState<ViewType>({ type: 'welcome' });
  const [draftActiveObject, setDraftActiveObject] = useState<any>(null);
  const [modalType, setModalType] = useState<'access_mdb_import' | 'schema_diff' | undefined>(undefined);
  const [windowTitle, setWindowTitle] = useState('DB Studio Pro');

  const {
    projectId,
    projectName,
    tables,
    queries,
    reports,
    forms,
    charts,
    workflows,
    pages,
    relationships,
    canvasNodes,
    backendConfig,
    executeQuery,
    setRelationships,
    setLayout,
    setBackendConfig,
    setWorkflows,
    setPages,
    updateTable,
    addTable,
    setQueries,
    setReports,
    setForms,
    setCharts,
  } = useProjectStore(
    useShallow((s) => ({
      projectId: s.projectId,
      projectName: s.projectName,
      tables: s.tables,
      queries: s.queries,
      reports: s.reports,
      forms: s.forms,
      charts: s.charts,
      workflows: s.workflows,
      pages: s.pages,
      relationships: s.relationships,
      canvasNodes: s.layout,
      backendConfig: s.backendConfig,
      executeQuery: s.executeQuery,
      setRelationships: s.setRelationships,
      setLayout: s.setLayout,
      setBackendConfig: s.setBackendConfig,
      setWorkflows: s.setWorkflows,
      setPages: s.setPages,
      updateTable: s.updateTable,
      addTable: s.addTable,
      setQueries: s.setQueries,
      setReports: s.setReports,
      setForms: s.setForms,
      setCharts: s.setCharts,
    }))
  );

  const { darkMode, toggleDarkMode, showMessage, setConfirmationModal, toasts, removeToast } = useUIStore(
    useShallow((s) => ({
      darkMode: s.darkMode,
      toggleDarkMode: s.toggleDarkMode,
      showMessage: s.showMessage,
      setConfirmationModal: s.setConfirmationModal,
      toasts: s.toasts,
      removeToast: s.removeToast,
    }))
  );

  const closeThisWindow = () => {
    if (isTauriRuntime()) {
      void invokeIpc<void>('close_current_window');
    } else {
      window.close();
    }
  };

  useEffect(() => {
    let active = true;
    let stopSync: (() => void) | null = null;

    loadDetachedBootstrapAsync(token)
      .then((boot) => {
        if (!active) return;
        if (!boot) {
          setBootstrapError('Fenster-Daten konnten nicht geladen werden. Bitte erneut aus dem Hauptfenster öffnen.');
          return;
        }
        useProjectStore.getState().loadProject(boot.project);
        setLocalView(boot.view);
        if (boot.activeObject) {
          setDraftActiveObject(boot.activeObject);
        } else if (boot.view.type === 'table_create') {
          setDraftActiveObject({
            id: 'new_table_' + Date.now(),
            name: 'NeueTabelle',
            fields: [
              {
                id: crypto.randomUUID(),
                name: 'Id',
                type: 'INTEGER',
                isPrimaryKey: true,
                isAutoIncrement: true,
              },
            ],
            data: [],
          });
        }
        setModalType(boot.modalType);
        setWindowTitle(boot.title);
        setInitialized(true);
        stopSync = initProjectMultiWindowSync();
      })
      .catch(() => {
        if (active) {
          setBootstrapError('Fenster-Daten konnten nicht geladen werden.');
        }
      });

    return () => {
      active = false;
      if (stopSync) stopSync();
    };
  }, [token]);

  const activeObject = useMemo(() => {
    const v = localView as any;
    if (v.tableId) return tables.find((t) => t.id === v.tableId) || draftActiveObject;
    if (v.queryId) return queries.find((q) => q.id === v.queryId) || draftActiveObject;
    if (v.reportId) return reports.find((r) => r.id === v.reportId) || draftActiveObject;
    if (v.formId) return forms.find((f) => f.id === v.formId) || draftActiveObject;
    if (v.chartId) return charts.find((c) => c.id === v.chartId) || draftActiveObject;
    if (v.workflowId) return workflows.find((w) => w.id === v.workflowId) || draftActiveObject;
    if (v.pageId) return pages.find((p) => p.id === v.pageId) || draftActiveObject;
    return draftActiveObject;
  }, [localView, tables, queries, reports, forms, charts, workflows, pages, draftActiveObject]);

  const handleActiveObjectChange = (obj: any) => {
    if (!obj) return;
    setDraftActiveObject(obj);
    if ('fields' in obj && !('nodes' in obj) && !('sourceType' in obj)) {
      const exists = tables.some((t) => t.id === obj.id);
      if (exists) updateTable(obj);
    } else if ('nodes' in obj && 'active' in obj) {
      const exists = workflows.some((w) => w.id === obj.id);
      if (exists) setWorkflows(workflows.map((w) => (w.id === obj.id ? obj : w)));
    } else if ('nodes' in obj && 'type' in obj && !('triggers' in obj)) {
      const exists = queries.some((q) => q.id === obj.id);
      if (exists) setQueries(queries.map((q) => (q.id === obj.id ? obj : q)));
    } else if ('sourceType' in obj && 'layout' in obj) {
      const exists = forms.some((f) => f.id === obj.id);
      if (exists) setForms(forms.map((f) => (f.id === obj.id ? obj : f)));
    } else if ('sourceType' in obj && !('controls' in obj)) {
      const exists = reports.some((r) => r.id === obj.id);
      if (exists) setReports(reports.map((r) => (r.id === obj.id ? obj : r)));
    } else if ('controls' in obj) {
      const exists = forms.some((f) => f.id === obj.id);
      if (exists) setForms(forms.map((f) => (f.id === obj.id ? obj : f)));
    } else if ('config' in obj && 'type' in obj) {
      const exists = charts.some((c) => c.id === obj.id);
      if (exists) setCharts(charts.map((c) => (c.id === obj.id ? obj : c)));
    } else if ('layout' in obj && !('sourceType' in obj)) {
      const exists = pages.some((p) => p.id === obj.id);
      if (exists) setPages(pages.map((p) => (p.id === obj.id ? obj : p)));
    }
  };

  const handleSaveDetachedObject = () => {
    if (!activeObject) return;
    if ('fields' in activeObject && !('nodes' in activeObject) && !('sourceType' in activeObject)) {
      const exists = tables.some((t) => t.id === activeObject.id);
      if (exists) {
        updateTable(activeObject);
      } else {
        addTable(activeObject);
        setLocalView({ type: 'table_edit', tableId: activeObject.id });
      }
      setWindowTitle(activeObject.name || windowTitle);
      useUIStore.getState().addToast(`Tabelle "${activeObject.name}" gespeichert.`, 'success');
    } else if ('nodes' in activeObject && 'type' in activeObject && !('triggers' in activeObject)) {
      const exists = queries.some((q) => q.id === activeObject.id);
      setQueries(exists ? queries.map((q) => (q.id === activeObject.id ? activeObject : q)) : [...queries, activeObject]);
      useUIStore.getState().addToast(`Abfrage "${activeObject.name}" gespeichert.`, 'success');
    } else if ('sourceType' in activeObject && !('controls' in activeObject)) {
      const exists = reports.some((r) => r.id === activeObject.id);
      setReports(exists ? reports.map((r) => (r.id === activeObject.id ? activeObject : r)) : [...reports, activeObject]);
      useUIStore.getState().addToast(`Bericht "${activeObject.name}" gespeichert.`, 'success');
    } else if ('controls' in activeObject || ('sourceType' in activeObject && 'layout' in activeObject)) {
      const exists = forms.some((f) => f.id === activeObject.id);
      setForms(exists ? forms.map((f) => (f.id === activeObject.id ? activeObject : f)) : [...forms, activeObject]);
      useUIStore.getState().addToast(`Formular "${activeObject.name}" gespeichert.`, 'success');
    }
  };

  if (bootstrapError) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-900 text-slate-200 p-6 text-center gap-3">
        <AlertCircle size={32} className="text-rose-400" />
        <h2 className="text-base font-bold">Fehler beim Laden des Fensters</h2>
        <p className="text-xs text-slate-400 max-w-md">{bootstrapError}</p>
      </div>
    );
  }

  if (!initialized || !projectId) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-900 text-slate-300 text-xs gap-2">
        <RefreshCw size={16} className="animate-spin text-indigo-400" />
        <span>Fenster wird initialisiert...</span>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950 font-sans">
      <ThemeInjector />

      {/* Compact Detached Window Header */}
      <header className="h-10 bg-slate-900 text-white px-3 flex items-center justify-between border-b border-slate-700 shrink-0 select-none no-print print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <Layers size={13} />
          </div>
          <span className="text-xs font-bold truncate">{windowTitle}</span>
          <span className="text-slate-500 text-xs">•</span>
          <span className="text-[11px] text-slate-400 truncate">{projectName}</span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Live-Sync
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!modalType && activeObject && (
            <button
              type="button"
              onClick={handleSaveDetachedObject}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer mr-1"
              title="Änderungen speichern & mit Hauptfenster synchronisieren"
            >
              <Save size={13} />
              <span>Speichern</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Drucken"
          >
            <Printer size={14} />
          </button>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title={darkMode ? 'Heller Modus' : 'Dunkler Modus'}
          >
            {darkMode ? <Sun size={14} className="text-yellow-400" /> : <Moon size={14} />}
          </button>
          <button
            type="button"
            onClick={closeThisWindow}
            className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer ml-1"
            title="Fenster schließen"
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden flex flex-col">
        {modalType === 'access_mdb_import' ? (
          <AccessMdbMigrationModal
            isDetachedWindow={true}
            onSaveTables={(newTables, newRelations, newQueries, newForms, newReports) => {
              const storeState = useProjectStore.getState();
              void createAutoPreActionBackup(storeState, 'vor_accdb_import');
              newTables.forEach((tbl) => addTable(tbl));
              if (newRelations && newRelations.length > 0) {
                setRelationships([...relationships, ...newRelations]);
              }
              if (newQueries && newQueries.length > 0) {
                setQueries([...queries, ...newQueries]);
              }
              if (newForms && newForms.length > 0) {
                setForms([...forms, ...newForms]);
              }
              if (newReports && newReports.length > 0) {
                setReports([...reports, ...newReports]);
              }
            }}
            onClose={closeThisWindow}
            onShowToast={(msg, type) => useUIStore.getState().addToast(msg, type || 'info')}
          />
        ) : modalType === 'schema_diff' ? (
          <SchemaDiffModal
            isDetachedWindow={true}
            currentTables={tables}
            lastSnapshot={useProjectStore.getState().lastSnapshot}
            dbType={backendConfig?.dbType || DbType.SQL}
            onSnapshot={() => useProjectStore.getState().takeSnapshot()}
            onClose={closeThisWindow}
          />
        ) : (
        <ErrorBoundary scope={localView.type} resetKey={localView.type}>
          <ViewRouter
            currentView={localView}
            tables={tables}
            queries={queries}
            reports={reports}
            forms={forms}
            workflows={workflows}
            pages={pages}
            canvasNodes={canvasNodes}
            relationships={relationships}
            activeObject={activeObject as any}
            onSetView={setLocalView}
            onActiveObjectChange={handleActiveObjectChange}
            onDeleteRelationship={(id) => setRelationships(relationships.filter((r) => r.id !== id))}
            onUpdateRelationship={(rel) =>
              setRelationships(relationships.map((r) => (r.id === rel.id ? rel : r)))
            }
            onMoveRelationshipNode={(id, x, y) => {
              const updated = canvasNodes.some((n) => n.id === id)
                ? canvasNodes.map((n) => (n.id === id ? { ...n, x, y } : n))
                : [...canvasNodes, { id, x, y, tableId: id }];
              setLayout(updated);
            }}
            onUpdateRelationshipNodes={(nodes) => setLayout(nodes)}
            setRelationships={(updater) => {
              if (typeof updater === 'function') {
                setRelationships(updater(relationships));
              } else {
                setRelationships(updater);
              }
            }}
            executeQuery={executeQuery}
            saveTable={(tbl, mode) => {
              if (mode === 'create') addTable(tbl);
              else updateTable(tbl);
            }}
            showConfirmation={(title, message, onConfirm, confirmText, confirmClass) =>
              setConfirmationModal({ isOpen: true, title, message, onConfirm, confirmText, confirmClass })
            }
            backendConfig={backendConfig}
            onUpdateBackendConfig={setBackendConfig}
            exportTrigger={0}
            generateTrigger={0}
            showMessage={showMessage}
            onOpenDeployment={() => {}}
            onUpdateWorkflow={(wf) =>
              setWorkflows(workflows.map((w) => (w.id === wf.id ? wf : w)))
            }
          />
        </ErrorBoundary>
        )}
      </main>
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
};
