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

export async function executeProjectSqlNative(
  projectId: string,
  sql: string,
  maxRows = 10000
): Promise<SqliteQueryResult> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer SQLite-Zugriff ist nur in der Tauri Desktop-App verfügbar.');
  }
  return invokeIpc<SqliteQueryResult>('sqlite_execute_project_sql', {
    projectId,
    sql,
    maxRows,
  });
}

export async function accessInspectNativeOledb(
  filePath: string,
  password?: string,
  requestId?: string
): Promise<any> {
  if (!isTauriRuntime()) {
    throw new Error('Nativer ACE/OLEDB-Zugriff ist nur in der Tauri Desktop-App verfügbar.');
  }
  const bytes = await invokeIpc<ArrayBuffer>('access_inspect_native_oledb', {
    filePath,
    password: password || null,
    requestId: requestId || null,
  });
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export async function accessCancelNativeOledb(requestId?: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invokeIpc<boolean>('access_cancel_native_oledb', {
    requestId: requestId || null,
  });
}

export interface SqlitePageResult {
  columns: string[];
  rows: Record<string, any>[];
  totalCount: number;
  sqlitePath: string;
}

export async function sqliteSyncProjectTables(
  projectId: string,
  projectName: string,
  tables: Array<{
    name: string;
    fields: Array<{ name: string; type: string; isPrimaryKey?: boolean }>;
    data?: Record<string, any>[];
  }>
): Promise<string | null> {
  const sync = (copyLegacy: boolean | null) =>
    invokeIpc<string>('sqlite_sync_project_tables', { projectId, projectName, tables, copyLegacy });
  try {
    return await sync(null);
  } catch (error) {
    const prefix = 'LEGACY_SQLITE:';
    const reason = error instanceof Error ? error.message : String(error);
    if (!reason.startsWith(prefix)) throw error;
    const { message } = await import('@tauri-apps/plugin-dialog');
    const choice = await message(
      `Alte SQLite-Datei ohne Projekt-ID gefunden:\n${reason.slice(prefix.length)}\n\nGehört sie zu „${projectName}“ (ID ${projectId})?\nJa: Kopie übernehmen und Projekttabellen synchronisieren.\nNein: Neue Datenbank anlegen.\nDas Original bleibt erhalten.`,
      { title: 'SQLite-Zuordnung', buttons: 'YesNoCancel' }
    );
    if (choice !== 'Yes' && choice !== 'No') return null;
    return sync(choice === 'Yes');
  }
}

export async function sqliteQueryProjectPage(
  projectId: string,
  tableName: string,
  limit = 100,
  offset = 0
): Promise<SqlitePageResult> {
  return invokeIpc<SqlitePageResult>('sqlite_query_project_page', {
    projectId,
    tableName,
    limit,
    offset,
  });
}

export interface SqliteGlobalHit {
  tableName: string;
  matchedColumn: string;
  preview: string;
}

export async function sqliteGlobalSearch(
  projectId: string,
  query: string,
  limitPerTable = 5
): Promise<SqliteGlobalHit[]> {
  return invokeIpc<SqliteGlobalHit[]>('sqlite_global_search', {
    projectId,
    query,
    limitPerTable,
  });
}

export async function sqliteSearchProjectPage(
  projectId: string,
  tableName: string,
  options?: {
    searchQuery?: string;
    sortColumn?: string;
    sortDesc?: boolean;
    limit?: number;
    offset?: number;
  }
): Promise<SqlitePageResult> {
  return invokeIpc<SqlitePageResult>('sqlite_search_project_page', {
    projectId,
    tableName,
    searchQuery: options?.searchQuery || null,
    sortColumn: options?.sortColumn || null,
    sortDesc: options?.sortDesc ?? false,
    limit: options?.limit ?? 100,
    offset: options?.offset ?? 0,
  });
}

export type OnlineDbEngine = 'postgres' | 'mysql' | 'mssql';
export type OnlineSslMode = 'disable' | 'prefer' | 'require';

export interface DbConnectionProfile {
  id: string;
  name: string;
  engine: OnlineDbEngine;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  sslMode: OnlineSslMode;
  readOnly: boolean;
  sshEnabled: boolean;
  sshHost?: string | null;
  sshPort?: number | null;
  sshUser?: string | null;
  sshKeyPath?: string | null;
  lastConnectedAtMs?: number | null;
}

export interface SqlSafetyCheckResult {
  allowed: boolean;
  requiresConfirmation: boolean;
  isReadOnlyQuery: boolean;
  reason?: string | null;
}

export interface OnlineTestResult {
  success: boolean;
  latencyMs: number;
  serverVersion: string;
  message: string;
}

export interface OnlineColumnMeta {
  name: string;
  colType: string;
  isPrimaryKey: boolean;
  allowNull: boolean;
}

export interface OnlineTableMeta {
  name: string;
  fields: OnlineColumnMeta[];
}

export interface OnlineQueryResult {
  columns: string[];
  rows: Record<string, any>[];
  rowsAffected: number;
  latencyMs: number;
}

export async function listDbConnections(): Promise<DbConnectionProfile[]> {
  if (!isTauriRuntime()) return [];
  return invokeIpc<DbConnectionProfile[]>('list_db_connections');
}

export async function saveDbConnection(
  profile: DbConnectionProfile
): Promise<DbConnectionProfile[]> {
  return invokeIpc<DbConnectionProfile[]>('save_db_connection', { profile });
}

export async function deleteDbConnection(id: string): Promise<DbConnectionProfile[]> {
  return invokeIpc<DbConnectionProfile[]>('delete_db_connection', { id });
}

export async function checkSqlSafety(
  sql: string,
  readOnly: boolean
): Promise<SqlSafetyCheckResult> {
  return invokeIpc<SqlSafetyCheckResult>('check_sql_safety', { sql, readOnly });
}

export async function onlineDbTestConnection(
  profile: DbConnectionProfile
): Promise<OnlineTestResult> {
  return invokeIpc<OnlineTestResult>('online_db_test_connection', { profile });
}

export async function onlineDbInspectSchema(
  profile: DbConnectionProfile
): Promise<OnlineTableMeta[]> {
  return invokeIpc<OnlineTableMeta[]>('online_db_inspect_schema', { profile });
}

export async function onlineDbQuery(
  profile: DbConnectionProfile,
  sql: string,
  allowDestructive = false
): Promise<OnlineQueryResult> {
  return invokeIpc<OnlineQueryResult>('online_db_query', {
    profile,
    sql,
    allowDestructive,
  });
}

export async function onlineDbImportTables(
  profile: DbConnectionProfile,
  tableNames: string[],
  limitPerTable = 500
): Promise<any[]> {
  return invokeIpc<any[]>('online_db_import_tables', {
    profile,
    tableNames,
    limitPerTable,
  });
}

export interface NativeTransferResult {
  success: boolean;
  rowsProcessed: number;
  targetPath: string;
  message: string;
}

export interface NativeMockDataResult {
  success: boolean;
  rowsGenerated: number;
  durationMs: number;
  output: string;
}

export interface NativeMockSeedResult {
  success: boolean;
  rowsInserted: number;
  durationMs: number;
  sqlitePath: string;
}

export async function exportProjectTableToXlsxNative(
  projectId: string,
  tableName: string,
  targetPath: string
): Promise<NativeTransferResult> {
  return invokeIpc<NativeTransferResult>('excel_export_project_table_to_xlsx', {
    projectId,
    tableName,
    targetPath,
  });
}

export async function exportTableRowsToXlsxNative(
  targetPath: string,
  sheetName: string,
  headers: string[],
  rows: unknown[][]
): Promise<NativeTransferResult> {
  return invokeIpc<NativeTransferResult>('excel_export_table_to_xlsx', {
    targetPath,
    sheetName,
    headers,
    rows,
  });
}

export async function streamExportProjectTableCsvNative(
  projectId: string,
  tableName: string,
  targetPath: string,
  delimiter = ';'
): Promise<NativeTransferResult> {
  return invokeIpc<NativeTransferResult>('stream_export_project_table_csv', {
    projectId,
    tableName,
    targetPath,
    delimiter,
  });
}

export async function streamExportProjectTableJsonNative(
  projectId: string,
  tableName: string,
  targetPath: string
): Promise<NativeTransferResult> {
  return invokeIpc<NativeTransferResult>('stream_export_project_table_json', {
    projectId,
    tableName,
    targetPath,
  });
}

export async function generateMockRowsNative(
  tableName: string,
  fields: Array<{ name: string; type: string; length?: number; isAutoIncrement?: boolean; rendererType?: string }>,
  rowCount: number,
  format: 'sql' | 'json',
  locale = 'de'
): Promise<NativeMockDataResult> {
  return invokeIpc<NativeMockDataResult>('generate_mock_rows_native', {
    tableName,
    fields,
    rowCount,
    format,
    locale,
  });
}

export async function sqliteSeedMockRowsNative(
  projectId: string,
  tableName: string,
  fields: Array<{ name: string; type: string; length?: number; isAutoIncrement?: boolean; rendererType?: string }>,
  rowCount: number,
  locale = 'de'
): Promise<NativeMockSeedResult> {
  return invokeIpc<NativeMockSeedResult>('sqlite_seed_mock_rows', {
    projectId,
    tableName,
    fields,
    rowCount,
    locale,
  });
}
