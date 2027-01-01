import { useState, useEffect } from 'react';
import { Table, Query, Relationship } from '../../../../types/index';
import { useConfigStore, getApiUrl } from '../../../../stores/useConfigStore';
import { getAuthHeaders } from '../../../../stores/useAuthStore';
import { useProjectStore } from '../../../../stores/useProjectStore';
import { useDisclaimerStore } from '../../../../stores/useDisclaimerStore';
import { handleDownloadSelfHostZip } from '../utils/zipGenerator';
import { isTauriRuntime } from '../../../../services/tauriIpc';
import { deployAndRunLocalProject } from '../../../../services/sharedRuntimeService';
import { stopLocalRunner } from '../../../../services/localOpsService';
import {
  createInitialAuditLogs,
  createInitialRbacRoles,
  generateQuickRunnerCode,
  ShowMessageFn,
  SYSTEM_SCHEMA,
} from './dbstudioDefaults';
import { useDbstudioTeam } from './useDbstudioTeam';
import { useDbstudioSync } from './useDbstudioSync';

interface UseDbstudioBackendProps {
  tables: Table[];
  relationships: Relationship[];
  queries: Query[];
  showMessage: ShowMessageFn;
}

export const useDbstudioBackend = ({
  tables,
  relationships,
  queries,
  showMessage,
}: UseDbstudioBackendProps) => {
  const { config, updateConfig } = useConfigStore();
  const backendConfig = useProjectStore((state) => state.backendConfig);
  const [activeMode, setActiveMode] = useState<'local' | 'cloud'>('local');

  const [selectedTables, setSelectedTables] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    tables.forEach((t) => {
      initial[t.id] = true;
    });
    return initial;
  });

  const [selectedQueries, setSelectedQueries] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    queries.forEach((q) => {
      initial[q.id] = true;
    });
    return initial;
  });

  const [implementGoal, setImplementGoal] = useState('Kundenverwaltung und Rechnungs-Abfragen im Team bereitstellen');
  const [genCrud, setGenCrud] = useState(true);
  const [genTypes, setGenTypes] = useState(true);
  const [enableRls, setEnableRls] = useState(true);
  const [backendTemplate, setBackendTemplate] = useState<'express' | 'nestjs'>('express');
  const [authProvider, setAuthProvider] = useState<'jwt' | 'google' | 'github'>('jwt');
  const [selfHostLang, setSelfHostLang] = useState<'nodejs' | 'csharp' | 'php' | 'python'>('nodejs');
  const [subfolderPath, setSubfolderPath] = useState<string>('');
  const [includeWwwroot, setIncludeWwwroot] = useState<boolean>(true);
  const [showSelfHostConfigModal, setShowSelfHostConfigModal] = useState<boolean>(false);

  const [mainSectionTab, setMainSectionTab] = useState<
    'sync' | 'migrations' | 'api_playground' | 'webhooks' | 'security' | 'monitor' | 'self_host' | 'team' | 'deploy'
  >('sync');

  // --- DEPLOY Tab States ---
  const [deployedPort, setDeployedPort] = useState<number | null>(null);
  const [deployedPid, setDeployedPid] = useState<number | null>(null);
  const [runnerStatus, setRunnerStatus] = useState<'IDLE' | 'RUNNING' | 'STOPPED' | 'ERROR'>('IDLE');
  const [runnerLogs, setRunnerLogs] = useState<string[]>([]);
  const [isDeployingServer, setIsDeployingServer] = useState<boolean>(false);

  // --- Connection / Server Health ---
  const [remoteServerUrl, setRemoteServerUrl] = useState<string>(() => {
    const configApiUrl = useConfigStore.getState().config.apiUrl;
    return configApiUrl || 'http://localhost:5000';
  });
  const [serverHealth, setServerHealth] = useState<{
    connected: boolean;
    service?: string;
    version?: string;
    latency?: number;
  } | null>(null);
  const [backendDetected, setBackendDetected] = useState<boolean>(false);

  // --- MIGRATIONS / PLAYGROUND / SECURITY / MONITOR ---
  const [migrationDialect, setMigrationDialect] = useState<'sql' | 'drizzle' | 'knex' | 'prisma'>('sql');
  const [apiSpecTab, setApiSpecTab] = useState<'playground' | 'e2e_tests' | 'openapi' | 'postman'>('playground');
  const [playgroundTable, setPlaygroundTable] = useState<string>(tables[0]?.name || 'sys_projects');
  const [playgroundMethod, setPlaygroundMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('GET');
  const [playgroundPayload, setPlaygroundPayload] = useState<string>('{\n  "name": "Neuer Testeintrag",\n  "status": "AKTIV"\n}');
  const [playgroundResponse, setPlaygroundResponse] = useState<{
    status: number;
    statusText: string;
    timeMs: number;
    data: any;
  } | null>(null);
  const [isExecutingApiReq, setIsExecutingApiReq] = useState<boolean>(false);

  const [rbacRoles, setRbacRoles] = useState(() => createInitialRbacRoles(tables));
  const [selectedRole, setSelectedRole] = useState<string>('EDITOR');
  const [jwtExpiry, setJwtExpiry] = useState<string>('15m');
  const [rateLimitMax, setRateLimitMax] = useState<number>(120);
  const [corsOrigins, setCorsOrigins] = useState<string>('http://localhost:5000, http://localhost:3000, https://app.mydomain.com');

  const [qpsCount, setQpsCount] = useState<number>(24);
  const [avgLatency, setAvgLatency] = useState<number>(3.2);
  const [auditLogs, setAuditLogs] = useState(() => createInitialAuditLogs(tables));
  const [selectedSystemTable, setSelectedSystemTable] = useState<string>('sys_projects');

  const team = useDbstudioTeam({ backendDetected, remoteServerUrl, showMessage });
  const sync = useDbstudioSync({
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
  });

  useEffect(() => {
    if (remoteServerUrl && remoteServerUrl !== config.apiUrl) {
      updateConfig({ apiUrl: remoteServerUrl });
    }
  }, [remoteServerUrl]);

  useEffect(() => {
    const detectBackend = async () => {
      const configApiUrl = useConfigStore.getState().config.apiUrl;
      const detectUrl = configApiUrl || 'http://localhost:5000';
      try {
        const res = await fetch(`${detectUrl}/api/health`);
        const isJsonRes = res.ok && res.headers.get('content-type')?.includes('application/json');
        if (isJsonRes) {
          const data = await res.json();
          setBackendDetected(true);
          setRemoteServerUrl(detectUrl);
          setServerHealth({
            connected: true,
            service: data.Service || 'Enterprise Backend',
            version: data.Version || '2.1.0',
            latency: 5,
          });
          if (config.mode === 'REGISTERED') {
            setActiveMode('cloud');
            showMessage('Schnittstelle Erkannt', 'DB Studio Pro wurde automatisch mit dem laufenden Enterprise-Backend gekoppelt.', 'success');
          } else {
            setActiveMode('local');
            showMessage(
              'Simulation Aktiv',
              'Lokaler Simulations-Modus aktiv. Enterprise-Backend wurde erkannt, ist aber in den Einstellungen nicht auf PRODUKTIV gesetzt.',
              'info'
            );
          }

          try {
            const pRes = await fetch(`${detectUrl}/api/team/projects`, { headers: getAuthHeaders() });
            if (pRes.ok && pRes.headers.get('content-type')?.includes('application/json')) {
              const pData = await pRes.json();
              if (Array.isArray(pData)) team.setTeamProjects(pData);
            }

            const mRes = await fetch(`${detectUrl}/api/auth/ldap-check`, { headers: getAuthHeaders() });
            if (mRes.ok && mRes.headers.get('content-type')?.includes('application/json')) {
              const mData = await mRes.json();
              team.setAdConnected(Boolean(mData.isAdConfigured));
              if (mData.serverAddress) team.setAdServerAddress(mData.serverAddress);
              if (mData.baseDn) team.setAdBaseDn(mData.baseDn);
              if (Array.isArray(mData.users)) team.setTeamMembers(mData.users);
            }
          } catch (e) {
            console.error('Fehler beim Laden der Live-Daten:', e);
          }
        }
      } catch {
        console.log('Kein lokales Live-Backend detektiert. DB Studio läuft im Offline-Modus (Simulation aktiv).');
      }
    };
    detectBackend();
  }, []);

  const handleDeployServer = async () => {
    setIsDeployingServer(true);
    try {
      const codeToDeploy = generateQuickRunnerCode(selfHostLang, tables);
      if (isTauriRuntime()) {
        const targetDir = backendConfig?.localDeployDir;
        if (!targetDir) {
          showMessage('Zielordner fehlt', 'Bitte zuerst einen lokalen Bereitstellungsordner wählen.', 'warning');
          return;
        }
        const port = backendConfig?.frontendPort || backendConfig?.port || 5173;
        const files =
          selfHostLang === 'csharp'
            ? [{ path: 'Program.cs', content: codeToDeploy }]
            : [{ path: 'server.js', content: codeToDeploy }];
        const res = await deployAndRunLocalProject({
          targetDir,
          projectName: backendConfig?.projectName || 'DB Studio Live App',
          files,
          stack: selfHostLang === 'csharp' ? 'dotnet' : 'node-express',
          port,
          openWindow: true,
        });
        setDeployedPort(port);
        setRunnerStatus(res.runnerStarted ? 'RUNNING' : 'STOPPED');
        showMessage('Lokaler Runner gestartet', res.message, 'success');
        return;
      }
      const res = await fetch(getApiUrl('/api/deploy/run'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          code: codeToDeploy,
          language: selfHostLang,
          projectName: 'DB Studio Live App',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setDeployedPort(data.port);
        setDeployedPid(data.pid);
        setRunnerStatus('RUNNING');
        setRunnerLogs(data.logs || []);
        showMessage('Server Scharf Gestartet!', `Backend läuft aktiv auf internem Port ${data.port} (PID ${data.pid}).`, 'success');
      } else {
        const err = await res.json();
        showMessage('Bereitstellungsfehler', err.error || 'Server konnte nicht gestartet werden.', 'error');
      }
    } catch (e: any) {
      showMessage('Netzwerkfehler', 'Server-Deployment fehlgeschlagen: ' + e.message, 'error');
    } finally {
      setIsDeployingServer(false);
    }
  };

  const handleStopDeployedServer = async () => {
    if (!deployedPort) return;
    try {
      if (isTauriRuntime()) {
        await stopLocalRunner(`runner_${deployedPort}`);
        setRunnerStatus('STOPPED');
        setRunnerLogs((prev) => [...prev, `[SYSTEM] Process on port ${deployedPort} stopped by user.`]);
        showMessage('Server Gestoppt', `Server auf Port ${deployedPort} wurde beendet.`, 'info');
        return;
      }
      const res = await fetch(getApiUrl(`/api/deploy/stop/${deployedPort}`), {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        setRunnerStatus('STOPPED');
        setRunnerLogs((prev) => [...prev, `[SYSTEM] Process on port ${deployedPort} stopped by user.`]);
        showMessage('Server Gestoppt', `Server auf Port ${deployedPort} wurde beendet.`, 'info');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleToggleTable = (id: string) => {
    setSelectedTables((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleQuery = (id: string) => {
    setSelectedQueries((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSimulateTraffic = () => {
    const actions = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'SECURITY_CHECK'];
    const roles = ['ADMIN', 'EDITOR', 'VIEWER', 'GUEST'];
    const randomAction = actions[Math.floor(Math.random() * actions.length)];
    const randomRole = roles[Math.floor(Math.random() * roles.length)];
    const randomTable = tables[Math.floor(Math.random() * tables.length)]?.name || 'sys_projects';
    const latency = parseFloat((Math.random() * 8 + 0.5).toFixed(1));

    const newLog = {
      id: `log_${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      action: randomAction,
      user: `${randomRole.toLowerCase()}_user`,
      role: randomRole,
      details:
        randomAction === 'SECURITY_CHECK'
          ? `CHECK RBAC FOR ${randomTable}`
          : `${randomAction} FROM ${randomTable} (${latency}ms)`,
      latencyMs: latency,
      status: randomAction === 'SECURITY_CHECK' && randomRole === 'GUEST' ? ('WARN' as const) : ('SUCCESS' as const),
    };

    setAuditLogs((prev) => [newLog, ...prev.slice(0, 19)]);
    setQpsCount(Math.floor(Math.random() * 20 + 15));
    setAvgLatency(parseFloat((Math.random() * 3 + 1.5).toFixed(1)));
    showMessage('Traffic Simuliert', `Neuer DB Audit Event (${randomAction} on ${randomTable}) protokolliert.`, 'info');
  };

  const executeDownloadZip = () => {
    const langLabel =
      selfHostLang === 'nodejs'
        ? 'Node.js Express'
        : selfHostLang === 'csharp'
          ? '.NET 10 C#'
          : selfHostLang === 'php'
            ? 'PHP Laravel'
            : 'Python FastAPI';
    useDisclaimerStore.getState().requireConfirmation(`Self-Host Backend Export (${langLabel})`, () => {
      handleDownloadSelfHostZip(
        selfHostLang,
        tables,
        selectedTables,
        queries,
        selectedQueries,
        relationships,
        showMessage,
        team.adServerAddress,
        team.adBaseDn,
        team.adGroupMappings,
        team.adServiceAccountUsername,
        team.adServiceAccountPassword,
        subfolderPath,
        includeWwwroot
      );
    });
  };

  return {
    config,
    updateConfig,
    activeMode,
    setActiveMode,
    selectedTables,
    setSelectedTables,
    selectedQueries,
    setSelectedQueries,
    implementGoal,
    setImplementGoal,
    genCrud,
    setGenCrud,
    genTypes,
    setGenTypes,
    enableRls,
    setEnableRls,
    backendTemplate,
    setBackendTemplate,
    authProvider,
    setAuthProvider,
    selfHostLang,
    setSelfHostLang,
    subfolderPath,
    setSubfolderPath,
    includeWwwroot,
    setIncludeWwwroot,
    showSelfHostConfigModal,
    setShowSelfHostConfigModal,
    mainSectionTab,
    setMainSectionTab,
    deployedPort,
    deployedPid,
    runnerStatus,
    runnerLogs,
    setRunnerLogs,
    isDeployingServer,
    remoteServerUrl,
    setRemoteServerUrl,
    serverHealth,
    setServerHealth,
    migrationDialect,
    setMigrationDialect,
    apiSpecTab,
    setApiSpecTab,
    playgroundTable,
    setPlaygroundTable,
    playgroundMethod,
    setPlaygroundMethod,
    playgroundPayload,
    setPlaygroundPayload,
    playgroundResponse,
    setPlaygroundResponse,
    isExecutingApiReq,
    setIsExecutingApiReq,
    rbacRoles,
    setRbacRoles,
    selectedRole,
    setSelectedRole,
    jwtExpiry,
    setJwtExpiry,
    rateLimitMax,
    setRateLimitMax,
    corsOrigins,
    setCorsOrigins,
    qpsCount,
    avgLatency,
    auditLogs,
    selectedSystemTable,
    setSelectedSystemTable,
    backendDetected,
    setBackendDetected,
    ...team,
    ...sync,
    handleDeployServer,
    handleStopDeployedServer,
    handleToggleTable,
    handleToggleQuery,
    handleSimulateTraffic,
    executeDownloadZip,
    systemSchema: SYSTEM_SCHEMA,
  };
};
