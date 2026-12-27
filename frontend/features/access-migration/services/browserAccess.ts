import MDBReader from 'mdb-reader';
import { Buffer } from 'buffer';
import { AccessDataTranspiler } from '../../../services/accessDataTranspiler';
import type {
  AccessColumnDefinition, AccessDatabaseMetadata, AccessFormMetadata,
  AccessQueryMetadata, AccessReportMetadata, AccessTableDefinition,
} from './accessMetadataTypes';

export class BrowserAccess {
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
        formatName = 'Microsoft Access 2000-2003 (Jet 4.0, 4096B Pages)';
        pageSize = 4096;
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

    const tables: AccessTableDefinition[] = [];
    const warnings = ['Browser-Import: Primärschlüssel sind nicht verifiziert. Bitte manuell prüfen.'];
    const relationships: AccessDatabaseMetadata['relationships'] = [];
    const extractedQueries: AccessQueryMetadata[] = [];
    const extractedForms: AccessFormMetadata[] = [];
    const extractedReports: AccessReportMetadata[] = [];
    const extractedMacros: { id: string; name: string }[] = [];
    const extractedVbaModules: { id: string; name: string }[] = [];
    const ambiguousMidnightColumns: string[] = [];

    try {
      const reader = new MDBReader(nodeBuffer, { password: password || undefined });
      if (formatVersion === 'JET_3' || formatVersion === 'JET_4') {
        const required = reader.getPassword();
        if (required && required !== password) throw new Error('Passwort fehlt oder ist ungültig.');
      }
      const allTableNames = reader.getTableNames({ normalTables: false, systemTables: true });
      const linkedNames = reader.getTableNames({ normalTables: false, linkedTables: true });
      if (linkedNames.length) {
        throw new Error(`Tabelle „${linkedNames[0]}“: Verknüpfte Tabelle wird nicht unterstützt.`);
      }
      const names = reader.getTableNames({ normalTables: true, linkedTables: false });
      for (const tableName of names) {
        try {
          const mdbTable = reader.getTable(tableName);
          const rawColumns = mdbTable.getColumns();

          const columns: AccessColumnDefinition[] = rawColumns.map((col) => {
            const isAuto = Boolean(col.autoLong || col.autoUUID);

            return {
              name: col.name,
              accessType: this.getAccessTypeName(col.type, isAuto),
              mappedType: this.mapMdbType(col.type),
              size: col.size || undefined,
              isPrimaryKey: false,
              isNullable: col.nullable !== false,
              isAutoNumber: isAuto,
              isOleObject: col.type === 'ole' || col.type === 'binary',
              isMemoRtf: col.type === 'memo',
            };
          });

          const rows: Record<string, any>[] = mdbTable.getData();
          if (rows.length !== mdbTable.rowCount) {
            throw new Error(`Soll ${mdbTable.rowCount}, Ist ${rows.length}`);
          }
          // mdb-reader owns no references to these rows. Normalize in place.
          for (const [index, rowObj] of rows.entries()) {
            for (const col of columns) {
              const val = rowObj[col.name];
              if (val === undefined || (typeof val === 'number' && !Number.isFinite(val))) {
                throw new Error(`Feld ${col.name}, Zeile ${index + 1} nicht darstellbar`);
              }
              if (val instanceof Date) {
                // mdb-reader encodes Access wall-clock components as UTC. Never shift to the host zone.
                if (!Number.isFinite(val.getTime())) throw new Error(`Ungültiges Datum: ${col.name}, Zeile ${index+1}`);
                const stamp = val.toISOString().replace('T', ' ').replace(/(?:\.000)?Z$/, '');
                if (stamp.startsWith('1899-12-30 ')) {
                  rowObj[col.name] = stamp.slice(11);
                } else {
                  rowObj[col.name] = stamp;
                  if (stamp.endsWith(' 00:00:00')) {
                    const colKey = `${tableName}.${col.name}`;
                    if (!ambiguousMidnightColumns.includes(colKey)) ambiguousMidnightColumns.push(colKey);
                  }
                }
              } else if (typeof val === 'bigint') {
                rowObj[col.name] = val.toString();
              } else if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
                const bytes = Buffer.isBuffer(val) ? val : Buffer.from(val);
                rowObj[col.name] = col.isOleObject
                  ? AccessDataTranspiler.stripOleHeader(bytes).dataUrl
                  : 'data:application/octet-stream;base64,' + bytes.toString('base64');
              } else if (typeof val === 'string' && col.isMemoRtf && val.includes('{\\rtf')) {
                rowObj[col.name] = AccessDataTranspiler.transpileRtf(val).html;
              }
            }
          }
          tables.push({ name: tableName, isSystem: false, rowCount: mdbTable.rowCount, columns, rows });
        } catch (error) {
          throw new Error(`Tabelle „${tableName}“: ${String(error)}`);
        }
      }

