import { useState, useEffect } from 'react';
import { Table, Query, Relationship } from '../../../../types/index';
import { getApiUrl } from '../../../../stores/useConfigStore';
import { getAuthHeaders } from '../../../../stores/useAuthStore';
import { useProjectStore } from '../../../../stores/useProjectStore';
import { FkError } from '../types';
import { parseDbConnectionMetadata, ShowMessageFn } from './dbstudioDefaults';
import { validateForeignKeysForSelection } from './dbstudioFkValidation';

interface UseDbstudioSyncParams {
  tables: Table[];
  queries: Query[];
  relationships: Relationship[];
  backendConfig: any;
  remoteServerUrl: string;
  selectedTables: Record<string, boolean>;
  setSelectedTables: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  selectedQueries: Record<string, boolean>;
  implementGoal: string;
  backendTemplate: 'express' | 'nestjs';
  genCrud: boolean;
  authProvider: 'jwt' | 'google' | 'github';
  enableRls: boolean;
  selfHostLang: 'nodejs' | 'csharp' | 'php' | 'python';
  setServerHealth: React.Dispatch<
    React.SetStateAction<{ connected: boolean; service?: string; version?: string; latency?: number } | null>
  >;
  showMessage: ShowMessageFn;
}

export function useDbstudioSync({
  tables,
  queries,
  relationships,
  backendConfig,
  remoteServerUrl,
  selectedTables,
  setSelectedTables,
  selectedQueries,
  implementGoal,
  backendTemplate,
  genCrud,
  authProvider,
  enableRls,
  selfHostLang,
  setServerHealth,
  showMessage,
}: UseDbstudioSyncParams) {
  const [isTestingServer, setIsTestingServer] = useState<boolean>(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [liveSyncStatus, setLiveSyncStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [liveSyncStatusMsg, setLiveSyncStatusMsg] = useState<string>('');

  const [externalSqlConnected, setExternalSqlConnected] = useState<boolean>(true);
  const [externalSqlLogs, setExternalSqlLogs] = useState<any[]>([]);
  const [isSyncingSql, setIsSyncingSql] = useState<boolean>(false);

  const [syncStatus, setSyncStatus] = useState<'idle' | 'testing' | 'generating' | 'uploading' | 'completed' | 'error'>('idle');
  const [syncLogs, setSyncLogs] = useState<string[]>([]);

  const [fkErrors, setFkErrors] = useState<FkError[]>([]);
  const [showFkValidationModal, setShowFkValidationModal] = useState(false);

  useEffect(() => {
    const targetUrl = remoteServerUrl
      ? remoteServerUrl.endsWith('/')
        ? remoteServerUrl.slice(0, -1)
        : remoteServerUrl
      : getApiUrl('');

    const fetchStatusAndLogs = async () => {
      try {
        const connQuery = `connectionString=${encodeURIComponent(backendConfig?.dbConnection || '')}&dbType=${encodeURIComponent(backendConfig?.dbType || '')}`;
        const res = await fetch(`${targetUrl}/api/db/connection-status?${connQuery}`, { headers: getAuthHeaders() });
        if (res.ok) {
          const data = await res.json();
          setExternalSqlConnected(data.connected);
        }
        const logsRes = await fetch(`${targetUrl}/api/db/sync-logs`, { headers: getAuthHeaders() });
        if (logsRes.ok) {
          const logsData = await logsRes.json();
          setExternalSqlLogs(logsData);
        }
      } catch (e) {
        console.warn('Fehler beim Abrufen des SQL Hintergrund-Status:', e);
      }
    };
    fetchStatusAndLogs();

    const interval = setInterval(async () => {
      await fetchStatusAndLogs();

      if (autoSyncEnabled) {
        setIsSyncingSql(true);
        try {
          const connMeta = parseDbConnectionMetadata(backendConfig?.dbConnection || '');
          const activeTables = tables.filter((t) => selectedTables[t.id]);
          const syncPayload: any = {
            tables: activeTables,
            queries,
            relationships,
          };
          if (backendConfig?.dbConnection) {
            syncPayload.connection = connMeta;
          }
          const syncRes = await fetch(`${targetUrl}/api/db/sync-all`, {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(syncPayload),
          });

          if (syncRes.ok) {
            const syncData = await syncRes.json();
            if (syncData.externalConnected === false) {
              setLiveSyncStatus('error');
              setLiveSyncStatusMsg('SQL-Server offline. Lokale IndexedDB dient als sichere Backupdatei.');
            } else {
              setLiveSyncStatus('success');
              setLiveSyncStatusMsg(`Hintergrund Auto-Sync erfolgreich durchgeführt um ${new Date().toLocaleTimeString()}!`);
            }
          }
        } catch (e) {
          console.warn('Fehler im Auto-Sync Push:', e);
          setLiveSyncStatus('error');
          setLiveSyncStatusMsg('Server-Schnittstelle nicht erreichbar. Lokale Offline-Kopie aktiv.');
        } finally {
          setIsSyncingSql(false);
        }
      }
    }, 7000);

    return () => clearInterval(interval);
  }, [autoSyncEnabled, tables, queries, relationships, remoteServerUrl, selectedTables, backendConfig]);

  const handleToggleExternalConnection = async (connected: boolean) => {
    try {
      const targetUrl = remoteServerUrl
        ? remoteServerUrl.endsWith('/')
          ? remoteServerUrl.slice(0, -1)
          : remoteServerUrl
        : getApiUrl('');
      const res = await fetch(`${targetUrl}/api/db/connection-toggle`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ connected }),
      });
      if (res.ok) {
        const data = await res.json();
        setExternalSqlConnected(data.connected);
        if (connected) {
          showMessage('SQL Server Online', 'Verbindung zum externen SQL Server wurde erfolgreich aktiviert.', 'success');
        } else {
          showMessage('Offline Modus aktiv', 'SQL Server getrennt. Die lokale IndexedDB wird als Sicherungskopie verwendet.', 'warning');
        }

        const logsRes = await fetch(`${targetUrl}/api/db/sync-logs`, { headers: getAuthHeaders() });
        if (logsRes.ok) {
          const logsData = await logsRes.json();
          setExternalSqlLogs(logsData);
        }
      }
    } catch (e) {
      console.warn('Failed to toggle connection:', e);
    }
  };

  const handleFixFkError = (toTableId: string) => {
    const updatedTables = { ...selectedTables, [toTableId]: true };
    setSelectedTables(updatedTables);
    const newErrors = validateForeignKeysForSelection(tables, relationships, updatedTables);
    setFkErrors(newErrors);
    if (newErrors.length === 0) {
      setShowFkValidationModal(false);
    }
    showMessage('Referenz-Fehler behoben', 'Die referenzierte Tabelle wurde automatisch ausgewählt.', 'success');
  };

  const handleFixAllFkErrors = () => {
    const updatedTables = { ...selectedTables };
    fkErrors.forEach((err) => {
      if (err.type === 'missing_table' && err.toTableId) {
        updatedTables[err.toTableId] = true;
      }
    });
    setSelectedTables(updatedTables);
    const newErrors = validateForeignKeysForSelection(tables, relationships, updatedTables);
    setFkErrors(newErrors);
    if (newErrors.length === 0) {
      setShowFkValidationModal(false);
    }
    showMessage('Alle Referenz-Fehler behoben', 'Alle abhängigen Tabellen wurden automatisch für den Upload ausgewählt.', 'success');
  };

  const executeUploadSimulation = () => {
    const selectedTableCount = Object.values(selectedTables).filter(Boolean).length;
    const selectedQueryCount = Object.values(selectedQueries).filter(Boolean).length;

    setSyncStatus('testing');
    setSyncLogs([]);

    const addLog = (msg: string, delay: number) => {
      setTimeout(() => {
        setSyncLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
      }, delay);
    };

    addLog('Verbindungsaufbau zur Team-Cloud-Infrastruktur...', 300);
    addLog('🔒 Lokale SQLite-Datenbank verschlüsselt exportiert.', 1000);
    addLog(`🔍 Analysiere Schema-Abweichungen für ${selectedTableCount} Tabellen und ${selectedQueryCount} Queries...`, 1800);

    setTimeout(() => setSyncStatus('generating'), 2500);
    addLog("🧠 AI-Copilot verarbeitet Ihren Implementierungswunsch: '" + implementGoal + "'", 2600);

    if (backendTemplate === 'express') {
      addLog('⚡ Generiere relationale SQL-Migrations-Skripte für PostgreSQL...', 3400);
      if (genCrud) addLog('🛠️ Erzeuge Express/NodeJS API-Routen inklusive Input-Validierung...', 4200);
    } else {
      addLog('⚡ Generiere relationale NestJS Modul-Schnittstellen und Service-Klassen...', 3400);
      if (genCrud) addLog('🛠️ Erzeuge NestJS Controller mit Dependency-Injection und Swagger-Annotationen...', 4200);
    }

    if (authProvider === 'jwt') {
      addLog('🔑 Konfiguriere JWT Authentifizierungs-Schnittstellen und Bearer Token Validation...', 4600);
    } else if (authProvider === 'google') {
      addLog('🔐 Konfiguriere OAuth2 Passport-Strategie für Google SSO...', 4600);
    } else if (authProvider === 'github') {
      addLog('🔐 Konfiguriere OAuth2 Passport-Strategie für GitHub SSO...', 4600);
    }

    if (enableRls) {
      addLog('🛡️ Generiere Row-Level Security (RLS) Policies für Team-Zugriffsschutz (Tenant-Isolation)...', 5000);
    }

    setTimeout(() => setSyncStatus('uploading'), 5500);
    addLog('☁️ Übertrage Schema-Änderungen in die Team-Cloud...', 5600);
    addLog('📡 Aktualisiere sys_sync_history in der Cloud-Datenbank...', 6300);
    addLog('👥 Sende Echtzeit-WebSocket Benachrichtigungen an Online-Teammitglieder...', 7000);

    setTimeout(() => {
      setSyncStatus('completed');
      showMessage(
        'Synchronisierung erfolgreich!',
        `${selectedTableCount} Tabellen und ${selectedQueryCount} Abfragen wurden erfolgreich in die Team Cloud geladen und implementiert.`,
        'success'
      );
    }, 7800);
  };

  const runSyncSimulation = () => {
    const selectedTableCount = Object.values(selectedTables).filter(Boolean).length;
    const selectedQueryCount = Object.values(selectedQueries).filter(Boolean).length;

    if (selectedTableCount === 0 && selectedQueryCount === 0) {
      showMessage('Auswahl leer', 'Bitte wählen Sie mindestens eine Tabelle oder Abfrage für den Upload in die Team Cloud aus.', 'warning');
      return;
    }

    const errors = validateForeignKeysForSelection(tables, relationships, selectedTables);
    if (errors.length > 0) {
      setFkErrors(errors);
      setShowFkValidationModal(true);
      return;
    }

    executeUploadSimulation();
  };

  const handleTestServerConnection = async () => {
    setIsTestingServer(true);
    const start = Date.now();
    try {
      const res = await fetch(`${remoteServerUrl}/api/health`, { method: 'GET' });
      const latency = Date.now() - start;
      if (res.ok) {
        const data = await res.json();
        setServerHealth({
          connected: true,
          service: data.service || 'DB Studio Self-Host',
          version: data.version || '1.0.0',
          latency,
        });
        showMessage('Verbindung Erfolgreich', `Self-Host Backend ist erreichbar unter ${remoteServerUrl} (${latency}ms).`, 'success');
      } else {
        setServerHealth({ connected: false });
        showMessage('Verbindungsfehler', `Server antwortete mit Status ${res.status}. Stellt sicher, dass das Backend läuft.`, 'warning');
      }
    } catch {
      setServerHealth({ connected: false });
      showMessage('Server Nicht Erreichbar', `Konnte keine Verbindung zu ${remoteServerUrl} herstellen. Modus bleibt auf lokal/offline.`, 'error');
    } finally {
      setIsTestingServer(false);
    }
  };

  const handlePushLiveSync = async () => {
    setIsUploading(true);
    setLiveSyncStatus('idle');
    try {
      const activeTables = tables.filter((t) => selectedTables[t.id]);
      const payload = {
        id: 'proj_default',
        name: 'DB Studio Active Project',
        description: implementGoal,
        dbType: 'SQLite',
        language: selfHostLang,
        data: {
          tables: activeTables,
          queries,
          relationships,
          updatedAt: new Date().toISOString(),
        },
      };

      const res = await fetch(`${remoteServerUrl}/api/projects`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        await fetch(`${remoteServerUrl}/api/sync`, {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            projectId: 'proj_default',
            prompt: implementGoal,
            metadata: { tablesCount: activeTables.length, queriesCount: queries.length },
          }),
        });

        const nowStr = new Date().toLocaleTimeString();
        setLastSyncedTime(nowStr);
        setServerHealth((prev) => (prev ? { ...prev, connected: true } : { connected: true, service: 'Self-Host Backend' }));
        setLiveSyncStatus('success');
        setLiveSyncStatusMsg(`Schema erfolgreich an ${remoteServerUrl} übertragen (${nowStr}).`);
        showMessage('Live Sync Erfolgreich', `Metadaten & Schema wurden live an ${remoteServerUrl} übertragen (${nowStr}).`, 'success');
      } else {
        setLiveSyncStatus('error');
        setLiveSyncStatusMsg(`Übertragung fehlgeschlagen. Server-Status: ${res.status}`);
        showMessage('Sync Fehlgeschlagen', `Server gab HTTP ${res.status} zurück.`, 'error');
      }
    } catch {
      setLiveSyncStatus('error');
      setLiveSyncStatusMsg(`Verbindung zu ${remoteServerUrl} fehlgeschlagen.`);
      showMessage('Sync Fehler', `Verbindung zu ${remoteServerUrl} fehlgeschlagen. Ist das Backend gestartet?`, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const applyPulledProject = async (proj: any, schemaData: any) => {
    const store = useProjectStore.getState();
    const targetTables = schemaData.tables || schemaData.Tables || [];
    const targetQueries = schemaData.queries || schemaData.Queries || [];

    store.loadProject({
      id: store.projectId || proj.id || proj.Id || 'proj_default',
      name: store.projectName || proj.name || proj.Name || 'Server Master Database',
      lastModified: Date.now(),
      data: {
        tables: targetTables,
        queries: targetQueries,
        relationships: schemaData.relationships || schemaData.Relationships || [],
        forms: store.forms?.length ? store.forms : schemaData.forms || schemaData.Forms || [],
        reports: store.reports?.length ? store.reports : schemaData.reports || schemaData.Reports || [],
        charts: store.charts?.length ? store.charts : schemaData.charts || schemaData.Charts || [],
        pages: store.pages?.length ? store.pages : schemaData.pages || schemaData.Pages || [],
        customComponents: store.customComponents?.length
          ? store.customComponents
          : schemaData.customComponents || schemaData.CustomComponents || [],
        workflows: store.workflows?.length ? store.workflows : schemaData.workflows || schemaData.Workflows || [],
        layout: store.layout?.length ? store.layout : schemaData.layout || schemaData.Layout || [],
        tableGroups: store.tableGroups?.length ? store.tableGroups : schemaData.tableGroups || schemaData.TableGroups || [],
        backendConfig: store.backendConfig
          ? { ...store.backendConfig, ...(schemaData.backendConfig || schemaData.BackendConfig || {}) }
          : schemaData.backendConfig ||
            schemaData.BackendConfig || {
              type: 'sqlite',
              name: 'MasterDB',
              language: 'csharp',
              auth: { enabled: true, provider: 'windows_ad' },
            },
      },
    });
    await store.saveProject();
    return { tablesCount: targetTables.length, queriesCount: targetQueries.length };
  };

  const handlePullMetadata = async () => {
    setIsDownloading(true);
    setLiveSyncStatus('idle');
    try {
      const targetUrl = remoteServerUrl
        ? remoteServerUrl.endsWith('/')
          ? remoteServerUrl.slice(0, -1)
          : remoteServerUrl
        : getApiUrl('');
      const res = await fetch(`${targetUrl}/api/projects`, { method: 'GET', headers: getAuthHeaders() });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const detailedMsg = `Download fehlgeschlagen. Server HTTP-Status: ${res.status} ${res.statusText}\n${errText ? 'Server-Antwort: ' + errText.slice(0, 300) : ''}`;
        setLiveSyncStatus('error');
        setLiveSyncStatusMsg(detailedMsg);
        showMessage('Sync Fehler', detailedMsg, 'error');
        return;
      }

      const data = await res.json();
      let projectToLoad: any = Array.isArray(data) && data.length > 0 ? data[0] : data && typeof data === 'object' ? data.project || data : null;

      const projId = projectToLoad?.id || projectToLoad?.Id;
      if (projectToLoad && !projectToLoad.data && !projectToLoad.Data && projId) {
        try {
          const detailRes = await fetch(`${targetUrl}/api/projects/${projId}`, { headers: getAuthHeaders() });
          if (detailRes.ok) {
            const detailData = await detailRes.json();
            if (detailData) projectToLoad = detailData.project || detailData;
          }
        } catch (e) {
          console.warn('Fehler beim Abrufen der Projekt-Details:', e);
        }
      }

      for (const jsonKey of ['dataJson', 'DataJson'] as const) {
        if (projectToLoad && typeof projectToLoad[jsonKey] === 'string') {
          try {
            projectToLoad.data = JSON.parse(projectToLoad[jsonKey]);
          } catch (e) {
            console.warn(`[DbstudioSync] Invalid ${jsonKey} payload:`, e);
          }
        }
      }

      const schemaData =
        projectToLoad?.data ||
        projectToLoad?.Data ||
        (projectToLoad?.tables || projectToLoad?.Tables
          ? {
              tables: projectToLoad.tables || projectToLoad.Tables,
              queries: projectToLoad.queries || projectToLoad.Queries || [],
              relationships: projectToLoad.relationships || projectToLoad.Relationships || [],
            }
          : null);

      if (projectToLoad && schemaData) {
        const { tablesCount, queriesCount } = await applyPulledProject(projectToLoad, schemaData);
        const statusMsg = `Server-Metadaten (${tablesCount} Tabellen, ${queriesCount} Abfragen) erfolgreich in lokale IndexedDB importiert.`;
        setLiveSyncStatus('success');
        setLiveSyncStatusMsg(statusMsg);
        showMessage('Live Sync Erfolgreich', statusMsg, 'success');
      } else if (Array.isArray(data) && data.length === 0) {
        try {
          const introspectRes = await fetch(`${targetUrl}/api/db/introspect`, {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ type: 'mssql', host: 'localhost', port: 1433, database: 'production_db' }),
          });
          if (introspectRes.ok) {
            const introspectData = await introspectRes.json();
            const introspectedProj = introspectData.project;
            if (introspectedProj?.data) {
              const { tablesCount } = await applyPulledProject(introspectedProj, introspectedProj.data);
              const statusMsg = `SQL-Server Introspection erfolgreich! ${tablesCount} Tabellen & Live-Datensätze von ${targetUrl} heruntergeladen und in IndexedDB gespeichert.`;
              setLiveSyncStatus('success');
              setLiveSyncStatusMsg(statusMsg);
              showMessage('SQL Server Introspection Erfolgreich', statusMsg, 'success');
              return;
            }
          }
        } catch (e) {
          console.warn('Introspection Versuch fehlgeschlagen:', e);
        }

        const emptyInfo = `Der Server (${targetUrl}) ist online und antwortet, hat aber aktuell noch keine Projekte/Schemas gespeichert (Antwort: []).\n\nTipp: Nutzen Sie "Schema auf Server hochladen (Push)", um Ihr lokales DB-Studio Schema auf den Server zu pushen oder führen Sie eine Live Introspection durch.`;
        setLiveSyncStatus('error');
        setLiveSyncStatusMsg(emptyInfo);
        showMessage('Keine Daten auf Server', emptyInfo, 'info');
      } else {
        const rawPreview = JSON.stringify(data, null, 2);
        const truncatedPreview = rawPreview.length > 600 ? rawPreview.slice(0, 600) + '\n...' : rawPreview;
        const detailedMsg = `Keine gültigen Metadaten auf dem Server (${targetUrl}) gefunden.\n\nEmpfangene Server-Antwort:\n${truncatedPreview}`;
        setLiveSyncStatus('error');
        setLiveSyncStatusMsg(detailedMsg);
        showMessage('Sync Fehler', detailedMsg, 'error');
      }
    } catch (err: any) {
      const detailedMsg = `Verbindung zu ${remoteServerUrl} fehlgeschlagen: ${err?.message || err}`;
      setLiveSyncStatus('error');
      setLiveSyncStatusMsg(detailedMsg);
      showMessage('Sync Fehler', detailedMsg, 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  return {
    isTestingServer,
    autoSyncEnabled,
    setAutoSyncEnabled,
    lastSyncedTime,
    isUploading,
    isDownloading,
    liveSyncStatus,
    liveSyncStatusMsg,
    externalSqlConnected,
    externalSqlLogs,
    isSyncingSql,
    syncStatus,
    syncLogs,
    fkErrors,
    showFkValidationModal,
    setShowFkValidationModal,
    handleToggleExternalConnection,
    handleFixFkError,
    handleFixAllFkErrors,
    executeUploadSimulation,
    runSyncSimulation,
    handleTestServerConnection,
    handlePushLiveSync,
    handlePullMetadata,
  };
}
