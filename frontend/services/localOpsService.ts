import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface BackupResult {
  success: boolean;
  filePath: string;
  rotatedCount: number;
  totalBackups: number;
}

export interface BackupEntry {
  fileName: string;
  filePath: string;
  sizeKb: number;
  modifiedMs: number;
}

export interface LocalCmdResult {
  success: boolean;
  isRepo?: boolean | null;
  stdout: string;
  stderr: string;
}

export async function createLocalBackup(
  projectName: string,
  projectJson: string,
  backupDir?: string,
  maxKeep = 10
): Promise<BackupResult> {
  if (!isTauriRuntime()) {
    throw new Error('Lokale Backups sind nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<BackupResult>('create_local_backup', {
    projectName,
    projectJson,
    backupDir: backupDir || null,
    maxKeep,
  });
}

export async function listLocalBackups(backupDir?: string): Promise<BackupEntry[]> {
  if (!isTauriRuntime()) return [];
  return invokeIpc<BackupEntry[]>('list_local_backups', {
    backupDir: backupDir || null,
  });
}

export async function localGitStatus(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_status', { targetDir });
}

export async function localGitInit(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_init', { targetDir });
}

export async function localGitCommit(targetDir: string, message: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_commit', { targetDir, message });
}

export async function localGitBranches(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_branches', { targetDir });
}

export async function localGitPull(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_pull', { targetDir });
}

export async function localGitPush(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_push', { targetDir });
}

export async function localGitClone(repoUrl: string, targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_clone', { repoUrl, targetDir });
}

export async function localGitSetRemote(targetDir: string, remoteUrl: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('local_git_set_remote', { targetDir, remoteUrl });
}

export async function runDockerCompose(
  targetDir: string,
  action: 'up' | 'down' | 'ps'
): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('run_docker_compose', { targetDir, action });
}

export async function buildLocalTauriApp(targetDir: string): Promise<LocalCmdResult> {
  return invokeIpc<LocalCmdResult>('build_local_tauri_app', { targetDir });
}

export interface RunningProcessInfo {
  id: string;
  pid: number;
  projectName: string;
  targetDir: string;
  port: number;
  command: string;
  startedAtMs: number;
}

export async function listRunningProcesses(): Promise<RunningProcessInfo[]> {
  if (!isTauriRuntime()) return [];
  return invokeIpc<RunningProcessInfo[]>('list_running_processes');
}

export async function stopLocalRunner(id: string): Promise<boolean> {
  return invokeIpc<boolean>('stop_local_runner', { id });
}

export async function restartLocalRunner(
  targetDir: string,
  projectName: string,
  port: number
): Promise<boolean> {
  return invokeIpc<boolean>('restart_local_runner', { targetDir, projectName, port });
}

export async function checkPortInUse(port: number): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invokeIpc<boolean>('check_port_in_use', { port });
}

export async function cleanLocalDeployDir(targetDir: string): Promise<number> {
  return invokeIpc<number>('clean_local_deploy_dir', { targetDir });
}

export async function revealInExplorer(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  return invokeIpc<void>('reveal_in_explorer', { path });
}

export async function createAutoPreActionBackup(
  store: {
    projectId?: string | null;
    projectName?: string | null;
    tables?: any[];
    queries?: any[];
    reports?: any[];
    forms?: any[];
    charts?: any[];
    workflows?: any[];
    relationships?: any[];
    layout?: any;
    tableGroups?: any[];
    backendConfig?: any;
    lastSnapshot?: any;
    pages?: any[];
  },
  reason: string
): Promise<BackupResult | null> {
  if (!isTauriRuntime() || !store?.projectId) return null;
  try {
    const project = {
      id: store.projectId,
      name: store.projectName || 'Datenbank',
      lastModified: Date.now(),
      autoBackupReason: reason,
      data: {
        tables: store.tables || [],
        queries: store.queries || [],
        reports: store.reports || [],
        forms: store.forms || [],
        charts: store.charts || [],
        workflows: store.workflows || [],
        relationships: store.relationships || [],
        layout: store.layout || [],
        tableGroups: store.tableGroups || [],
        backendConfig: store.backendConfig || {},
        lastSnapshot: store.lastSnapshot,
        pages: store.pages || [],
      },
    };
    const json = JSON.stringify(project, null, 2);
    return await createLocalBackup(`${store.projectName || 'Datenbank'}_auto_${reason}`, json);
  } catch {
    return null;
  }
}