      if (allTableNames.includes('MSysRelationships')) {
        try {
          const relData = reader.getTable('MSysRelationships').getData();
          for (const r of relData) {
            const fromTable = String(r.szReferencedObject || '');
            const toTable = String(r.szObject || '');
            const fromColumn = String(r.szReferencedColumn || '');
            const toColumn = String(r.szColumn || '');
            if (fromTable && toTable && fromColumn && toColumn) {
              relationships.push({
                name: String(r.szRelationship || `rel_${fromTable}_${toTable}`),
                fromTable,
                fromColumn,
                toTable,
                toColumn,
                cascadeDelete: Boolean(Number(r.grbit || 0) & 0x00001000),
                cascadeUpdate: Boolean(Number(r.grbit || 0) & 0x00000100),
              });
            }
          }
        } catch {
          warnings.push('Beziehungen konnten nicht gelesen werden.');
        }
      }

      if (allTableNames.includes('MSysObjects')) {
        try {
          const sysObjData = reader.getTable('MSysObjects').getData({ columns: ['Name', 'Type'] });
          for (const row of sysObjData) {
            const objName = String(row.Name || '');
            const type = Number(row.Type || 0);
            if (!objName || objName.startsWith('~') || objName.startsWith('MSys')) continue;
            if (type === 5) {
              extractedQueries.push({
                id: `qry_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
                sql: '',
              });
            } else if (type === -32768 || type === 0x80000000) {
              extractedForms.push({
                id: `frm_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
              });
            } else if (type === -32764) {
              extractedReports.push({
                id: `rpt_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
              });
            } else if (type === -32766) {
              extractedMacros.push({
                id: `mcr_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
              });
            } else if (type === -32761) {
              extractedVbaModules.push({
                id: `vba_${objName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
                name: objName,
              });
            }
          }
        } catch {
          warnings.push('Access-Objektliste konnte nicht gelesen werden.');
        }
      }
    } catch (parseError: any) {
      throw new Error(`Konnte Access-Datenbank nicht einlesen: ${parseError?.message || String(parseError)}`);
    }

    if (ambiguousMidnightColumns.length > 0) {
      warnings.push(
        `Datum/Mitternacht ohne Formatmetadaten (${ambiguousMidnightColumns.join(', ')}): Werte um 00:00:00 wurden verlustfrei als Zeitstempel erhalten.`
      );
    }

    tables.sort((a, b) => (a.isSystem === b.isSystem ? a.name.localeCompare(b.name) : a.isSystem ? 1 : -1));

    return {
      fileName,
      fileSize: buffer.byteLength,
      formatVersion,
      formatName,
      pageSize,
      engineUsed: 'browser-mdb-reader', warnings,
      tableCount: tables.filter((t) => !t.isSystem).length,
      relationshipCount: relationships.length,
      queryCount: extractedQueries.length,
      formCount: extractedForms.length,
      reportCount: extractedReports.length,
      macroCount: extractedMacros.length,
      vbaModuleCount: extractedVbaModules.length,
      tables,
      relationships,
      queries: extractedQueries,
      forms: extractedForms,
      reports: extractedReports,
      macros: extractedMacros,
      vbaModules: extractedVbaModules,
    };
  }

  private static mapMdbType(type: string): string {
    switch (type) {
      case 'boolean': return 'BOOLEAN';
      case 'byte':
      case 'integer':
      case 'long': return 'INTEGER';
      case 'currency':
      case 'numeric': return 'DECIMAL';
      case 'float':
      case 'double': return 'FLOAT';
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
}
