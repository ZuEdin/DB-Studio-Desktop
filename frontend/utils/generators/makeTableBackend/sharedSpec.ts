import { DbType, type MakeTableQuery, type Query, type Relationship, type SelectQuery, type Table } from '../../../types/index';
import { generateSqlSelect } from '../../sqlHelper';
import { prompts } from '../../../features/queries/utils/makeTable';

export interface SerializedMakeTableSpec {
  id: string;
  name: string;
  sourceType: 'table' | 'query';
  sourceId: string;
  sourceName: string;
  sourceSql: string;
  requiredParams: string[];
  parameterDefaults: Record<string, string>;
  targetId: string;
  targetName: string;
  mode: MakeTableQuery['mode'];
  allowEmpty: boolean;
  directRun: boolean;
  backup: 'ask' | 'always' | 'never';
  backupLimit: 1 | 5 | 10;
  roleGrants: NonNullable<MakeTableQuery['roleGrants']>;
  projection: { name: string; type: string; primary: boolean }[];
  hasBlockingRelationships: boolean;
  schedule: {
    enabled: boolean;
    runOnStartup: boolean;
    cron: string;
    timezone: string;
  };
}

export const PHASE_4A_BACKENDS = new Set(['dotnet', 'dotnet10', 'laravel', 'nodejs', 'node', 'python', 'fastapi']);

export function getMakeTableUnsupportedStackNotice(backendKey: string, queries: readonly Query[]): string | null {
  const makeTables = queries.filter((q): q is MakeTableQuery => q.type === 'MAKE_TABLE');
  if (makeTables.length === 0) return null;
  if (PHASE_4A_BACKENDS.has(backendKey.toLowerCase())) return null;
  return `Hinweis: Dieses Projekt enthält ${makeTables.length} gespeicherte Tabellenerstellungsabfrage(n). Der Export-Stack „${backendKey}“ gehört zu Phase 4B und unterstützt deren serverseitige Ausführung noch nicht (voll unterstützt in Phase 4A: .NET 10, Laravel 12, Node.js/Express, Python/FastAPI).`;
}

export function extractMakeTableSpecs(
  tables: readonly Table[],
  relationships: readonly Relationship[],
  queries: readonly Query[],
  dbType: DbType | string
): SerializedMakeTableSpec[] {
  const makeTables = queries.filter((q): q is MakeTableQuery => q.type === 'MAKE_TABLE');
  return makeTables.map((q) => {
    const srcTable = q.sourceType === 'table' ? tables.find((t) => t.id === q.sourceId) : undefined;
    const srcQuery = q.sourceType === 'query'
      ? queries.find((s): s is SelectQuery => (s.type === 'SELECT' || s.type === 'CROSSTAB') && s.id === q.sourceId)
      : undefined;

    let sourceSql = '';
    if (srcTable) {
      const qIdent = (name: string) =>
        dbType === DbType.MySQL ? `\`${name}\`` : dbType === DbType.SQL ? `[${name}]` : `"${name}"`;
      const cols = q.projection.map((p) => qIdent(p.name)).join(', ');
      sourceSql = `SELECT ${cols || '*'} FROM ${qIdent(srcTable.name)}`;
    } else if (srcQuery) {
      if (srcQuery.useRawSql && srcQuery.rawSql?.trim()) {
        sourceSql = srcQuery.rawSql.trim().replace(/;\s*$/, '');
      } else {
        sourceSql = generateSqlSelect(
          srcQuery.nodes,
          srcQuery.columns,
          [...tables],
          [...relationships],
          dbType,
          false,
          undefined,
          Boolean(srcQuery.distinct),
          false,
          false,
          { limit: srcQuery.limit, offset: srcQuery.offset, queries }
        ).replace(/;\s*$/, '');
      }
    }

    const hasBlockingRelationships = relationships.some(
      (r) => r.fromTableId === q.targetId || r.toTableId === q.targetId
    );

    return {
      id: q.id,
      name: q.name,
      sourceType: q.sourceType,
      sourceId: q.sourceId,
      sourceName: srcTable?.name ?? srcQuery?.name ?? q.sourceId,
      sourceSql,
      requiredParams: prompts(srcQuery),
      parameterDefaults: q.parameterDefaults ?? {},
      targetId: q.targetId,
      targetName: q.targetName,
      mode: q.mode,
      allowEmpty: Boolean(q.allowEmpty),
      directRun: Boolean(q.directRun),
      backup: q.backup ?? 'ask',
      backupLimit: q.backupLimit ?? 5,
      roleGrants: q.roleGrants ?? [],
      projection: q.projection.map((p) => ({ name: p.name, type: String(p.type), primary: Boolean(p.primary) })),
      hasBlockingRelationships,
      schedule: {
        enabled: Boolean(q.schedule?.enabled),
        runOnStartup: Boolean(q.schedule?.runOnStartup),
        cron: q.schedule?.cron ?? '',
        timezone: q.schedule?.timezone ?? 'Europe/Vienna',
      },
    };
  });
}

export function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function sqlColumnTypeForDialect(fieldType: string, dbType: DbType | string): string {
  const t = fieldType.toUpperCase();
  const isMssql = dbType === DbType.SQL;
  const isMysql = dbType === DbType.MySQL;
  const isPg = dbType === DbType.PostgreSQL;

  if (t.includes('INT') || t === 'ID') return isMssql ? 'INT' : 'INTEGER';
  if (t.includes('DEC') || t.includes('NUM') || t.includes('CUR') || t.includes('FLOAT') || t.includes('DOUBLE')) {
    return isMssql || isMysql || isPg ? 'DECIMAL(18,4)' : 'REAL';
  }
  if (t.includes('BOOL')) return isMssql ? 'BIT' : isPg ? 'BOOLEAN' : 'INTEGER';
  if (t === 'DATE') return isMssql || isPg || isMysql ? 'DATE' : 'TEXT';
  if (t.includes('TIME') || t.includes('STAMP')) return isMssql ? 'DATETIME2' : isPg ? 'TIMESTAMP' : 'TEXT';
  return isMssql ? 'NVARCHAR(MAX)' : isMysql ? 'TEXT' : 'TEXT';
}
