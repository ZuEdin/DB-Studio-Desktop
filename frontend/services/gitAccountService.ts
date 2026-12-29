import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './tauriIpc';
import { sanitizeProjectName } from '../utils/nameUtils';
import type {
  BackendConfig,
  CustomPage,
  Form,
  Query,
  Relationship,
  Report,
  Table,
  VirtualFile,
} from '../types/index';

export type GitProviderKind = 'github' | 'gitlab' | 'custom';

export interface GitAccountPublic {
  connected: boolean;
  provider: GitProviderKind;
  baseUrl: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl?: string | null;
  defaultRepoUrl?: string | null;
  defaultBranch: string;
  hasToken: boolean;
  tokenPreview: string;
  connectedAtMs: number;
}

export interface GitRemoteRepoInfo {
  name: string;
  fullName: string;
  cloneUrl: string;
  htmlUrl: string;
  defaultBranch: string;
  isPrivate: boolean;
}

export interface GitPublishFileEntry {
  path: String | string;
  content: string;
}

export interface GitPublishResult {
  success: boolean;
  targetDir: string;
  filesWritten: number;
  branch: string;
  remoteUrl: string;
  message: string;
  stdout: string;
  stderr: string;
}

export interface GitPublishSelection {
  includeDbsp: boolean;
  includeSchema: boolean;
  includeFrontend: boolean;
  includeBackend: boolean;
}

export interface GitPublishProjectInput {
  projectId: string | null;
  projectName: string;
  tables: Table[];
  relationships: Relationship[];
  queries: Query[];
  forms: Form[];
  reports: Report[];
  pages?: CustomPage[];
  customComponents?: any[];
  workflows?: any[];
  charts?: any[];
  layout?: any;
  tableGroups?: any;
  lastSnapshot?: any;
  tickets?: any[];
  chats?: any[];
  backendConfig: BackendConfig;
}

export async function getGitAccount(): Promise<GitAccountPublic | null> {
  if (!isTauriRuntime()) return null;
  return invoke<GitAccountPublic | null>('get_git_account');
}

export async function connectGitAccount(params: {
  provider: GitProviderKind;
  token: string;
  baseUrl?: string;
  usernameOverride?: string;
  emailOverride?: string;
}): Promise<GitAccountPublic> {
  return invoke<GitAccountPublic>('connect_git_account', {
    provider: params.provider,
    token: params.token,
    baseUrl: params.baseUrl || null,
    usernameOverride: params.usernameOverride || null,
    emailOverride: params.emailOverride || null,
  });
}

export async function disconnectGitAccount(): Promise<boolean> {
  return invoke<boolean>('disconnect_git_account');
}

export async function listGitRemoteRepos(): Promise<GitRemoteRepoInfo[]> {
  return invoke<GitRemoteRepoInfo[]>('list_git_remote_repos');
}

export async function createGitRepoWithAccount(
  repoName: string,
  isPrivate: boolean
): Promise<GitRemoteRepoInfo> {
  return invoke<GitRemoteRepoInfo>('create_git_repo_with_account', {
    repoName,
    isPrivate,
  });
}

export async function gitPublishProjectFiles(params: {
  projectName: string;
  targetDir?: string;
  remoteUrl: string;
  branch: string;
  commitMessage: string;
  files: { path: string; content: string }[];
}): Promise<GitPublishResult> {
  return invoke<GitPublishResult>('git_publish_project_files', {
    projectName: params.projectName,
    targetDir: params.targetDir?.trim() ? params.targetDir.trim() : null,
    remoteUrl: params.remoteUrl,
    branch: params.branch,
    commitMessage: params.commitMessage,
    files: params.files,
  });
}

function classifyGeneratedFile(filePath: string): 'schema' | 'frontend' | 'backend' {
  const norm = filePath.replace(/\\/g, '/').toLowerCase();
  if (
    norm.startsWith('database/') ||
    norm.includes('/database/migrations/') ||
    norm.startsWith('schema/') ||
    norm.endsWith('schema.sql')
  ) {
    return 'schema';
  }
  if (
    norm.startsWith('frontend/') ||
    norm.startsWith('tauriapp/') ||
    norm.includes('.client/') ||
    norm.includes('.maui/') ||
    norm.includes('.mauinative/') ||
    norm.includes('/client/') ||
    norm.includes('/angular') ||
    norm.includes('/vue') ||
    norm.includes('/react') ||
    norm.endsWith('.razor') ||
    norm.endsWith('.tsx') ||
    norm.endsWith('.jsx') ||
    norm.endsWith('.vue') ||
    norm.endsWith('vite.config.ts') ||
    norm.endsWith('angular.json')
  ) {
    return 'frontend';
  }
  return 'backend';
}

