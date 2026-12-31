import { checkCatalog } from './accessValidation';
import { getApiUrl } from '../../../stores/useConfigStore';
import { getAuthHeaders } from '../../../stores/useAuthStore';
import {
  AccessCapabilitiesInfo,
  AccessColumnDefinition,
  AccessDatabaseMetadata,
  AccessFormMetadata,
  AccessQueryMetadata,
  AccessReportMetadata,
  AccessTableDefinition,
} from './accessMetadataTypes';
import { convertAccessMetadataToDBSP, exportAccessToSqliteWasm } from './accessDbspConverter';
import { isTauriRuntime } from '../../../services/tauriIpc';
import { accessCancelNativeOledb, accessInspectNativeOledb } from '../../../services/nativeDbService';

export type {
  AccessExecutionPath,
  AccessCapabilitiesInfo,
  AccessTableDefinition,
  AccessColumnDefinition,
  AccessQueryMetadata,
  AccessFormMetadata,
  AccessReportMetadata,
  AccessDatabaseMetadata,
} from './accessMetadataTypes';

export class AccessMdbParser {
  public static async fetchCapabilities(): Promise<AccessCapabilitiesInfo | null> {
    if (isTauriRuntime()) {
      return {
        platform: 'windows',
        arch: 'x64',
        nodeEngine: 'tauri-rust',
        wasmSqliteAvailable: true,
        windowsOledbSupported: true,
        supportedExtensions: ['.accdb', '.mdb'],
      } as AccessCapabilitiesInfo;
    }
    try {
      const res = await fetch(getApiUrl('/api/access/capabilities'), {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  public static async inspectViaServer(
    buffer: ArrayBuffer,
    fileName: string,
    password?: string,
    signal?: AbortSignal
  ): Promise<AccessDatabaseMetadata> {
    if (isTauriRuntime()) {
      return this.parseAccessBuffer(buffer, fileName, password, signal);
    }
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64Data = btoa(binary);

    const res = await fetch(getApiUrl('/api/access/inspect'), {
      method: 'POST', signal,
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fileName, base64Data, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Server Access-Parser Fehler (${res.status})`);
    }
    checkCatalog(data.metadata);
    return { ...data.metadata, engineUsed: data.engine };
  }

  public static async parseAccessBuffer(
    buffer: ArrayBuffer, fileName: string, password?: string, signal?: AbortSignal
  ): Promise<AccessDatabaseMetadata> {
    signal?.throwIfAborted();
    if (!signal || typeof Worker === 'undefined') {
      const { BrowserAccess } = await import('./browserAccess');
      return BrowserAccess.parseAccessBuffer(buffer, fileName, password);
    }
    const worker = new Worker(new URL('./access.worker.ts', import.meta.url), { type: 'module' });
    let abort: (() => void) | undefined;
    try {
      return await new Promise<AccessDatabaseMetadata>((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort);
        worker.onerror = event => reject(new Error(event.message || 'Access-Parser konnte nicht gestartet werden.'));
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
        worker.postMessage({ buffer, name: fileName, password }, [buffer]);
      });
    } finally {
      if (abort) signal.removeEventListener('abort', abort);
      worker.terminate();
    }
  }

  public static async inspectViaNativeOledb(
    filePath: string,
    password?: string,
    signal?: AbortSignal
  ): Promise<AccessDatabaseMetadata> {
    signal?.throwIfAborted();
    const requestId = signal ? crypto.randomUUID() : undefined;
    let onAbort: (() => void) | undefined;
    const raw = await new Promise<any>((resolve, reject) => {
      if (signal && requestId) {
        onAbort = () => {
          void accessCancelNativeOledb(requestId).catch(() => {});
          reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      }
      accessInspectNativeOledb(filePath, password, requestId).then(resolve, reject);
    }).finally(() => {
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    });
    const fileName = filePath.split(/[\\/]/).pop() || 'database.accdb';
    const isAccdb = fileName.toLowerCase().endsWith('.accdb');

    const mapOleDbType = (dtName: string): string => {
      const upper = String(dtName || '').toUpperCase();
      if (upper.includes('INT64')) return 'BIGINT';
      if (upper === 'BYTE' || upper.includes('INT')) return 'INTEGER';
      if (upper.includes('BOOL')) return 'BOOLEAN';
      if (upper.includes('DECIMAL')) return 'DECIMAL';
      if (upper.includes('DOUBLE') || upper.includes('SINGLE') || upper.includes('FLOAT')) return 'FLOAT';
      if (upper === 'DATE' || upper === 'TIME') return upper;
      if (upper.includes('DATETIME')) return 'DATETIME';
      return 'VARCHAR';
    };

    checkCatalog(raw);
    const rawTables: any[] = raw.tables;
    const tables: AccessTableDefinition[] = rawTables.map((tbl) => {
      const cols: AccessColumnDefinition[] = (tbl.columns || []).map((c: any) => {
        const mapped = mapOleDbType(c.dataType);
        return {
          name: String(c.name),
          accessType: String(c.dataType || 'String'),
          mappedType: mapped,
          isPrimaryKey: Boolean(c.isPrimaryKey),
          isNullable: !c.isPrimaryKey,
          isAutoNumber: Boolean(c.isAutoNumber),
        };
      });
      return {
        name: String(tbl.name),
        isSystem: Boolean(tbl.isSystem),
        rowCount: tbl.rowCount,
        columns: cols,
        rows: tbl.rows,
        primaryKey: tbl.primaryKey,
      };
    });

    const relationships = Array.isArray(raw?.relationships) ? raw.relationships : [];
    const queries: AccessQueryMetadata[] = Array.isArray(raw?.queries) ? raw.queries : [];
    const forms: AccessFormMetadata[] = Array.isArray(raw?.forms) ? raw.forms : [];
    const reports: AccessReportMetadata[] = Array.isArray(raw?.reports) ? raw.reports : [];
    const macros = Array.isArray(raw?.macros) ? raw.macros : [];
    const vbaModules = Array.isArray(raw?.vbaModules) ? raw.vbaModules : [];

    return {
      fileName,
      fileSize: 0,
      warnings: raw.warnings,
      formatVersion: isAccdb ? 'ACE_16' : 'JET_4',
      formatName: `Native OLEDB (${raw?.provider || 'ACE'})`,
      pageSize: 4096,
      engineUsed: `windows_oledb (${raw?.provider || 'ACE'})`,
      accessComAvailable: typeof raw?.accessComAvailable === 'boolean' ? raw.accessComAvailable : undefined,
      tableCount: tables.filter((t) => !t.isSystem).length,
      relationshipCount: relationships.length,
      queryCount: queries.length,
      formCount: forms.length,
      reportCount: reports.length,
      macroCount: macros.length,
      vbaModuleCount: vbaModules.length,
      tables,
      relationships,
      queries,
      forms,
      reports,
      macros,
      vbaModules,
    };
  }

  public static convertToDBSP(metadata: AccessDatabaseMetadata) {
    return convertAccessMetadataToDBSP(metadata);
  }

  public static exportToSqliteWasm(metadata: AccessDatabaseMetadata) {
    return exportAccessToSqliteWasm(metadata);
  }
}
