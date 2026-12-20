import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface LanServerStatus {
  running: boolean;
  port: number;
  lanUrl?: string | null;
  projectId?: string | null;
}

export async function getLanServerStatus(): Promise<LanServerStatus> {
  if (!isTauriRuntime()) {
    return { running: false, port: 3030, lanUrl: null, projectId: null };
  }
  return invokeIpc<LanServerStatus>('get_lan_server_status');
}

export async function startLanTeamServer(
  port: number,
  projectId: string
): Promise<LanServerStatus> {
  return invokeIpc<LanServerStatus>('start_lan_team_server', { port, projectId });
}

export async function stopLanTeamServer(): Promise<LanServerStatus> {
  return invokeIpc<LanServerStatus>('stop_lan_team_server');
}
