import { backupBeforeChange } from '../../services/backupBeforeChange';
import { Table } from '../../types/index';
import { sanitizeProjectName } from '../../utils/nameUtils';
import { getSavedMacros } from '../../features/logic/MacroEngine';
import { useBridgeStore } from '../../stores/useBridgeStore';
import { isTauriRuntime } from '../../services/tauriIpc';
import {
  deployAndRunLocalProject,
  focusRunnerWindowIfOpen,
  inspectDeployDirState,
} from '../../services/sharedRuntimeService';
import {
  cleanLocalDeployDir,
  listRunningProcesses,
  revealInExplorer,
  stopLocalRunner,
} from '../../services/localOpsService';
import { useProjectStore } from '../../stores/useProjectStore';
import { useUIStore } from '../../stores/useUIStore';
import i18n from 'i18next';
import { exportProjectObjectWithProgress } from '../../services/objectExportService';

export interface GeneralActionContext {
  action: string;
  payload?: any;
  currentView: any;
  activeObject: any;
  store: any;
  ui: any;
  handleSetView: (view: any) => void;
  handleSave: () => Promise<any>;
}

export const handleGeneralRibbonActions = async (ctx: GeneralActionContext): Promise<boolean> => {
  const { action, payload, activeObject, store, ui, handleSetView, handleSave } = ctx;

  switch (action) {
    case 'relationships': handleSetView({ type: 'relationships' }); return true;
    case 'dbstudio_backend': handleSetView({ type: 'dbstudio_backend' }); return true;
    case 'roadmap_view': handleSetView({ type: 'roadmap_view' }); return true;
    case 'project_dashboard': handleSetView({ type: 'project_management', panel: 'dashboard' }); return true;
    case 'project_requirements': handleSetView({ type: 'project_management', panel: 'requirements' }); return true;
    case 'project_vmodel': handleSetView({ type: 'project_management', panel: 'vmodel' }); return true;
    case 'project_dotnet': handleSetView({ type: 'project_management', panel: 'dotnet' }); return true;
    case 'project_sqlite': handleSetView({ type: 'project_management', panel: 'sqlite' }); return true;
    case 'project_rebuild': handleSetView({ type: 'project_management', panel: 'rebuild' }); return true;
    case 'version_control': handleSetView({ type: 'version_control' }); return true;
    case 'create_custom_component': handleSetView({ type: 'custom_component_designer' }); return true;
    case 'manage_custom_components': handleSetView({ type: 'custom_components_manager' }); return true;
    case 'api_import': handleSetView({ type: 'api_import' }); return true;
    case 'live_sync': handleSetView({ type: 'live_sync' }); return true;
    case 'sharepoint_import': ui.setShowSharePointWizard(true); return true;
    case 'import_excel': ui.setShowExcelWizard(true); return true;

    case 'import_access':
    case 'import_access_mdb':
    case 'open_access_mdb':
    case 'access_wasm_migration':
      ui.setShowAccessMdbModal(true);
      return true;

    case 'open_ast_sync':
    case 'open_roundtrip_sync':
    case 'code_reverse_sync':
      ui.setShowAstCodeSyncModal(true);
      return true;

    case 'import_schema': ui.setShowSchemaWizard(true); return true;
    case 'generate_dummy': ui.setShowDummyDataWizard(true); return true;

    case 'export_excel': {
      const liveStore = useProjectStore.getState();
      const cv = ui.currentView;
      if (cv.type === 'query_designer' || cv.type === 'query_results') {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'query', objectId: cv.queryId, format: 'XLSX' });
        return true;
      }
      if (cv.type === 'report_designer' || cv.type === 'report_view') {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'report', objectId: cv.reportId, format: 'XLSX' });
        return true;
      }
      const activeTable = activeObject && 'fields' in activeObject ? (activeObject as Table).id : null;
      ui.setExcelExportTableId(activeTable);
      ui.setShowExcelExportModal(true);
      return true;
    }

    case 'export_pdf':
    case 'export_json':
    case 'export_csv': {
      const liveStore = useProjectStore.getState();
      const cv = ui.currentView;
      const format = action === 'export_pdf' ? 'PDF' : action === 'export_json' ? 'JSON' : 'CSV';
      if (cv.type === 'query_designer' || cv.type === 'query_results') {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'query', objectId: cv.queryId, format });
        return true;
      }
      if (cv.type === 'report_designer' || cv.type === 'report_view') {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'report', objectId: cv.reportId, format });
        return true;
      }
      if (cv.type === 'table_data' || cv.type === 'table_designer') {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'table', objectId: cv.tableId, format });
        return true;
      }
      const fallbackTable = activeObject && 'fields' in activeObject ? (activeObject as Table) : liveStore.tables?.[0];
      if (fallbackTable) {
        void exportProjectObjectWithProgress(liveStore, ui, { objectType: 'table', objectId: fallbackTable.id, format });
      }
      return true;
    }

    case 'export_access':
    case 'export_sql':
    case 'load_backup':
      handleSetView({ type: 'api_import' });
      return true;

    case 'save':
      await handleSave();
      return true;

    case 'electron_settings': ui.setShowElectronSettings(true); return true;

    case 'security_manager':
      ui.setSecurityManagerTab('matrix');
      ui.setShowSecurityManager(true);
      return true;

    case 'open_security_auth':
    case 'open_security_ad':
      ui.setSecurityManagerTab('auth');
      ui.setShowSecurityManager(true);
      return true;

    case 'open_security_matrix':
    case 'open_security_group_perms':
      ui.setSecurityManagerTab('matrix');
      ui.setShowSecurityManager(true);
      return true;

    case 'open_security_roles':
    case 'open_security_init':
      ui.setSecurityManagerTab('roles');
      ui.setShowSecurityManager(true);
      return true;

    case 'open_security_scripts':
      ui.setSecurityManagerTab('script_generator');
      ui.setShowSecurityManager(true);
      return true;

    case 'audit_trail': handleSetView({ type: 'audit_trail' }); return true;
    case 'navigation_designer': handleSetView({ type: 'navigation_designer' }); return true;
    case 'logic_designer': handleSetView({ type: 'logic_designer' }); return true;
    case 'api_routing_designer': handleSetView({ type: 'api_routing_designer' }); return true;
    case 'lifecycle_designer': handleSetView({ type: 'lifecycle_designer' }); return true;
    case 'multi_tenancy_wizard': handleSetView({ type: 'multi_tenancy_wizard' }); return true;
    case 'data_seeder_view': handleSetView({ type: 'data_seeder_view' }); return true;
    case 'open_app_info': handleSetView({ type: 'app_info' }); return true;
    case 'theme_designer':
    case 'open_whitelabel': ui.setShowWhitelabelModal(true); return true;
    case 'open_whitelabel_doc': ui.setShowWhitelabelDocModal(true); return true;
    case 'open_client_approval': ui.setShowClientApprovalModal(true); return true;
    case 'open_openapi_exporter': ui.setShowOpenApiExporterModal(true); return true;
    case 'open_csv_migration': ui.setShowCsvMigrationModal(true); return true;
    case 'open_project_merger': ui.setShowProjectMergeModal(true); return true;
    case 'open_dach_template_hub':
    case 'open_template_hub': ui.setShowDachTemplateHubModal(true); return true;
    case 'import_smart_multiformat':
    case 'open_multiformat_import': ui.setShowMultiFormatImportModal(true); return true;

    case 'open_ai_copilot':
    case 'ai_copilot': {
      if (payload === 'query') {
        ui.setAiCopilotTab('query');
      } else if (payload === 'optimizer') {
        ui.setAiCopilotTab('optimizer');
      } else {
        ui.setAiCopilotTab('schema');
      }
      ui.setShowAiCopilotModal(true);
      return true;
    }

    case 'open_integrations': ui.setShowIntegrationsModal(true); return true;
    case 'open_envs': ui.setShowEnvModal(true); return true;
    case 'open_migrations': ui.setShowMigrationModal(true); return true;
    case 'open_schema_diff': ui.setShowSchemaDiffModal(true); return true;
    case 'open_openapi_mock':
    case 'open_swagger': ui.setShowOpenApiModal(true); return true;
    case 'open_security_rls':
    case 'open_rls': ui.setShowSecurityRlsModal(true); return true;
    case 'open_audit_trail':
    case 'open_audit': ui.setShowAuditTrailModal(true); return true;
    case 'open_deployment_modal': ui.setShowDeploymentModal(true); return true;
    case 'open_docker_deployer':
    case 'open_docker_compose':
    case 'docker_compose_deployer': ui.setShowDockerDeployerModal(true); return true;
    case 'open_cicd_pipeline':
    case 'open_github_actions':
    case 'open_gitlab_ci':
    case 'open_cicd': ui.setShowCicdPipelineModal(true); return true;
    case 'open_automation_modal':
    case 'open_n8n_export':
    case 'open_zapier_export':
    case 'export_n8n':
    case 'export_zapier':
    case 'open_nocode_automation': ui.setShowAutomationModal(true); return true;
    case 'open_webhook_hub':
    case 'open_inbound_webhooks':
    case 'open_webhook_simulator':
    case 'webhook_ingestion': ui.setShowWebhookHubModal(true); return true;
    case 'open_offline_sync': ui.setShowOfflineSyncModal(true); return true;
    case 'open_sync_matrix':
    case 'open_hybrid_replication':
    case 'multi_db_sync': ui.setShowSyncMatrixModal(true); return true;
    case 'open_construction_offline': ui.setShowConstructionOfflineModal(true); return true;
    case 'open_gaeb_interfaces':
    case 'open_gaeb':
    case 'open_datanorm':
    case 'open_zugferd': ui.setShowIndustryInterfacesModal(true); return true;
    case 'open_wordpress_generator':
    case 'wordpress_generator':
    case 'open_wordpress': ui.setShowWordPressModal(true); return true;
    case 'open_nextcloud_generator':
    case 'nextcloud_generator':
    case 'open_nextcloud': ui.setShowNextcloudModal(true); return true;
    case 'open_efcore_generator':
    case 'efcore_generator': ui.setShowEfCoreModal(true); return true;
    case 'open_desktop_packaging':
    case 'desktop_packaging': ui.setShowDesktopPackagingModal(true); return true;

    case 'open_bridge_runner':
      useBridgeStore.getState().setRunnerModalOpen(true);
      return true;

    case 'open_bridge_options':
      ui.setIsBackstageOpen(true);
      ui.setBackstageActiveTab('optionen');
      return true;

    case 'choose_local_deploy_dir': {
      if (!isTauriRuntime()) {
        ui.addToast('Ordnerauswahl ist nur in der Tauri Desktop-App verfügbar.', 'info');
        return true;
      }
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          directory: true,
          multiple: false,
          defaultPath: store.backendConfig.localDeployDir,
          title: 'Zielordner für Bereitstellung & lokale Ausführung wählen',
        });
        if (typeof selected === 'string' && selected.trim()) {
          if (selected.toLowerCase().includes('onedrive')) {
            ui.addToast('Hinweis: Dieser Ordner liegt in OneDrive – ein rein lokaler Pfad (z. B. C:\\Projekte) verhindert Build-Verzögerungen.', 'warning');
          }
          store.setBackendConfig({ ...store.backendConfig, localDeployDir: selected });
          await store.saveProject();
          ui.addToast(`Zielordner gespeichert: ${selected}`, 'success');
        }
      } catch (err: any) {
        ui.addToast(`Ordnerauswahl fehlgeschlagen: ${err?.message || err}`, 'error');
      }
      return true;
    }

    case 'open_version_control': {
      ui.setCurrentView({ type: 'version_control' });
      return true;
    }

    case 'clean_local_deploy_dir': {
      if (!isTauriRuntime()) return true;
      const dir = store.backendConfig.localDeployDir;
      if (!dir) {
        ui.addToast('Noch kein Zielordner konfiguriert.', 'info');
        return true;
      }
      try {
        const port = store.backendConfig.frontendPort || store.backendConfig.port || 5173;
        await stopLocalRunner(`runner_${port}`).catch(() => false);
        const count = await cleanLocalDeployDir(dir);
        ui.addToast(`Projektordner gesäubert (${count} Einträge entfernt, .git & .env behalten).`, 'success');
      } catch (err: any) {
        ui.addToast(`Säubern fehlgeschlagen: ${err?.message || err}`, 'error');
      }
      return true;
    }

    case 'reveal_deploy_dir': {
      if (!isTauriRuntime()) return true;
      const dir = useProjectStore.getState().backendConfig.localDeployDir;
      if (!dir) {
        ui.addToast('Noch kein Zielordner konfiguriert.', 'info');
        return true;
      }
      try {
        await revealInExplorer(dir);
      } catch (err: any) {
        ui.addToast(`Explorer-Fehler: ${err?.message || err}`, 'error');
      }
      return true;
    }

    case 'deploy_to_bridge_clean': {
      const liveStore = useProjectStore.getState();
      if (isTauriRuntime()) {
        if (!liveStore.projectId || !await backupBeforeChange('vor_clean_rebuild')) return true;
      }
      if (isTauriRuntime() && liveStore.backendConfig.localDeployDir) {
        try {
          const port = liveStore.backendConfig.frontendPort || 5174;
          const bePort = liveStore.backendConfig.port || 5000;
          // Alle tatsächlich laufenden Runner-Prozesse (Frontend + Backend) zuerst sauber stoppen
          const running = await listRunningProcesses().catch(() => []);
          const idsToStop = new Set<string>([
            ...running.map((p) => p.id),
            `runner_${port}`,
            `runner_5173`,
            `runner_5174`,
            `runner_${bePort}`,
            `runner_be_${bePort}`,
            `runner_maui_${port}`,
            `runner_maui_${bePort}`,
          ]);
          await Promise.all(
            Array.from(idsToStop).map((id) => stopLocalRunner(id).catch(() => false))
          );
          // Kurz warten, damit Windows Datei-Handles (.exe/.dll/.sqlite) im Backend-Ordner freigibt
          await new Promise((resolve) => setTimeout(resolve, 350));
          await cleanLocalDeployDir(liveStore.backendConfig.localDeployDir);
          ui.addToast('Vorher-Backup erstellt & Zielordner (Frontend + Backend) gesäubert – starte Clean Rebuild...', 'info');
        } catch (err: any) {
          ui.addToast(`Clean Rebuild abgebrochen: ${err?.message || err}`, 'error');
          return true;
        }
      }
      // Fällt durch in den regulären Build & Run Ablauf
    }

    case 'deploy_to_bridge': {
      const isCleanRebuild = action === 'deploy_to_bridge_clean';
      const bridgeStore = useBridgeStore.getState();
      const liveStore = useProjectStore.getState();

      if (isTauriRuntime()) {
        // 1. Echter Fenster-Check im Rust-Backend gegen mehrfaches F5-Drücken
        if (!isCleanRebuild) {
          if (useUIStore.getState().localLaunchState?.active) {
            return true;
          }
          const alreadyOpen = await focusRunnerWindowIfOpen().catch(() => false);
          if (alreadyOpen) {
            ui.addToast(i18n.t('dialogText.runnerJsConsole.f5AlreadyRunning'), 'info');
            return true;
          }
          // Selbstheilung: falls ein früheres Start-Flag hing, sauber zurücksetzen
          useUIStore.getState().setLocalLaunchState(null);
        }

        let targetDir = liveStore.backendConfig.localDeployDir;
        if (!targetDir) {
          try {
            const { open } = await import('@tauri-apps/plugin-dialog');
            const selected = await open({
              directory: true,
              multiple: false,
              title: 'Zielordner für lokale Bereitstellung & Ausführung wählen',
            });
            if (typeof selected !== 'string' || !selected.trim()) {
              ui.addToast('Bereitstellung abgebrochen (kein Zielordner gewählt).', 'info');
              return true;
            }
            if (selected.toLowerCase().includes('onedrive')) {
              ui.addToast('Hinweis: Dieser Ordner liegt in OneDrive – ein rein lokaler Pfad (z. B. C:\\Projekte) verhindert File-Locking beim Build.', 'warning');
            }
            targetDir = selected;
            liveStore.setBackendConfig({ ...liveStore.backendConfig, localDeployDir: targetDir });
            await liveStore.saveProject();
          } catch (err: any) {
            ui.addToast(`Ordnerauswahl fehlgeschlagen: ${err?.message || err}`, 'error');
            return true;
          }
        }

        if (useUIStore.getState().localLaunchState?.active) {
          return true;
        }

        // 2. Zielordner prüfen: nicht-leerer Ordner & Stack-Konflikt erkennen (Usability: F5 vs. Strg + F5)
        if (!isCleanRebuild) {
          const dirState = await inspectDeployDirState(targetDir).catch(() => ({
            exists: false,
            isEmpty: true,
            detectedStack: null,
          }));
          if (!dirState.isEmpty) {
            const currentLang = String(liveStore.backendConfig.language || '').toLowerCase();
            const normalizedCurrent =
              liveStore.backendConfig.frontendFramework === 'tauri' || currentLang === 'tauri'
                ? 'tauri'
                : currentLang === 'php-laravel'
                  ? 'laravel'
                  : currentLang;
            const existingStack = dirState.detectedStack?.toLowerCase() || null;
            if (existingStack && normalizedCurrent && existingStack !== normalizedCurrent) {
              ui.showMessage(
                i18n.t('dialogText.runnerJsConsole.f5StackConflictTitle'),
                i18n.t('dialogText.runnerJsConsole.f5StackConflictBody', {
                  existing: existingStack,
                  current: normalizedCurrent,
                }),
                'warning'
              );
              return true;
            }
            ui.addToast(i18n.t('dialogText.runnerJsConsole.f5DirNotEmptyTip'), 'info');
          }
        }

        const latestStoreForModal = useProjectStore.getState();
        const modalProjectName = latestStoreForModal.projectName || 'DB Studio App';
        ui.setLocalLaunchState({
          active: true,
          projectName: modalProjectName,
          targetDir,
          step: i18n.t('dialogText.runnerJsConsole.f5StepGenerating'),
        });
        // Give React one animation frame to paint the modal before synchronous code generation starts
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 25)));

        let unlistenRunnerReady: (() => void) | undefined;
        try {
          const { listen } = await import('@tauri-apps/api/event');
          unlistenRunnerReady = await listen('runner-progress', () => {
            useUIStore.getState().setLocalLaunchState(null);
          });
        } catch {
          // ignore if event listener unavailable
        }

        try {
          const macros = getSavedMacros();
          const latestStore = useProjectStore.getState();
          const cleanProjectName = sanitizeProjectName(latestStore.projectName || 'MyProject');
          const { generateBackendCode } = await import('../../utils/backendGenerators');
          let files = generateBackendCode(
            latestStore.tables,
            latestStore.relationships,
            latestStore.queries,
            latestStore.backendConfig,
            latestStore.forms,
            latestStore.reports,
            latestStore.pages,
            latestStore.customComponents,
            macros
          );
          if (latestStore.backendConfig.deploymentConfig) {
            const { generateDeploymentScripts } = await import('../../utils/generators/deploymentGenerator');
            const deployFiles = generateDeploymentScripts(
              latestStore.backendConfig,
              `Backend/${cleanProjectName}`,
              latestStore.tables,
              latestStore.relationships,
              latestStore.queries
            );
            files = [...files, ...deployFiles];
          }

          ui.setLocalLaunchState({
            active: true,
            projectName: latestStore.projectName || cleanProjectName,
            targetDir,
            step: i18n.t('dialogText.runnerJsConsole.f5StepOpening', { count: files.length }),
          });

          const fw = latestStore.backendConfig.frontendFramework;
          const isTauriStack =
            fw === 'tauri' ||
            (latestStore.backendConfig.language as string) === 'tauri';
          const stack = isTauriStack
            ? 'tauri-desktop'
            : fw === 'react'
              ? 'react-vite'
              : fw === 'vue'
                ? 'vue-vite'
                : fw === 'angular' || fw === 'angular-modern'
                  ? 'angular-app'
                  : latestStore.backendConfig.language === 'dotnet' || ['blazor', 'mudblazor', 'maui', 'maui-native'].includes(fw)
                    ? 'dotnet-ef'
                    : latestStore.backendConfig.language === 'nodejs'
                      ? 'node-express'
                      : 'react-vite';
          const port =
            ['react-vite', 'vue-vite', 'angular-app', 'tauri-desktop'].includes(stack)
              ? latestStore.backendConfig.frontendPort || 5174
              : latestStore.backendConfig.port || 5000;

          const res = await deployAndRunLocalProject({
            targetDir,
            projectName: latestStore.projectName || cleanProjectName,
            files: files.map((f: any) => ({ path: f.path, content: f.content })),
            stack,
            port,
            backendPort: latestStore.backendConfig.port || 5000,
            openWindow: true,
          });

          bridgeStore.addLog({
            type: 'stdout',
            timestamp: new Date().toISOString(),
            service: 'TauriRunner',
            message: `✅ ${res.message} (${res.targetDir})`,
          });
          ui.addToast(res.message, 'success');
        } catch (err: any) {
          ui.addToast(`Lokaler Start fehlgeschlagen: ${err?.message || err}`, 'error');
        } finally {
          if (unlistenRunnerReady) unlistenRunnerReady();
          useUIStore.getState().setLocalLaunchState(null);
        }
        return true;
      }

      const isOnline = await bridgeStore.checkHealth();

      if (!isOnline) {
        ui.addToast('Lokale Bridge ist nicht aktiv (Port 5050). Bitte starten Sie die Bridge auf Ihrem PC.', 'warning');
        bridgeStore.addLog({
          type: 'stderr',
          timestamp: new Date().toISOString(),
          service: 'Bridge',
          message: `⚠️ Lokale Bridge (${bridgeStore.config.host}:${bridgeStore.config.port}) ist nicht erreichbar. Bitte starten Sie die Bridge lokal auf Ihrem PC.`
        });
        bridgeStore.setRunnerModalOpen(true);
        return true;
      }

      ui.addToast('Generiere Anwendungscode und übertrage an lokale Bridge...', 'info');

      try {
        const macros = getSavedMacros();
        const cleanProjectName = sanitizeProjectName(store.projectName || 'MyProject');
        const { generateBackendCode } = await import('../../utils/backendGenerators');
        let files = generateBackendCode(
          store.tables,
          store.relationships,
          store.queries,
          store.backendConfig,
          store.forms,
          store.reports,
          store.pages,
          store.customComponents,
          macros
        );

        if (store.backendConfig.deploymentConfig) {
          const { generateDeploymentScripts } = await import('../../utils/generators/deploymentGenerator');
          const deployFiles = generateDeploymentScripts(
            store.backendConfig,
            `Backend/${cleanProjectName}`,
            store.tables,
            store.relationships,
            store.queries
          );
          files = [...files, ...deployFiles];
        }

        const deployPayload = {
          projectId: sanitizeProjectName(store.projectId || store.projectName || 'my-project'),
          projectName: store.projectName || 'MyProject',
          stack: {
            backendType: store.backendConfig.language || 'dotnet',
            frontendType: store.backendConfig.frontendFramework || 'react',
            databaseType: store.backendConfig.dbType || 'SQLite'
          },
          ports: {
            backendPort: store.backendConfig.port || 5000,
            frontendPort: store.backendConfig.frontendPort || 3000
          },
          options: {
            useSharedDependencies: bridgeStore.config.useSharedDependencies !== false,
            autoInstall: bridgeStore.config.autoInstall,
            autoMigrateDb: bridgeStore.config.autoMigrateDb,
            autoRun: bridgeStore.config.autoRun
          },
          files: files.map((f) => ({ path: f.path, content: f.content }))
        };

        await bridgeStore.deployProject(deployPayload);
        ui.addToast('Projekt erfolgreich an die lokale Bridge übertragen!', 'success');
      } catch (err: any) {
        ui.addToast(`Fehler bei der Bereitstellung: ${err.message}`, 'error');
        bridgeStore.addLog({
          type: 'stderr',
          timestamp: new Date().toISOString(),
          service: 'GeneratorError',
          message: `Generierungsfehler: ${err.message}`
        });
      }
      return true;
    }

    default:
      return false;
  }
};
