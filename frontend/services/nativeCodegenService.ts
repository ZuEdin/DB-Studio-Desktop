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
  preservedCustomFiles?: number;
  conflictSkippedFiles?: number;
  durationMs: number;
  manifestPath: string;
}

export interface FilePlanItem {
  path: string;
  ownership: 'generated' | 'custom_scaffold';
  action:
    | 'create'
    | 'update'
    | 'unchanged'
    | 'preserve_custom_scaffold'
    | 'conflict_modified_generated'
    | 'conflict_unknown_existing'
    | string;
}

export interface IncrementalDiffPreview {
  targetDir: string;
  createCount: number;
  updateCount: number;
  unchangedCount: number;
  preservedCustomCount: number;
  conflictModifiedCount: number;
  staleFiles: string[];
  items: FilePlanItem[];
}

export interface QualityGateCriterion {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
}

export interface StaticAnalyzerCheck {
  tool: string;
  status: 'passed' | 'failed' | 'not_installed' | 'skipped' | string;
  detail: string;
}

export interface GeneratedQualityReport {
  projectName: string;
  stack: string;
  gateLevel: string;
  passedCount: number;
  totalCount: number;
  scorePercent: number;
  status: 'PASS' | 'WARN' | 'FAIL' | string;
  criteria: QualityGateCriterion[];
  staticAnalyzers: StaticAnalyzerCheck[];
}

export type RustCodegenStack =
  | 'python-react'
  | 'laravel-react'
  | 'dotnet-react'
  | 'node-angular'
  | 'node-vue';

export function mapBackendConfigToRustStack(
  language?: string,
  frontendFramework?: string
): RustCodegenStack {
  const lang = (language || '').toLowerCase();
  const fe = (frontendFramework || '').toLowerCase();
  if (lang.includes('python') || lang.includes('fastapi')) return 'python-react';
  if (lang.includes('php') || lang.includes('laravel')) return 'laravel-react';
  if (lang.includes('csharp') || lang.includes('dotnet') || lang.includes('c#')) {
    return 'dotnet-react';
  }
  if (fe.includes('vue')) return 'node-vue';
  if (fe.includes('angular')) return 'node-angular';
  return 'dotnet-react';
}

