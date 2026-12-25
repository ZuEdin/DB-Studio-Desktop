import { useTranslation } from 'react-i18next';

import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Ribbon } from './components/Ribbon';
import { Sidebar } from './components/Sidebar';
import { Workspace } from './components/Workspace';
import { StatusBar } from './components/StatusBar';
import { AccessBackstageView } from './features/backstage/AccessBackstageView';
import { AppHeader } from './components/AppHeader';
import { ModalLayer } from './components/ModalLayer';
import { ToastContainer } from './components/Toast';
import { ChatPanel } from './components/ChatPanel';
import { ThemeInjector } from './components/ThemeInjector';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { useAppController } from './hooks/useAppController';
import { useAuthStore } from './stores/useAuthStore';
import { useUIStore } from './stores/useUIStore';
import { initPluginRuntime } from './services/pluginRuntimeService';
import { useDisclaimerStore } from './stores/useDisclaimerStore';
import { useProjectStore } from './stores/useProjectStore';
import { useBridgeStore } from './stores/useBridgeStore';
import { invokeIpc, isTauriRuntime } from './services/tauriIpc';
import { listen } from '@tauri-apps/api/event';
import type { Project } from './types/index';
import { RunnerWindowView } from './features/runner/RunnerWindowView';
import { DetachedWindowView } from './components/workspace/DetachedWindowView';
import { initProjectMultiWindowSync } from './services/multiWindowSyncService';

