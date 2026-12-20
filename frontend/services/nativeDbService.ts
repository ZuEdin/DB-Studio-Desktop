import { invokeIpc, isTauriRuntime } from './tauriIpc';

export interface SqliteColumnMeta {
  name: string;
  colType: string;
  notNull: boolean;
  isPrimaryKey: boolean;
}

export interface SqliteTableMeta {
  name: string;
  rowCount: number;
  columns: SqliteColumnMeta[];
}

export interface SqliteQueryResult {
  columns: string[];
  rows: Record<string, any>[];
  rowsAffected: number;
}

export async function sqliteInspectFile(dbPath: string): Promise<SqliteTableMeta[]> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer SQLite-Zugriff ist nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<SqliteTableMeta[]>('sqlite_inspect_file', { dbPath });
}

export async function sqliteExecuteQuery(
  dbPath: string,
  sql: string,
  params?: unknown[]
): Promise<SqliteQueryResult> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer SQLite-Zugriff ist nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<SqliteQueryResult>('sqlite_execute_query', {
    dbPath,
    sql,
    params: params ?? null,
  });
}

export async function accessInspectNativeOledb(
  filePath: string,
  password?: string
): Promise<any> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer ACE/OLEDB-Zugriff ist nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<any>('access_inspect_native_oledb', {
    filePath,
    password: password || null,
  });
}

export interface SqlitePageResult {
  columns: string[];
  rows: Record<string, any>[];
  totalCount: number;
  sqlitePath: string;
}

export async function sqliteSyncProjectTables(
  projectName: string,
  tables: Array<{
    name: string;
    fields: Array<{ name: string; type: string; isPrimaryKey?: boolean }>;
    data?: Record<string, any>[];
  }>
): Promise<string> {
  return invokeIpc<string>('sqlite_sync_project_tables', { projectName, tables });
}

export async function sqliteQueryProjectPage(
  projectName: string,
  tableName: string,
  limit = 100,
  offset = 0
): Promise<SqlitePageResult> {
  return invokeIpc<SqlitePageResult>('sqlite_query_project_page', {
    projectName,
    tableName,
    limit,
    offset,
  });
}
