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

export interface ToolCheckResult {
  installed: boolean;
  version?: string | null;
}

export interface DotnetSdkHealth {
  installed: boolean;
  version?: string | null;
  sdks: string[];
}

export interface EnvironmentHealth {
  osPlatform: string;
  dotnetSdk: DotnetSdkHealth;
  nodejs: ToolCheckResult;
  npm: ToolCheckResult;
  docker: ToolCheckResult;
  git: ToolCheckResult;
  rust: ToolCheckResult;
}

export interface KillPortResult {
  success: boolean;
  killedCount: number;
  pids: number[];
  message: string;
}

export async function getEnvironmentHealth(): Promise<EnvironmentHealth> {
  return invokeIpc<EnvironmentHealth>('get_environment_health');
}

export async function killPortProcess(port: number): Promise<KillPortResult> {
  return invokeIpc<KillPortResult>('kill_port_process', { port });
}

export async function getWindowsAutostart(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invokeIpc<boolean>('get_windows_autostart');
}

export async function setWindowsAutostart(enabled: boolean): Promise<boolean> {
  return invokeIpc<boolean>('set_windows_autostart', { enabled });
}

export type DockerComposePreset =
  | 'sqlite-fullstack'
  | 'postgres-fullstack'
  | 'mysql-fullstack'
  | 'api-only';

export type CicdProvider = 'github' | 'gitlab';
export type CicdStack = 'node-react' | 'dotnet' | 'tauri';

export interface CreateRemoteRepoResult {
  success: boolean;
  cloneUrl: string;
  htmlUrl: string;
  message: string;
}

export async function generateDockerCompose(
  targetDir: string,
  preset: DockerComposePreset,
  projectName: string,
  apiPort = 3001,
  frontendPort = 5173
): Promise<string> {
  return invokeIpc<string>('generate_docker_compose', {
    targetDir,
    preset,
    projectName,
    apiPort,
    frontendPort,
  });
}

export async function syncTauriIconsToProject(
  targetDir: string,
  customIconPath?: string | null
): Promise<number> {
  return invokeIpc<number>('sync_tauri_icons_to_project', {
    targetDir,
    customIconPath: customIconPath || null,
  });
}

export async function generateCicdPipeline(
  targetDir: string,
  provider: CicdProvider,
  stack: CicdStack
): Promise<string> {
  return invokeIpc<string>('generate_cicd_pipeline', { targetDir, provider, stack });
}

export async function createRemoteGitRepo(params: {
  provider: CicdProvider;
  token: string;
  repoName: string;
  isPrivate: boolean;
  targetDir?: string;
  gitlabBaseUrl?: string;
}): Promise<CreateRemoteRepoResult> {
  return invokeIpc<CreateRemoteRepoResult>('create_remote_git_repo', {
    provider: params.provider,
    token: params.token,
    repoName: params.repoName,
    isPrivate: params.isPrivate,
    targetDir: params.targetDir || null,
    gitlabBaseUrl: params.gitlabBaseUrl || null,
  });
}

export type DeployProtocol = 'ftp' | 'ftps' | 'sftp';

export interface DeployProfile {
  id: string;
  name: string;
  protocol: DeployProtocol;
  host: string;
  port: number;
  username: string;
  password: string;
  remotePath: string;
  healthCheckUrl?: string | null;
  lastDeployedAtMs?: number | null;
}

export interface DetectDeployFilesResult {
  buildRoot: string;
  fileCount: number;
  totalSizeKb: number;
  sampleFiles: string[];
}

export interface FtpActionResult {
  success: boolean;
  uploadedCount: number;
  failedCount: number;
  message: string;
}

export interface HealthCheckResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  message: string;
}

export async function listDeployProfiles(): Promise<DeployProfile[]> {
  if (!isTauriRuntime()) return [];
  return invokeIpc<DeployProfile[]>('list_deploy_profiles');
}

export async function saveDeployProfile(profile: DeployProfile): Promise<DeployProfile[]> {
  return invokeIpc<DeployProfile[]>('save_deploy_profile', { profile });
}

export async function deleteDeployProfile(id: string): Promise<DeployProfile[]> {
  return invokeIpc<DeployProfile[]>('delete_deploy_profile', { id });
}

export async function detectDeployFiles(targetDir: string): Promise<DetectDeployFilesResult> {
  return invokeIpc<DetectDeployFilesResult>('detect_deploy_files', { targetDir });
}

export async function testFtpConnection(profile: DeployProfile): Promise<FtpActionResult> {
  return invokeIpc<FtpActionResult>('test_ftp_connection', { profile });
}

export async function uploadDeployFiles(
  targetDir: string,
  profile: DeployProfile
): Promise<FtpActionResult> {
  return invokeIpc<FtpActionResult>('upload_deploy_files', { targetDir, profile });
}

export async function checkDeploymentHealth(url: string): Promise<HealthCheckResult> {
  return invokeIpc<HealthCheckResult>('check_deployment_health', { url });
}

export async function cancelFtpUpload(): Promise<boolean> {
  return invokeIpc<boolean>('cancel_ftp_upload');
}

export async function getAppLogsDir(): Promise<string> {
  return invokeIpc<string>('get_app_logs_dir');
}

export async function readRecentAppLogs(maxLines = 100): Promise<string> {
  if (!isTauriRuntime()) return '';
  return invokeIpc<string>('read_recent_app_logs', { maxLines });
}
