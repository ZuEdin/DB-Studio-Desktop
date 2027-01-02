import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface RuntimeStackStatus {
  id: string;
  label: string;
  description: string;
  kind: string;
  path: string;
  installed: boolean;
  sizeMb: number;
  envHint?: string | null;
}

export interface SharedRuntimesOverview {
  baseDir: string;
  stacks: RuntimeStackStatus[];
}

export interface RuntimeActionResult {
  success: boolean;
  stack: string;
  message: string;
  output: string;
}

export async function getSharedRuntimesStatus(): Promise<SharedRuntimesOverview | null> {
  if (!isTauriRuntime()) return null;
  return invokeIpc<SharedRuntimesOverview>('get_shared_runtimes_status');
}

export async function setSharedRuntimesDir(newDir: string): Promise<string> {
  return invokeIpc<string>('set_shared_runtimes_dir', { newDir });
}

export async function prepareSharedRuntime(stack: string): Promise<RuntimeActionResult> {
  return invokeIpc<RuntimeActionResult>('prepare_shared_runtime', { stack });
}

export async function updateSharedRuntime(stack: string): Promise<RuntimeActionResult> {
  return invokeIpc<RuntimeActionResult>('update_shared_runtime', { stack });
}

export async function linkProjectToSharedRuntime(
  projectDir: string,
  stack: string
): Promise<RuntimeActionResult> {
  return invokeIpc<RuntimeActionResult>('link_project_to_shared_runtime', {
    projectDir,
    stack,
  });
}

export async function cleanSharedRuntime(stack: string): Promise<RuntimeActionResult> {
  return invokeIpc<RuntimeActionResult>('clean_shared_runtime', { stack });
}

export interface GeneratedFileEntry {
  path: string;
  content: string;
}

export interface LocalDeployResult {
  success: boolean;
  targetDir: string;
  filesWritten: number;
  junctionLinked: boolean;
  runnerStarted: boolean;
  url: string;
  message: string;
}

export async function deployAndRunLocalProject(params: {
  targetDir: string;
  projectName: string;
  files: GeneratedFileEntry[];
  stack: string;
  port: number;
  backendPort?: number;
  openWindow: boolean;
}): Promise<LocalDeployResult> {
  return invokeIpc<LocalDeployResult>('deploy_and_run_local_project', params);
}

export async function openRunnerWindow(title: string, url: string): Promise<void> {
  return invokeIpc<void>('open_runner_window', { title, url });
}

export interface DeployDirInspection {
  exists: boolean;
  isEmpty: boolean;
  detectedStack?: string | null;
}

export async function focusRunnerWindowIfOpen(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invokeIpc<boolean>('focus_runner_window_if_open');
}

export async function inspectDeployDirState(targetDir: string): Promise<DeployDirInspection> {
  if (!isTauriRuntime() || !targetDir.trim()) {
    return { exists: false, isEmpty: true, detectedStack: null };
  }
  return invokeIpc<DeployDirInspection>('inspect_deploy_dir_state', { targetDir });
}

export interface SystemToolchainStatus {
  id: string;
  label: string;
  requiredFor: string;
  installed: boolean;
  version?: string | null;
  wingetAvailable: boolean;
  installCommand: string;
  downloadUrl: string;
}

export interface ToolchainInstallResult {
  success: boolean;
  toolId: string;
  message: string;
  restartRecommended: boolean;
}

export async function checkSystemToolchains(): Promise<SystemToolchainStatus[]> {
  if (!isTauriRuntime()) return [];
  return invokeIpc<SystemToolchainStatus[]>('check_system_toolchains');
}

export async function installSystemToolchain(toolId: string): Promise<ToolchainInstallResult> {
  return invokeIpc<ToolchainInstallResult>('install_system_toolchain', { toolId });
}
