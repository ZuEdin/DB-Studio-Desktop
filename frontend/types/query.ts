export type AggregateFunction = 'GROUP_BY' | 'SUM' | 'COUNT' | 'AVG' | 'MIN' | 'MAX' | 'FIRST' | 'LAST' | 'EXPRESSION' | 'WHERE';

export type CrosstabRole = 'ROW_HEADING' | 'COLUMN_HEADING' | 'VALUE' | 'NONE';

export type QueryParameterType = 'STRING' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'ARRAY';

export interface QueryParameter {
  id: string;
  name: string;
  type: QueryParameterType;
  defaultValue?: any;
  description?: string;
  required?: boolean;
}

export interface QueryJoinOverride {
  fromNodeId: string;
  toNodeId: string;
  joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS';
  customCondition?: string;
}

export interface QueryColumn {
  id: string;
  tableId: string;
  nodeId?: string;
  fieldId: string;
  tableName: string;
  fieldName: string;
  alias?: string;
  sort?: 'ASC' | 'DESC' | '';
  show: boolean;
  criteria: string[];
  aggregate?: AggregateFunction | null;
  crosstab?: CrosstabRole | null;
  isCalculated?: boolean;
  expression?: string;
}

export interface QueryCteBlock {
  id: string;
  name: string;
  isRecursive: boolean;
  anchorSql: string;
  recursiveSql: string;
}

export interface QuerySetOperation {
  operator: 'UNION ALL' | 'UNION' | 'INTERSECT' | 'EXCEPT';
  leftSql: string;
  rightSql: string;
}

export interface QueryWindowFunction {
  id: string;
  alias: string;
  sql: string;
}

export interface SelectQuery {
  id: string;
  type: 'SELECT' | 'CROSSTAB';
  name: string;
  nodes: any[]; // Using any[] here to avoid circular imports of TableNode
  columns: QueryColumn[];
  parameters?: QueryParameter[];
  joinOverrides?: QueryJoinOverride[];
  distinct?: boolean;
  limit?: number;
  offset?: number;
  rawSql?: string;
  useRawSql?: boolean;
  cteBlocks?: QueryCteBlock[];
  cteMainSql?: string;
  setOperation?: QuerySetOperation;
  windowFunctions?: QueryWindowFunction[];
  crosstabConfig?: {
    rowHeaders: string[];
    columnHeader: string;
    valueField: string;
    aggregate: AggregateFunction;
    showRowTotals?: boolean;
    showColTotals?: boolean;
  };
}

export interface CrosstabQuery extends Omit<SelectQuery, 'type'> {
  type: 'CROSSTAB';
}

export interface Criterion {
    id: string;
    fieldId: string;
    operator: string;
    value: string;
}

export interface InsertQuery {
  id: string;
  type: 'INSERT';
  name: string;
  sourceTableId: string;
  targetTableId: string;
  fieldMapping: Record<string, string>;
  criteria?: Criterion[];
  allowAllRows?: boolean;
}

export interface UpdateJoinSource {
  sourceTableId: string;
  targetFieldId: string;
  sourceFieldId: string;
}

export interface UpdateQuery {
  allowAllRows?: boolean;
  id: string;
  type: 'UPDATE';
  name: string;
  targetTableId: string;
  updateMap: Record<string, string>;
  criteria: Criterion[];
  joinSource?: UpdateJoinSource;
}

export interface DeleteQuery {
  allowAllRows?: boolean;
  id: string;
  type: 'DELETE';
  name: string;
  targetTableId: string;
  criteria: Criterion[];
}

export type ActionQuery = InsertQuery | UpdateQuery | DeleteQuery;

export interface MakeTableGrant {
  roleId: string;
  roleName: string;
  execute: boolean;
  overwrite: boolean;
  backups: boolean;
}

export type MakeTableTrigger = 'manual' | 'button' | 'startup' | 'schedule' | 'workflow';

export interface MakeTableScheduleConfig {
  enabled?: boolean;
  runOnStartup?: boolean;
  cron?: string;
  timezone?: string;
}

export interface MakeTableQuery {
  roleGrants?: MakeTableGrant[];
  id: string;
  type: 'MAKE_TABLE';
  name: string;
  sourceType: 'table' | 'query';
  sourceId: string;
  targetId: string;
  targetName: string;
  appendTimestamp?: boolean;
  mode: 'create' | 'append' | 'replace' | 'recreate';
  projection: { name: string; type: import('./database').FieldType; primary: boolean }[];
  tempScope?: 'session' | 'transaction' | 'global';
  allowEmpty?: boolean;
  directRun?: boolean;
  backup?: 'ask' | 'always' | 'never';
  backupLimit?: 1 | 5 | 10;
  parameterDefaults?: Record<string, string>;
  schedule?: MakeTableScheduleConfig;
}

export type Query = SelectQuery | CrosstabQuery | ActionQuery | MakeTableQuery;

