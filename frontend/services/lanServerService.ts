import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface LanServerStatus {
  running: boolean;
  port: number;
  lanUrl?: string | null;
  httpsPort?: number | null;
  httpsUrl?: string | null;
  tlsMode?: string | null;
  projectId?: string | null;
  pairingToken?: string | null;
  bindHost?: string | null;
}

export interface LanServerStartOptions {
  enableHttps?: boolean;
  httpsPort?: number;
  certPath?: string;
  keyPath?: string;
  bindLan?: boolean;
}

export async function getLanServerStatus(): Promise<LanServerStatus> {
  if (!isTauriRuntime()) {
    return {
      running: false,
      port: 3030,
      lanUrl: null,
      httpsPort: 3443,
      httpsUrl: null,
      tlsMode: null,
      projectId: null,
    };
  }
  return invokeIpc<LanServerStatus>('get_lan_server_status');
}

export async function startLanTeamServer(
  port: number,
  projectId: string,
  options?: LanServerStartOptions
): Promise<LanServerStatus> {
  return invokeIpc<LanServerStatus>('start_lan_team_server', {
    port,
    projectId,
    enableHttps: options?.enableHttps ?? true,
    httpsPort: options?.httpsPort ?? 3443,
    certPath: options?.certPath || null,
    keyPath: options?.keyPath || null,
    bindLan: options?.bindLan ?? false,
  });
}

export async function stopLanTeamServer(): Promise<LanServerStatus> {
  return invokeIpc<LanServerStatus>('stop_lan_team_server');
}
