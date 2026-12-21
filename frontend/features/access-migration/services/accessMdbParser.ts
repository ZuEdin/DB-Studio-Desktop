import MDBReader from 'mdb-reader';
import { Buffer } from 'buffer';
import { AccessDataTranspiler } from '../../../services/accessDataTranspiler';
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
import { accessInspectNativeOledb } from '../../../services/nativeDbService';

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
    password?: string
  ): Promise<AccessDatabaseMetadata> {
    if (isTauriRuntime()) {
      return this.parseAccessBuffer(buffer, fileName, password);
    }
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64Data = btoa(binary);

    const res = await fetch(getApiUrl('/api/access/inspect'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fileName, base64Data, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Server Access-Parser Fehler (${res.status})`);
    }
    return { ...data.metadata, engineUsed: data.engine };
  }

  public static async parseAccessBuffer(
    buffer: ArrayBuffer,
    fileName: string,
    password?: string
  ): Promise<AccessDatabaseMetadata> {
    const bytes = new Uint8Array(buffer);
    const nodeBuffer = Buffer.from(buffer);

    let formatVersion: AccessDatabaseMetadata['formatVersion'] = 'UNKNOWN';
    let formatName = 'Microsoft Access MDB/ACCDB';
    let pageSize = 2048;

    if (bytes.length >= 0x20) {
      const jetByte = bytes[0x14];
      if (jetByte === 0x00) {
        formatVersion = 'JET_3';
        formatName = 'Microsoft Access 97 (Jet 3.5, 2048B Pages)';
      } else if (jetByte === 0x01) {
        formatVersion = 'JET_4';
        formatName = 'Microsoft Access 2000-2003 (Jet 4.0, 2048B Pages)';
      } else if (jetByte === 0x02) {
        formatVersion = 'ACE_12';
        formatName = 'Microsoft Access 2007 (ACE 12.0, 4096B Pages)';
        pageSize = 4096;
      } else if (jetByte === 0x03) {
        formatVersion = 'ACE_14';
        formatName = 'Microsoft Access 2010 (ACE 14.0, 4096B Pages)';
        pageSize = 4096;
      } else if (jetByte >= 0x04) {
        formatVersion = 'ACE_16';
        formatName = 'Microsoft Access 2016-2021 / Office 365 (ACE 16.0, 4096B Pages)';
        pageSize = 4096;
      }
    }

    let tables: AccessTableDefinition[] = [];
    const relationships: AccessDatabaseMetadata['relationships'] = [];
    const extractedQueries: AccessQueryMetadata[] = [];
    const extractedForms: AccessFormMetadata[] = [];
    const extractedReports: AccessReportMetadata[] = [];

    try {
      const reader = new MDBReader(nodeBuffer, { password: password || undefined });
      const allTableNames = reader.getTableNames({ normalTables: true, systemTables: true, linkedTables: true });

      for (const tableName of allTableNames) {
        const isSystem = tableName.startsWith('MSys') || tableName.startsWith('~') || tableName.startsWith('f_');
        try {
          const mdbTable = reader.getTable(tableName);
          const rawColumns = mdbTable.getColumns();
          let primaryKey: string | undefined;

          const columns: AccessColumnDefinition[] = rawColumns.map((col) => {
            const isAuto = Boolean(col.autoLong || col.autoUUID);
            if (isAuto && !primaryKey) primaryKey = col.name;
            return {
              name: col.name,
              accessType: this.getAccessTypeName(col.type, isAuto),
              mappedType: this.mapMdbType(col.type),
              size: col.size || undefined,
              isPrimaryKey: isAuto,
              isNullable: col.nullable !== false,
              isAutoNumber: isAuto,
              isOleObject: col.type === 'ole' || col.type === 'binary',
              isMemoRtf: col.type === 'memo',
            };
          });

          let rawRows: any[] = [];
          try {
            rawRows = mdbTable.getData();
          } catch {
            rawRows = [];
          }

          const rows = rawRows.map((r) => {
            const rowObj: Record<string, any> = {};
            for (const col of columns) {
              const val = r[col.name];
              if (val === undefined || val === null) {
                rowObj[col.name] = null;
              } else if (val instanceof Date) {
                rowObj[col.name] = val.toISOString().split('T')[0];
              } else if (typeof val === 'bigint') {
                rowObj[col.name] = Number(val);
              } else if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
                const u8 = val instanceof Uint8Array ? val : new Uint8Array(val);
                rowObj[col.name] = col.isOleObject
                  ? (() => {
                      try {
                        return AccessDataTranspiler.stripOleHeader(u8).dataUrl;
                      } catch {
                        return `[Binary OLE ${u8.length} Bytes]`;
                      }
                    })()
                  : `[Binary BLOB ${u8.length} Bytes]`;
              } else if (typeof val === 'string' && col.isMemoRtf && val.includes('{\\rtf')) {
                rowObj[col.name] = AccessDataTranspiler.transpileRtf(val).html;
              } else {
                rowObj[col.name] = val;
              }
            }
            return rowObj;
          });

          if (!primaryKey && columns.length > 0) {
            const lowerTbl = tableName.toLowerCase();
            const idCol =
              columns.find((c) => {
                const lower = c.name.toLowerCase();
                return lower === 'id' || lower === `${lowerTbl}id` || lower.endsWith('id') || lower.endsWith('nr');
              }) || columns[0];
            if (idCol) {
              idCol.isPrimaryKey = true;
              primaryKey = idCol.name;
            }
          }

          tables.push({
            name: tableName,
            isSystem,
            rowCount: mdbTable.rowCount ?? rows.length,
            columns,
            rows,
            primaryKey,
          });
        } catch {
          // Skip unreadable table
        }
      }

      if (allTableNames.includes('MSysRelationships')) {
        try {
          const relData = reader.getTable('MSysRelationships').getData();
          for (const r of relData) {
            const fromTable = String(r.szReferencedObject || r.szObject || '');
            const toTable = String(r.szObject || '');
            const fromColumn = String(r.szReferencedColumn || r.szColumn || '');
            const toColumn = String(r.szColumn || '');
            if (fromTable && toTable && fromTable !== toTable && fromColumn && toColumn) {
              relationships.push({
                name: String(r.szRelationship || `rel_${fromTable}_${toTable}`),
                fromTable,
                fromColumn,
                toTable,
                toColumn,
                cascadeDelete: Boolean(Number(r.grbit || 0) & 0x00000100),
                cascadeUpdate: Boolean(Number(r.grbit || 0) & 0x00000200),
              });
            }
          }
        } catch {
          // Optional metadata
        }
      }

      if (allTableNames.includes('MSysObjects')) {
        try {
          const sysObjData = reader.getTable('MSysObjects').getData();
          const firstUserTable = tables.find((t) => !t.isSystem)?.name;
          for (const row of sysObjData) {
            const objName = String(row.Name || row.szName || '');
            const type = Number(row.Type || row.type || 0);
            if (!objName || objName.startsWith('~') || objName.startsWith('MSys') || objName.startsWith('f_')) continue;
            if (type === 5) {
              extractedQueries.push({
                id: `qry_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
                sql: `SELECT * FROM [${firstUserTable || 'Table'}]`,
              });
            } else if (type === -32768 || type === 0x80000000) {
              extractedForms.push({
                id: `frm_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
                sourceTable: firstUserTable,
              });
            } else if (type === -32764) {
              extractedReports.push({
                id: `rpt_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
                sourceTable: firstUserTable,
              });
            }
          }
        } catch {
          // Optional metadata
        }
      }
    } catch (parseError: any) {
      throw new Error(`Konnte Access-Datenbank nicht einlesen: ${parseError?.message || String(parseError)}`);
    }

    tables.sort((a, b) => (a.isSystem === b.isSystem ? a.name.localeCompare(b.name) : a.isSystem ? 1 : -1));

    return {
      fileName,
      fileSize: buffer.byteLength,
      formatVersion,
      formatName,
      pageSize,
      engineUsed: 'browser-mdb-reader',
      tableCount: tables.filter((t) => !t.isSystem).length,
      relationshipCount: relationships.length,
      queryCount: extractedQueries.length,
      formCount: extractedForms.length,
      reportCount: extractedReports.length,
      tables,
      relationships,
      queries: extractedQueries,
      forms: extractedForms,
      reports: extractedReports,
    };
  }

  private static mapMdbType(type: string): string {
    switch (type) {
      case 'boolean': return 'BOOLEAN';
      case 'byte':
      case 'integer':
      case 'long': return 'INTEGER';
      case 'currency': return 'DECIMAL';
      case 'float':
      case 'double':
      case 'numeric': return 'FLOAT';
      case 'datetime':
      case 'datetimextended': return 'DATETIME';
      case 'memo':
      case 'ole':
      case 'binary': return 'TEXT';
      case 'complex': return 'JSON';
      case 'bigint': return 'BIGINT';
      default: return 'VARCHAR';
    }
  }

  private static getAccessTypeName(type: string, isAutoNumber: boolean): string {
    if (isAutoNumber) return 'Long Integer (AutoWert)';
    const map: Record<string, string> = {
      boolean: 'Boolean (Ja/Nein)',
      byte: 'Byte (0-255)',
      integer: 'Integer (16-bit)',
      long: 'Long Integer (32-bit)',
      currency: 'Currency (Währung)',
      float: 'Single (Fließkomma 4B)',
      double: 'Double (Fließkomma 8B)',
      datetime: 'Date/Time (Datum/Uhrzeit)',
      text: 'Text (Kurzer Text)',
      memo: 'Memo (Langer Text / RTF)',
      ole: 'OLE Object (Bild / Dokument)',
      binary: 'Binary (Binärdaten)',
      complex: 'Complex (Multivalue)',
      repid: 'GUID / Replication ID',
      numeric: 'Decimal (Exakte Zahl)',
      bigint: 'BigInt (64-bit)',
    };
    return map[type] || type.toUpperCase();
  }

  public static async inspectViaNativeOledb(
    filePath: string,
    password?: string
  ): Promise<AccessDatabaseMetadata> {
    const raw = await accessInspectNativeOledb(filePath, password);
    const fileName = filePath.split(/[\\/]/).pop() || 'database.accdb';
    const isAccdb = fileName.toLowerCase().endsWith('.accdb');

    const mapOleDbType = (dtName: string): string => {
      const upper = String(dtName || '').toUpperCase();
      if (upper.includes('INT64')) return 'BIGINT';
      if (upper.includes('INT')) return 'INTEGER';
      if (upper.includes('BOOL')) return 'BOOLEAN';
      if (upper.includes('DECIMAL')) return 'DECIMAL';
      if (upper.includes('DOUBLE') || upper.includes('SINGLE') || upper.includes('FLOAT')) return 'FLOAT';
      if (upper.includes('DATETIME')) return 'DATETIME';
      return 'VARCHAR';
    };

    const rawTables: any[] = Array.isArray(raw?.tables) ? raw.tables : [];
    const tables: AccessTableDefinition[] = rawTables.map((tbl) => {
      const cols: AccessColumnDefinition[] = (tbl.columns || []).map((c: any) => {
        const mapped = mapOleDbType(c.dataType);
        return {
          name: String(c.name),
          accessType: String(c.dataType || 'String'),
          mappedType: mapped,
          isPrimaryKey: Boolean(c.isPrimaryKey),
          isNullable: !c.isPrimaryKey,
          isAutoNumber: Boolean(c.isPrimaryKey && mapped === 'INTEGER'),
        };
      });
      return {
        name: String(tbl.name),
        isSystem: Boolean(tbl.isSystem),
        rowCount: Number(tbl.rowCount || 0),
        columns: cols,
        rows: Array.isArray(tbl.rows) ? tbl.rows : [],
        primaryKey: tbl.primaryKey || cols.find((c) => c.isPrimaryKey)?.name,
      };
    });

    const relationships = Array.isArray(raw?.relationships) ? raw.relationships : [];
    const queries: AccessQueryMetadata[] = Array.isArray(raw?.queries) ? raw.queries : [];
    const forms: AccessFormMetadata[] = Array.isArray(raw?.forms) ? raw.forms : [];
    const reports: AccessReportMetadata[] = Array.isArray(raw?.reports) ? raw.reports : [];

    return {
      fileName,
      fileSize: 0,
      formatVersion: isAccdb ? 'ACE_16' : 'JET_4',
      formatName: `Native OLEDB (${raw?.provider || 'ACE'})`,
      pageSize: 4096,
      engineUsed: `windows_oledb (${raw?.provider || 'ACE'})`,
      tableCount: tables.filter((t) => !t.isSystem).length,
      relationshipCount: relationships.length,
      queryCount: queries.length,
      formCount: forms.length,
      reportCount: reports.length,
      tables,
      relationships,
      queries,
      forms,
      reports,
    };
  }

  public static convertToDBSP(metadata: AccessDatabaseMetadata) {
    return convertAccessMetadataToDBSP(metadata);
  }

  public static exportToSqliteWasm(metadata: AccessDatabaseMetadata) {
    return exportAccessToSqliteWasm(metadata);
  }
}
