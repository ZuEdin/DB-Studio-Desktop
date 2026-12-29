import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface DbspValidationIssue {
  severity: 'error' | 'warning';
  path: string;
  message: string;
}

export interface DbspValidationReport {
  valid: boolean;
  projectId: string;
  projectName: string;
  tableCount: number;
  relationshipCount: number;
  queryCount: number;
  formCount: number;
  reportCount: number;
  issues: DbspValidationIssue[];
}

export interface GeneratedFileEntry {
  path: string;
  content: string;
}

export interface WriteTreeReport {
  success: boolean;
  targetDir: string;
  totalFiles: number;
  writtenFiles: number;
  skippedUnchanged: number;
  durationMs: number;
  manifestPath: string;
}

export type RustCodegenStack =
  | 'python-react'
  | 'laravel-react'
  | 'dotnet-react'
  | 'node-angular'
  | 'node-vue';

export async function validateDbspFileNative(filePath: string): Promise<DbspValidationReport> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer .dbsp-Validator ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<DbspValidationReport>('codegen_validate_dbsp_file', { filePath });
}

export async function validateDbspJsonNative(projectJson: string): Promise<DbspValidationReport> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer .dbsp-Validator ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<DbspValidationReport>('codegen_validate_dbsp_json', { projectJson });
}

/**
 * Writes generated project files atomically in Rust with SHA-256 unchanged-file skip
 * and .dbstudio-manifest.json tracking.
 */
export async function writeGeneratedProjectTreeNative(
  targetDir: string,
  files: GeneratedFileEntry[],
  cleanStale = false
): Promise<WriteTreeReport> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer Projektbaum-Writer ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<WriteTreeReport>('codegen_write_project_tree', {
    targetDir,
    files,
    cleanStale,
  });
}

/**
 * Reads a .dbsp file directly in Rust, validates it, generates the target stack deterministically,
 * and writes it to disk without sending source trees through the WebView.
 */
export async function generateFromDbspNative(
  dbspPath: string,
  stack: RustCodegenStack,
  targetDir: string
): Promise<WriteTreeReport> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer Rust-Codegenerator ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<WriteTreeReport>('codegen_generate_from_dbsp', {
    dbspPath,
    stack,
    targetDir,
  });
}

/**
 * Non-blocking helper for remaining TypeScript generators (Phase H4.2):
 * yields to the browser paint loop between chunks and streams the resulting
 * files directly to the native Rust SHA-256 tree writer when running in Desktop mode.
 */
export async function runGeneratorNonBlocking(
  generatorFn: () => Promise<Record<string, string>> | Record<string, string>,
  targetDir?: string
): Promise<{ files: GeneratedFileEntry[]; writeReport?: WriteTreeReport }> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const rawMap = await generatorFn();
  const files: GeneratedFileEntry[] = Object.entries(rawMap).map(([path, content]) => ({
    path,
    content,
  }));
  if (targetDir && isTauriRuntime()) {
    const writeReport = await writeGeneratedProjectTreeNative(targetDir, files, false);
    return { files, writeReport };
  }
  return { files };
}