function buildSchemaReadme(projectName: string, tables: Table[], relationships: Relationship[]): string {
  const lines: string[] = [
    `# ${projectName} – Datenbank-Schema`,
    '',
    `Exportiert aus **DB Studio Pro** am ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC.`,
    '',
    `## Tabellen (${tables.length})`,
    '',
  ];

  for (const table of tables) {
    lines.push(`### \`${table.name}\``);
    lines.push('', '| Feld | Typ | PK | Pflicht | Standard |', '| --- | --- | :---: | :---: | --- |');
    for (const f of table.fields) {
      const pk = f.isPrimaryKey ? '✓' : '';
      const req = f.allowNull === false || f.isPrimaryKey ? '✓' : '';
      const def = f.defaultValue !== undefined && f.defaultValue !== null ? String(f.defaultValue) : '';
      lines.push(`| \`${f.name}\` | \`${f.type}\` | ${pk} | ${req} | ${def} |`);
    }
    lines.push('');
  }

  if (relationships.length > 0) {
    lines.push(`## Beziehungen (${relationships.length})`, '');
    const tableById = new Map(tables.map((t) => [t.id, t]));
    for (const rel of relationships) {
      const src = tableById.get(rel.fromTableId);
      const dst = tableById.get(rel.toTableId);
      const srcField = src?.fields.find((f) => f.id === rel.fromFieldId)?.name || rel.fromField || rel.fromFieldId;
      const dstField = dst?.fields.find((f) => f.id === rel.toFieldId)?.name || rel.toField || rel.toFieldId;
      lines.push(`- \`${src?.name || rel.fromTable || rel.fromTableId}.${srcField}\` → \`${dst?.name || rel.toTable || rel.toTableId}.${dstField}\` (${rel.type})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Stellt genau die vom Benutzer gewählten Artefakte für den Git-Upload zusammen:
 * - Projektdatei (.dbsp): vollständige, direkt in DB Studio Pro öffenbare Backup-Datei (<Projektname>.dbsp)
 * - Datenbank-Schema (schema/..., SQL-Skripte & schema/SCHEMA_README.md)
 * - Backend (generierter Server-/API-Code)
 * - Frontend (generierter Web-/Desktop-Frontend-Code)
 */
export async function buildGitPublishFiles(
  project: GitPublishProjectInput,
  selection: GitPublishSelection
): Promise<{
  files: { path: string; content: string }[];
  counts: { dbsp: number; schema: number; frontend: number; backend: number };
}> {
  const byPath = new Map<string, string>();
  const counts = { dbsp: 0, schema: 0, frontend: 0, backend: 0 };

  const activeConfig: BackendConfig = {
    ...project.backendConfig,
    projectName: sanitizeProjectName(project.backendConfig?.projectName || project.projectName || 'MyProject'),
  };

  const addFile = (path: string, content: string, bucket: 'dbsp' | 'schema' | 'frontend' | 'backend') => {
    const clean = path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean) return;
    if (!byPath.has(clean)) {
      counts[bucket] += 1;
    }
    byPath.set(clean, content);
  };

  if (selection.includeDbsp) {
    const dbspFilename = `${activeConfig.projectName}.dbsp`;
    const dbspPayload = JSON.stringify(
      {
        id: project.projectId || activeConfig.projectName,
        name: project.projectName || activeConfig.projectName,
        lastModified: Date.now(),
        data: {
          tables: project.tables,
          queries: project.queries,
          forms: project.forms,
          reports: project.reports,
          charts: project.charts || [],
          workflows: project.workflows || [],
          relationships: project.relationships,
          layout: project.layout || {},
          tableGroups: project.tableGroups || [],
          backendConfig: activeConfig,
          lastSnapshot: project.lastSnapshot,
          pages: project.pages || [],
          customComponents: project.customComponents || [],
          tickets: project.tickets || [],
          chats: project.chats || [],
        },
      },
      null,
      2
    );
    addFile(dbspFilename, dbspPayload, 'dbsp');
  }

  if (selection.includeSchema) {
    const { generateDatabaseScripts } = await import('../utils/generators/databaseGenerator');
    const dbScripts: VirtualFile[] = generateDatabaseScripts(
      project.tables,
      project.relationships,
      activeConfig,
      project.queries
    );
    for (const file of dbScripts) {
      const targetPath = file.path.replace(/\\/g, '/').startsWith('schema/')
        ? file.path
        : `schema/${file.path.replace(/^\/+/, '')}`;
      addFile(targetPath, file.content, 'schema');
    }

    addFile(
      'schema/SCHEMA_README.md',
      buildSchemaReadme(project.projectName || activeConfig.projectName, project.tables, project.relationships),
      'schema'
    );
  }

  if (selection.includeBackend || selection.includeFrontend) {
    const { generateBackendCode } = await import('../utils/backendGenerators');
    const generated = generateBackendCode(
      project.tables,
      project.relationships,
      project.queries,
      activeConfig,
      project.forms,
      project.reports,
      project.pages || [],
      project.customComponents || [],
      []
    );

    for (const file of generated) {
      const bucket = classifyGeneratedFile(file.path);
      if (bucket === 'schema') {
        if (selection.includeSchema) {
          addFile(file.path, file.content, 'schema');
        }
      } else if (bucket === 'frontend') {
        if (selection.includeFrontend) {
          addFile(file.path, file.content, 'frontend');
        }
      } else if (selection.includeBackend) {
        addFile(file.path, file.content, 'backend');
      }
    }
  }

  return {
    files: Array.from(byPath.entries()).map(([path, content]) => ({ path, content })),
    counts,
  };
}
