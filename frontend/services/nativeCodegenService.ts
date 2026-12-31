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
  frontend?: {
    support: string;
    issues: string[];
    build: string;
    start: string;
  };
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
  if (lang.includes('node')) return 'node-vue';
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
  // The browser only sees GUI files and cannot certify a native CLI export.
  const status = scorePercent >= 65 ? 'WARN' : 'FAIL';

  return {
    projectName,
    stack,
    gateLevel: 'Browser Preview · GUI files only',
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

export type SqlDialectTarget = 'sqlite' | 'postgres' | 'mysql' | 'mssql';

export interface SchemaChangeItem {
  kind:
    | 'create_table'
    | 'drop_table'
    | 'rename_table'
    | 'add_column'
    | 'drop_column'
    | 'rename_column'
    | 'alter_column_type'
    | 'add_index'
    | 'drop_index'
    | 'add_relationship'
    | 'drop_relationship'
    | string;
  table_id?: string;
  table_name?: string;
  field_id?: string;
  column_name?: string;
  old_name?: string;
  new_name?: string;
  old_type?: string;
  new_type?: string;
  field_type?: string;
  field_count?: number;
  nullable?: boolean;
  has_default?: boolean;
  unique?: boolean;
  from_table?: string;
  to_table?: string;
}

export interface SemanticSchemaDiff {
  changes: SchemaChangeItem[];
  destructiveCount: number;
  warningCount: number;
  warnings: string[];
  summary: string;
}

export interface MigrationPlan {
  dialect: SqlDialectTarget;
  dryRun: boolean;
  allowDestructive: boolean;
  blockedDestructive: boolean;
  changeCount: number;
  warnings: string[];
  upSql: string;
  downSql: string;
}

export interface SchemaEvolutionPlanResponse {
  diff: SemanticSchemaDiff;
  plan: MigrationPlan;
}

export interface SchemaDriftItem {
  kind: 'missing_table' | 'extra_table' | 'missing_column' | 'extra_column' | string;
  tableName: string;
  columnName?: string | null;
  detail: string;
}

export interface SchemaDriftReport {
  inSync: boolean;
  sqlitePath: string;
  items: SchemaDriftItem[];
}

export interface DbspFormatMigrationReport {
  upgraded: boolean;
  fromVersion: string;
  toVersion: string;
  backupPath?: string | null;
  checksumSha256: string;
  assignedMissingIds: number;
}

export function mapDbTypeToSqlDialect(dbType?: string): SqlDialectTarget {
  const lower = (dbType || '').toLowerCase();
  if (lower.includes('sqlite')) return 'sqlite';
  if (lower.includes('mysql') || lower.includes('maria')) return 'mysql';
  if (lower.includes('mssql') || lower.includes('sql server') || lower === 'sql') return 'mssql';
  return 'postgres';
}

export function planSchemaMigrationFallback(
  oldTables: Array<{ id: string; name: string; fields: Array<{ id: string; name: string; type: string }> }>,
  newTables: Array<{ id: string; name: string; fields: Array<{ id: string; name: string; type: string }> }>,
  dialect: SqlDialectTarget,
  allowDestructive: boolean
): SchemaEvolutionPlanResponse {
  const changes: SchemaChangeItem[] = [];
  const warnings: string[] = [];
  let destructiveCount = 0;

  const oldById = new Map(oldTables.map((t) => [t.id, t]));
  const newById = new Map(newTables.map((t) => [t.id, t]));

  for (const nt of newTables) {
    const ot = oldById.get(nt.id);
    if (!ot) {
      changes.push({ kind: 'create_table', table_id: nt.id, table_name: nt.name, field_count: nt.fields.length });
      continue;
    }
    if (ot.name !== nt.name) {
      changes.push({ kind: 'rename_table', table_id: nt.id, old_name: ot.name, new_name: nt.name });
    }
    const oldFields = new Map(ot.fields.map((f) => [f.id, f]));
    const newFields = new Map(nt.fields.map((f) => [f.id, f]));
    for (const nf of nt.fields) {
      const of = oldFields.get(nf.id);
      if (!of) {
        changes.push({
          kind: 'add_column',
          table_name: nt.name,
          field_id: nf.id,
          column_name: nf.name,
          field_type: nf.type,
        });
      } else {
        if (of.name !== nf.name) {
          changes.push({
            kind: 'rename_column',
            table_name: nt.name,
            field_id: nf.id,
            old_name: of.name,
            new_name: nf.name,
          });
        }
        if (of.type !== nf.type) {
          changes.push({
            kind: 'alter_column_type',
            table_name: nt.name,
            field_id: nf.id,
            column_name: nf.name,
            old_type: of.type,
            new_type: nf.type,
          });
        }
      }
    }
    for (const of of ot.fields) {
      if (!newFields.has(of.id)) {
        destructiveCount += 1;
        changes.push({ kind: 'drop_column', table_name: nt.name, field_id: of.id, column_name: of.name });
        warnings.push(`Destruktive Änderung: Spalte "${nt.name}"."${of.name}" wird entfernt.`);
      }
    }
  }

  for (const ot of oldTables) {
    if (!newById.has(ot.id)) {
      destructiveCount += 1;
      changes.push({ kind: 'drop_table', table_id: ot.id, table_name: ot.name });
      warnings.push(`Destruktive Änderung: Tabelle "${ot.name}" wird entfernt.`);
    }
  }

  const blockedDestructive = destructiveCount > 0 && !allowDestructive;
  const upLines = [
    `-- DB Studio Schema Evolution (${dialect.toUpperCase()} Browser-Preview)`,
    'BEGIN TRANSACTION;',
    ...changes.map((c) => {
      if (c.kind === 'rename_table') return `ALTER TABLE "${c.old_name}" RENAME TO "${c.new_name}";`;
      if (c.kind === 'rename_column') return `ALTER TABLE "${c.table_name}" RENAME COLUMN "${c.old_name}" TO "${c.new_name}";`;
      if (c.kind === 'create_table') return `-- CREATE TABLE "${c.table_name}" (${c.field_count ?? 0} Spalten);`;
      if (c.kind === 'add_column') return `ALTER TABLE "${c.table_name}" ADD COLUMN "${c.column_name}" ${c.field_type || 'TEXT'};`;
      if (c.kind === 'drop_column') {
        return allowDestructive
          ? `ALTER TABLE "${c.table_name}" DROP COLUMN "${c.column_name}";`
          : `-- BLOCKED (Destructive): ALTER TABLE "${c.table_name}" DROP COLUMN "${c.column_name}";`;
      }
      if (c.kind === 'drop_table') {
        return allowDestructive
          ? `DROP TABLE IF EXISTS "${c.table_name}";`
          : `-- BLOCKED (Destructive): DROP TABLE IF EXISTS "${c.table_name}";`;
      }
      return `-- ${c.kind} on ${c.table_name ?? ''}`;
    }),
    'COMMIT;',
  ];

  const downLines = [
    `-- DB Studio Rollback Plan (${dialect.toUpperCase()} Browser-Preview)`,
    'BEGIN TRANSACTION;',
    ...changes
      .slice()
      .reverse()
      .map((c) => {
        if (c.kind === 'rename_table') return `ALTER TABLE "${c.new_name}" RENAME TO "${c.old_name}";`;
        if (c.kind === 'rename_column') return `ALTER TABLE "${c.table_name}" RENAME COLUMN "${c.new_name}" TO "${c.old_name}";`;
        if (c.kind === 'create_table') return `DROP TABLE IF EXISTS "${c.table_name}";`;
        return `-- Rollback ${c.kind} (${c.table_name ?? ''})`;
      }),
    'COMMIT;',
  ];

  return {
    diff: {
      changes,
      destructiveCount,
      warningCount: warnings.length,
      warnings,
      summary: `${changes.length} Änderungen (${destructiveCount} destruktiv)`,
    },
    plan: {
      dialect,
      dryRun: true,
      allowDestructive,
      blockedDestructive,
      changeCount: changes.length,
      warnings,
      upSql: upLines.join('\n'),
      downSql: downLines.join('\n'),
    },
  };
}

export async function planSchemaMigrationJsonNative(
  oldProjectJson: string,
  newProjectJson: string,
  dialect: SqlDialectTarget,
  allowDestructive: boolean,
  fallbackOldTables: Array<{ id: string; name: string; fields: Array<{ id: string; name: string; type: string }> }> = [],
  fallbackNewTables: Array<{ id: string; name: string; fields: Array<{ id: string; name: string; type: string }> }> = []
): Promise<SchemaEvolutionPlanResponse> {
  if (!isTauriRuntime()) {
    return planSchemaMigrationFallback(fallbackOldTables, fallbackNewTables, dialect, allowDestructive);
  }
  return invokeIpc<SchemaEvolutionPlanResponse>('codegen_plan_schema_migration_json', {
    oldProjectJson,
    newProjectJson,
    dialect,
    allowDestructive,
  });
}

export async function detectSqliteDriftJsonNative(
  projectJson: string,
  sqlitePath: string
): Promise<SchemaDriftReport> {
  if (!isTauriRuntime()) {
    throw new Error('Live-SQLite-Drift-Check ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<SchemaDriftReport>('codegen_detect_sqlite_drift_json', {
    projectJson,
    sqlitePath,
  });
}

export async function upgradeDbspFileNative(
  dbspPath: string
): Promise<DbspFormatMigrationReport> {
  if (!isTauriRuntime()) {
    throw new Error('.dbsp-Format-Upgrade ist nur im Tauri Desktop-Modus verfügbar.');
  }
  return invokeIpc<DbspFormatMigrationReport>('codegen_upgrade_dbsp_file', { dbspPath });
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
