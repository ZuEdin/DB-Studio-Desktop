export type AccessExecutionPath = 'browser' | 'server' | 'windows_oledb';

export interface AccessCapabilitiesInfo {
  platform: string;
  arch: string;
  nodeEngine: string;
  wasmSqliteAvailable: boolean;
  windowsOledbSupported: boolean;
  supportedExtensions: string[];
}

export interface AccessTableDefinition {
  name: string;
  isSystem: boolean;
  rowCount: number;
  columns: AccessColumnDefinition[];
  rows: Record<string, any>[];
  primaryKey?: string;
}

export interface AccessColumnDefinition {
  name: string;
  accessType: string;
  mappedType: string;
  size?: number;
  isPrimaryKey?: boolean;
  isNullable?: boolean;
  isAutoNumber?: boolean;
  isOleObject?: boolean;
  isMemoRtf?: boolean;
}

export interface AccessQueryMetadata {
  id: string;
  name: string;
  sql: string;
}

export interface AccessFormControl {
  name: string;
  controlType: number;
  x: number;
  y: number;
  width: number;
  height: number;
  caption?: string;
  controlSource?: string;
  foreColor?: string;
  backColor?: string;
  fontSize?: number;
}

export interface AccessFormMetadata {
  id: string;
  name: string;
  sourceTable?: string;
  caption?: string;
  widthPx?: number;
  heightPx?: number;
  backColor?: string;
  html?: string;
  controls?: AccessFormControl[];
}

export interface AccessReportMetadata {
  id: string;
  name: string;
  sourceTable?: string;
}

export interface AccessUnsupportedObjectMetadata {
  id: string;
  name: string;
}

export interface AccessDatabaseMetadata {
  fileName: string;
  fileSize: number;
  formatVersion: 'JET_3' | 'JET_4' | 'ACE_12' | 'ACE_14' | 'ACE_16' | 'UNKNOWN';
  formatName: string;
  pageSize: number;
  engineUsed?: string;
  warnings?: string[];
  tableCount: number;
  relationshipCount: number;
  queryCount: number;
  formCount: number;
  reportCount: number;
  macroCount?: number;
  vbaModuleCount?: number;
  tables: AccessTableDefinition[];
  relationships: {
    name: string;
    fromTable: string;
    fromColumn: string;
    toTable: string;
    toColumn: string;
    cascadeDelete?: boolean;
    cascadeUpdate?: boolean;
  }[];
  queries: AccessQueryMetadata[];
  forms: AccessFormMetadata[];
  reports: AccessReportMetadata[];
  macros?: AccessUnsupportedObjectMetadata[];
  vbaModules?: AccessUnsupportedObjectMetadata[];
}