export default function App() {
  const { t, i18n } = useTranslation();
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#/runner')) {
    return <RunnerWindowView />;
  }
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#/detached')) {
    return <DetachedWindowView />;
  }

  const app = useAppController();
  const { db } = app;
  const { isBackstageOpen, setIsBackstageOpen, setActiveTab } = useUIStore(
    useShallow((s) => ({
      isBackstageOpen: s.isBackstageOpen,
      setIsBackstageOpen: s.setIsBackstageOpen,
      setActiveTab: s.setActiveTab
    }))
  );
  const checkAdSession = useAuthStore((s) => s.checkAdSession);
  const initDisclaimer = useDisclaimerStore((s) => s.init);
  const [cliRuntimeFlag, setCliRuntimeFlag] = React.useState(false);
  const [forceDesignerMode, setForceDesignerMode] = React.useState(false);
  const [isGlobalDragOver, setIsGlobalDragOver] = React.useState(false);

  React.useEffect(() => {
    initDisclaimer();
    const stopMultiWindowSync = initProjectMultiWindowSync();
    if (checkAdSession) {
      checkAdSession();
    }
    if (isTauriRuntime()) {
      invokeIpc<boolean>('is_runtime_mode_requested')
        .then((flag) => {
          if (flag) setCliRuntimeFlag(true);
        })
        .catch(() => {});

      const openProjectInUi = (openedProject: Project) => {
        useProjectStore.getState().loadProject(openedProject);
        const uiState = useUIStore.getState();
        uiState.setIsBackstageOpen(false);
        uiState.setActiveTab('home');
        const startFormId = openedProject.data?.backendConfig?.startFormId;
        const forms = openedProject.data?.forms;
        const tables = openedProject.data?.tables;
        if (startFormId && Array.isArray(forms) && forms.some((f) => f.id === startFormId)) {
          uiState.setCurrentView({ type: 'form_view', formId: startFormId });
        } else if ((openedProject.data?.backendConfig?.runtimeMode || cliRuntimeFlag) && Array.isArray(forms) && forms.length > 0) {
          uiState.setCurrentView({ type: 'form_view', formId: forms[0].id });
        } else if (Array.isArray(tables) && tables.length > 0) {
          uiState.setCurrentView({ type: 'table_data', tableId: tables[0].id });
        } else {
          uiState.setCurrentView({ type: 'welcome' });
        }
      };

      const openAccessPayloadInUi = (payload: { fileName: string; filePath: string; bytes: number[] }) => {
        try {
          const file = new File([new Uint8Array(payload.bytes)], payload.fileName, {
            type: 'application/octet-stream',
          });
          const uiState = useUIStore.getState();
          uiState.setPendingAccessFile(file);
          uiState.setShowAccessMdbModal(true);
        } catch (err) {
          console.warn('Konnte Access-Datei nicht für Import vorbereiten:', err);
        }
      };

      invokeIpc<Project | null>('take_pending_open_file')
        .then((openedProject) => {
          if (openedProject) {
            openProjectInUi(openedProject);
          }
        })
        .catch((err) => {
          console.warn('Konnte übergebene .dbsp-Datei nicht automatisch öffnen:', err);
        });

      invokeIpc<{ fileName: string; filePath: string; bytes: number[] } | null>('take_pending_access_file')
        .then((accessPayload) => {
          if (accessPayload) {
            openAccessPayloadInUi(accessPayload);
          }
        })
        .catch((err) => {
          console.warn('Konnte übergebene Access-Datei nicht automatisch öffnen:', err);
        });

      let unlisten: (() => void) | undefined;
      let unlistenAccess: (() => void) | undefined;
      let unlistenRunnerLogs: (() => void) | undefined;
      let unlistenClose: (() => void) | undefined;
      let unlistenDragDrop: (() => void) | undefined;
      let allowClose = false;

      const handleDroppedPath = async (filePath: string) => {
        const lower = filePath.toLowerCase();
        const uiState = useUIStore.getState();
        const supported =
          lower.endsWith('.dbsp') ||
          lower.endsWith('.accdb') ||
          lower.endsWith('.mdb') ||
          lower.endsWith('.sqlite') ||
          lower.endsWith('.db') ||
          lower.endsWith('.sqlite3');
        if (!supported) {
          uiState.addToast(
            'Nicht unterstütztes Format. Bitte .dbsp, .accdb, .mdb oder .sqlite ablegen.',
            'warning'
          );
          return;
        }
        try {
          const payload = await invokeIpc<{ fileName: string; filePath: string; bytes: number[] }>(
            'read_dropped_file_bytes',
            { filePath }
          );
          if (lower.endsWith('.dbsp')) {
            const text = new TextDecoder('utf-8').decode(new Uint8Array(payload.bytes));
            const parsed = JSON.parse(text) as Project;
            if (!parsed || !parsed.id || !parsed.data) {
              throw new Error('Ungültige .dbsp-Projektstruktur.');
            }
            (parsed as any).localFilePath = payload.filePath;
            openProjectInUi(parsed);
            uiState.addToast(`Projekt „${parsed.name || payload.fileName}“ per Drag & Drop geöffnet.`, 'success');
            return;
          }
          if (lower.endsWith('.accdb') || lower.endsWith('.mdb')) {
            openAccessPayloadInUi(payload);
            return;
          }
          const sqliteFile = new File([new Uint8Array(payload.bytes)], payload.fileName, {
            type: 'application/x-sqlite3',
          });
          uiState.setPendingSqliteFile(sqliteFile);
          uiState.setShowSqliteWasmModal(true);
        } catch (err: any) {
          uiState.addToast(`Datei konnte nicht geladen werden: ${err?.message || String(err)}`, 'error');
        }
      };

      const handleDroppedBrowserFile = async (file: File) => {
        const lower = file.name.toLowerCase();
        const uiState = useUIStore.getState();
        try {
          if (lower.endsWith('.dbsp')) {
            const text = await file.text();
            const parsed = JSON.parse(text) as Project;
            if (!parsed || !parsed.id || !parsed.data) {
              throw new Error('Ungültige .dbsp-Projektstruktur.');
            }
            openProjectInUi(parsed);
            uiState.addToast(`Projekt „${parsed.name || file.name}“ per Drag & Drop geöffnet.`, 'success');
            return;
          }
          if (lower.endsWith('.accdb') || lower.endsWith('.mdb')) {
            uiState.setPendingAccessFile(file);
            uiState.setShowAccessMdbModal(true);
            return;
          }
          if (lower.endsWith('.sqlite') || lower.endsWith('.db') || lower.endsWith('.sqlite3')) {
            uiState.setPendingSqliteFile(file);
            uiState.setShowSqliteWasmModal(true);
          }
        } catch (err: any) {
          uiState.addToast(`Datei konnte nicht geladen werden: ${err?.message || String(err)}`, 'error');
        }
      };

      const onWinDragOver = (e: DragEvent) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          setIsGlobalDragOver(true);
        }
      };
      const onWinDragLeave = (e: DragEvent) => {
        if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
          setIsGlobalDragOver(false);
        }
      };
      const onWinDrop = (e: DragEvent) => {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        setIsGlobalDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) {
          void handleDroppedBrowserFile(f);
        }
      };
      window.addEventListener('dragover', onWinDragOver);
      window.addEventListener('dragleave', onWinDragLeave);
      window.addEventListener('drop', onWinDrop);
      unlistenDragDrop = () => {
        window.removeEventListener('dragover', onWinDragOver);
        window.removeEventListener('dragleave', onWinDragLeave);
        window.removeEventListener('drop', onWinDrop);
      };

      void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        void win.onCloseRequested(async (event) => {
          if (allowClose) return;
          const uiState = useUIStore.getState();
          const projState = useProjectStore.getState();
          if (uiState.isDirty && projState.projectId) {
            event.preventDefault();
            try {
              const { confirm } = await import('@tauri-apps/plugin-dialog');
              const shouldSave = await confirm(
                i18n.t('dialogText.confirm.exitPrompt', { name: projState.projectName || i18n.t('dialogText.modalLayer.untitled') }),
                { title: 'DB Studio Pro', kind: 'warning', okLabel: i18n.t('dialogText.confirm.saveExit'), cancelLabel: i18n.t('dialogText.confirm.discardExit') }
              );
              if (shouldSave) {
                await projState.saveProject();
              }
              uiState.setIsDirty(false);
              allowClose = true;
              await win.destroy();
            } catch {
              allowClose = true;
              await win.destroy();
            }
          }
        }).then((fn) => {
          unlistenClose = fn;
        });
      });
      void listen<Project>('open-dbsp-project', (event) => {
        if (event.payload) {
          openProjectInUi(event.payload);
        }
      }).then((fn) => {
        unlisten = fn;
      });

      void listen<{ fileName: string; filePath: string; bytes: number[] }>('open-access-file', (event) => {
        if (event.payload) {
          openAccessPayloadInUi(event.payload);
        }
      }).then((fn) => {
        unlistenAccess = fn;
      });

      void listen<{
        runnerId: string;
        service: string;
        stream: 'stdout' | 'stderr';
        line: string;
        timestampMs: number;
      }>('runner-log', (event) => {
        const p = event.payload;
        if (!p) return;
        useBridgeStore.getState().addLog({
          type: p.stream === 'stderr' ? 'stderr' : 'stdout',
          timestamp: new Date(p.timestampMs || Date.now()).toISOString(),
          service: p.service || p.runnerId || 'Runner',
          message: p.line,
        });
      }).then((fn) => {
        unlistenRunnerLogs = fn;
      });

      return () => {
        if (unlisten) unlisten();
        if (unlistenAccess) unlistenAccess();
        if (unlistenRunnerLogs) unlistenRunnerLogs();
        if (unlistenClose) unlistenClose();
        if (unlistenDragDrop) unlistenDragDrop();
      };
    }
  }, [checkAdSession, initDisclaimer]);

  React.useEffect(() => {
    return initPluginRuntime();
  }, []);

  const dragOverlay = isGlobalDragOver ? (
    <div className="fixed inset-0 z-[9999] bg-indigo-950/75 backdrop-blur-sm border-4 border-dashed border-indigo-400 flex items-center justify-center pointer-events-none">
      <div className="px-8 py-6 rounded-2xl bg-slate-900/95 border border-indigo-500/50 shadow-2xl text-center space-y-2">
        <div className="text-lg font-bold text-white">Datei hier ablegen</div>
        <div className="text-xs text-indigo-200">
          Unterstützt: <span className="font-mono">.dbsp</span> (Öffnen) ·{' '}
          <span className="font-mono">.accdb / .mdb / .sqlite</span> (Importieren)
        </div>
      </div>
    </div>
  ) : null;

  // If no project is currently open, show MS Access Start / Backstage View directly
  if (!db.projectId) {
    return (
      <div className="flex flex-col h-screen overflow-hidden text-sm bg-[#2b2b2b] text-neutral-100 font-sans relative">
        <ThemeInjector />
        {dragOverlay}
        <ErrorBoundary scope="Startseite / Backstage" variant="view">
          <AccessBackstageView />
        </ErrorBoundary>
        <ErrorBoundary scope="Dialog" variant="modal">
          <ModalLayer 
            onCloseSavePrompt={app.closeSavePrompt}
            onContextMenuAction={app.handleContextMenuAction}
            onSaveWizardQuery={app.onSaveWizardQuery}
            onExecuteAppend={app.onExecuteAppend}
            onExecuteDelete={app.onExecuteDelete}
            onSaveElectronSettings={app.onSaveElectronSettings}
            onSetView={app.handleSetView}
          />
        </ErrorBoundary>
        <ToastContainer toasts={app.toasts} onDismiss={app.removeToast} />
      </div>
    );
  }

  const isRuntimeMode = (cliRuntimeFlag || Boolean(app.backendConfig?.runtimeMode)) && !forceDesignerMode;

  return (
    <div className="app-container flex flex-col h-screen overflow-hidden text-sm bg-slate-100 dark:bg-slate-900 font-sans transition-colors duration-300 relative print:h-auto print:overflow-visible print:bg-white print:block">
      <ThemeInjector />
      {dragOverlay}
      {!isRuntimeMode ? (
        <div className="no-print print:hidden">
          <AppHeader onAction={app.handleRibbonAction} chats={app.chats} />
          <Ribbon onAction={app.handleRibbonAction} />
        </div>
      ) : (
        <div className="no-print print:hidden flex items-center justify-between px-4 py-2 bg-slate-900 text-slate-100 border-b border-slate-700 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <span className="px-2 py-0.5 rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 text-[10px]">
              Runtime-Modus
            </span>
            <span>{db.currentProjectName || 'DB Studio Pro'}</span>
          </div>
          <button
            type="button"
            onClick={() => setForceDesignerMode(true)}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-[11px] cursor-pointer"
          >
            {t('sharedBtns.openDesigner')}
          </button>
        </div>
      )}
      
      <div className="flex flex-1 overflow-hidden relative print:overflow-visible print:h-auto print:block">
        {!isRuntimeMode && (
          <div className="no-print print:hidden">
            <Sidebar onSetView={app.handleSetView} />
          </div>
        )}
        
        <div className="app-workspace-content flex-1 flex flex-col overflow-hidden relative transition-all duration-300 print:overflow-visible print:h-auto print:block print:w-full print:p-0">
          <Workspace onSetView={app.handleSetView} onActiveObjectChange={app.handleActiveObjectChange} onAction={app.handleRibbonAction} />
        </div>

        <div className="app-chat-panel no-print print:hidden">
          <ErrorBoundary
            scope={app.chatEnabled ? 'Team Chat & Tickets' : 'Tickets'}
            variant="panel"
            resetKey={app.isChatOpen ? 'open' : 'closed'}
            onReset={() => app.setIsChatOpen(false)}
          >
            <ChatPanel
                key={app.chatEnabled ? 'chat' : 'tickets'}
                chatEnabled={app.chatEnabled}
                isOpen={app.isChatOpen} 
                onClose={() => app.setIsChatOpen(false)}
                chats={app.chats}
                activeChatId={app.activeChatId}
                onSelectChat={app.handleSelectChat}
                onSendMessage={app.handleSendMessage}
            />
          </ErrorBoundary>
        </div>
      </div>

      <div className="no-print print:hidden">
        <StatusBar 
          currentView={app.currentView} 
          activeObject={app.activeObject} 
          onSetView={app.handleSetView} 
        />
      </div>
      
      {/* MS Access Backstage View Overlay when 'Datei' (File) is clicked */}
      {isBackstageOpen && (
        <div className="no-print print:hidden">
          <ErrorBoundary
            scope="Datei / Backstage"
            variant="modal"
            onReset={() => setIsBackstageOpen(false)}
          >
            <AccessBackstageView 
              onCloseBackstage={() => {
                setIsBackstageOpen(false);
                if (app.activeTab === 'file') {
                  setActiveTab('home');
                }
              }} 
            />
          </ErrorBoundary>
        </div>
      )}

      {/* ModalLayer rendered AFTER BackstageView so all modals (Close, Save, Wizards) sit cleanly above Backstage */}
      <div className="app-modal-layer no-print print:hidden">
        <ErrorBoundary scope="Dialog / Assistent" variant="modal">
          <ModalLayer 
            onCloseSavePrompt={app.closeSavePrompt}
            onContextMenuAction={app.handleContextMenuAction}
            onSaveWizardQuery={app.onSaveWizardQuery}
            onExecuteAppend={app.onExecuteAppend}
            onExecuteDelete={app.onExecuteDelete}
            onSaveElectronSettings={app.onSaveElectronSettings}
            onSetView={app.handleSetView}
          />
        </ErrorBoundary>
      </div>

      <div className="toast-container no-print print:hidden">
        <ToastContainer toasts={app.toasts} onDismiss={app.removeToast} />
      </div>
    </div>
  );
}