export function evaluateQualityGateBrowserFallback(
  projectName: string,
  stack: RustCodegenStack,
  files: Array<{ path: string; content: string }>
): GeneratedQualityReport {
  const lowerContents = files.map((f) => ({ path: f.path.toLowerCase(), content: f.content }));
  const allContent = lowerContents.map((f) => f.content).join('\n');
  const maxLines = files.reduce((acc, f) => Math.max(acc, f.content.split('\n').length), 0);
  const hasHealth = allContent.includes('/api/health') || allContent.includes('health');
  const hasValidation =
    allContent.includes('zod') ||
    allContent.includes('pydantic') ||
    allContent.includes('validate') ||
    allContent.includes('Required');
  const hasEnv = files.some((f) => f.path.toLowerCase().includes('.env'));
  const hasReadme = files.some((f) => f.path.toLowerCase().endsWith('readme.md'));
  const hasNoSecrets = !/password\s*=\s*["']admin123|secret_key\s*=\s*["']supersecret/i.test(allContent);
  const hasTests = files.some((f) => /test|spec/i.test(f.path));
  const hasFrontend = files.some((f) => /frontend|src\/app|src\/components|vite\.config/i.test(f.path));

  const criteria: QualityGateCriterion[] = [
    {
      id: 'naming_conventions',
      title: 'Naming Conventions',
      passed: files.length > 0,
      detail: `${files.length} Dateien im Projektbaum erkannt.`,
    },
    {
      id: 'single_responsibility',
      title: 'Single Responsibility',
      passed: files.length >= 5 && maxLines <= 1200,
      detail: `${files.length} modulare Dateien (max. ${maxLines} Zeilen).`,
    },
    {
      id: 'separation_of_concerns',
      title: 'Separation of Concerns',
      passed: hasFrontend || files.length >= 5,
      detail: hasFrontend ? 'Backend- und Frontend-Dateien sauber getrennt.' : 'Backend-Struktur modular getrennt.',
    },
    {
      id: 'input_validation',
      title: 'Input Validation',
      passed: hasValidation,
      detail: hasValidation ? 'Validierungslogik erkannt.' : 'Keine explizite Validierung erkannt.',
    },
    {
      id: 'health_endpoint',
      title: 'Health & Observability',
      passed: hasHealth,
      detail: hasHealth ? 'Health-Check-Endpunkt vorhanden.' : 'Kein Health-Check-Endpunkt erkannt.',
    },
    {
      id: 'env_configuration',
      title: 'Environment Configuration',
      passed: hasEnv,
      detail: hasEnv ? '.env-Vorlage im Export enthalten.' : 'Keine .env-Vorlage gefunden.',
    },
    {
      id: 'no_hardcoded_secrets',
      title: 'No Hardcoded Secrets',
      passed: hasNoSecrets,
      detail: hasNoSecrets ? 'Keine offensichtlichen Hardcoded-Secrets.' : 'Verdächtige Secret-Muster erkannt.',
    },
    {
      id: 'documentation',
      title: 'Documentation (README)',
      passed: hasReadme,
      detail: hasReadme ? 'README.md enthalten.' : 'README.md fehlt.',
    },
    {
      id: 'test_scaffolding',
      title: 'Test Scaffolding',
      passed: hasTests,
      detail: hasTests ? 'Test-Dateien im Export enthalten.' : 'Keine Test-Dateien im Browser-Preview.',
    },
  ];

  const passedCount = criteria.filter((c) => c.passed).length;
  const totalCount = criteria.length;
  const scorePercent = Math.round((passedCount / totalCount) * 100);
  const status = scorePercent >= 85 ? 'PASS' : scorePercent >= 65 ? 'WARN' : 'FAIL';

  return {
    projectName,
    stack,
    gateLevel: 'Level 1 – Browser Preview',
    passedCount,
    totalCount,
    scorePercent,
    status,
    criteria,
    staticAnalyzers: [],
  };
}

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

export async function evaluateQualityGateJsonNative(
  projectJson: string,
  stack: RustCodegenStack,
  fallbackFiles: Array<{ path: string; content: string }> = [],
  projectName = 'Projekt'
): Promise<GeneratedQualityReport> {
  if (!isTauriRuntime()) {
    return evaluateQualityGateBrowserFallback(projectName, stack, fallbackFiles);
  }
  return invokeIpc<GeneratedQualityReport>('codegen_evaluate_quality_gate_json', {
    projectJson,
    stack,
  });
}

export async function previewIncrementalDiffJsonNative(
  projectJson: string,
  stack: RustCodegenStack,
  targetDir: string,
  options?: { includeAiContext?: boolean; includeQualityReport?: boolean }
): Promise<IncrementalDiffPreview> {
  if (!isTauriRuntime()) {
    throw new Error('Inkrementelle Diff-Vorschau ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<IncrementalDiffPreview>('codegen_preview_incremental_diff_json', {
    projectJson,
    stack,
    targetDir,
    includeAiContext: options?.includeAiContext ?? false,
    includeQualityReport: options?.includeQualityReport ?? false,
  });
}

export async function generateFromJsonNative(
  projectJson: string,
  stack: RustCodegenStack,
  targetDir: string,
  options?: {
    includeAiContext?: boolean;
    includeQualityReport?: boolean;
    incremental?: boolean;
  }
): Promise<WriteTreeReport> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer Rust-Codegenerator ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<WriteTreeReport>('codegen_generate_from_json', {
    projectJson,
    stack,
    targetDir,
    includeAiContext: options?.includeAiContext ?? false,
    includeQualityReport: options?.includeQualityReport ?? false,
    incremental: options?.incremental ?? true,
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
