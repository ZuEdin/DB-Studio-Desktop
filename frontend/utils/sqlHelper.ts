import { DbType, Query, QueryColumn, Table, Relationship, SelectQuery } from '../types/index';
import { toPascalCase } from './generators/common';
import { buildVirtualTableSchemaFromQuery, isSelectableSourceQuery } from '../features/queries/utils/querySources';

/**
 * Quotes an identifier (table or column name) according to the target SQL dialect.
 */
export function quoteSqlIdentifier(identifier: string, dbType: DbType | string = DbType.SQLite): string {
  if (!identifier) return '';
  if (identifier === '*') return '*';

  const typeStr = String(dbType).toUpperCase();
  if (typeStr.includes('MYSQL') || typeStr.includes('MARIA')) {
    return `\`${identifier.replace(/`/g, '``')}\``;
  }
  if (typeStr.includes('MSSQL') || typeStr.includes('SQL_SERVER') || typeStr === 'SQL') {
    return `[${identifier.replace(/\]/g, ']]')}]`;
  }
  // Standard ANSI & PostgreSQL / SQLite
  return `"${identifier.replace(/"/g, '""')}"`;
}

/**
 * Translates relative date and Access date expressions (e.g. TODAY, Date(), Now(), Heute, Date() - 7)
 * into dialect-compliant SQL date expressions for SQLite, MSSQL, MySQL, PostgreSQL, etc.
 */
function translateDateKeywordsInExpression(
  expr: string,
  dbType?: DbType | string
): { result: string; hasDateKeyword: boolean } {
  const typeStr = (typeof dbType === 'string' ? dbType : (dbType || '')).toUpperCase();
  const isSqlServer = typeStr.includes('MSSQL') || typeStr.includes('SQL_SERVER') || typeStr === 'SQL';
  const isMySql = typeStr.includes('MYSQL') || typeStr.includes('MARIADB');
  const isPostgres = typeStr.includes('POSTGRES') || typeStr.includes('PG');
  const isOracle = typeStr.includes('ORACLE');

  const buildDateSql = (isDateTime: boolean, offsetDays: number): string => {
    if (isSqlServer) {
      if (isDateTime) {
        if (offsetDays === 0) return 'GETDATE()';
        return `DATEADD(day, ${offsetDays}, GETDATE())`;
      } else {
        if (offsetDays === 0) return 'CAST(GETDATE() AS DATE)';
        return `DATEADD(day, ${offsetDays}, CAST(GETDATE() AS DATE))`;
      }
    }

    if (isMySql) {
      if (isDateTime) {
        if (offsetDays === 0) return 'NOW()';
        return offsetDays > 0 
          ? `DATE_ADD(NOW(), INTERVAL ${offsetDays} DAY)` 
          : `DATE_SUB(NOW(), INTERVAL ${Math.abs(offsetDays)} DAY)`;
      } else {
        if (offsetDays === 0) return 'CURDATE()';
        return offsetDays > 0 
          ? `DATE_ADD(CURDATE(), INTERVAL ${offsetDays} DAY)` 
          : `DATE_SUB(CURDATE(), INTERVAL ${Math.abs(offsetDays)} DAY)`;
      }
    }

    if (isPostgres) {
      if (isDateTime) {
        if (offsetDays === 0) return 'CURRENT_TIMESTAMP';
        const sign = offsetDays >= 0 ? '+' : '-';
        return `(CURRENT_TIMESTAMP ${sign} INTERVAL '${Math.abs(offsetDays)} days')`;
      } else {
        if (offsetDays === 0) return 'CURRENT_DATE';
        const sign = offsetDays >= 0 ? '+' : '-';
        return `(CURRENT_DATE ${sign} INTERVAL '${Math.abs(offsetDays)} days')`;
      }
    }

    if (isOracle) {
      if (isDateTime) {
        if (offsetDays === 0) return 'SYSDATE';
        const sign = offsetDays >= 0 ? '+' : '-';
        return `(SYSDATE ${sign} ${Math.abs(offsetDays)})`;
      } else {
        if (offsetDays === 0) return 'TRUNC(SYSDATE)';
        const sign = offsetDays >= 0 ? '+' : '-';
        return `(TRUNC(SYSDATE) ${sign} ${Math.abs(offsetDays)})`;
      }
    }

    // Default: SQLite (native date/datetime functions)
    if (isDateTime) {
      if (offsetDays === 0) return "datetime('now')";
      const sign = offsetDays >= 0 ? `+${offsetDays}` : `${offsetDays}`;
      return `datetime('now', '${sign} days')`;
    } else {
      if (offsetDays === 0) return "date('now')";
      const sign = offsetDays >= 0 ? `+${offsetDays}` : `${offsetDays}`;
      return `date('now', '${sign} days')`;
    }
  };

  const dateRegex = /\b(today(?:\(\))?|heute(?:\(\))?|date\(\)|date\b|curdate\(\)|current_date|now\(\)|now\b|jetzt(?:\(\))?|current_timestamp|yesterday|gestern|tomorrow|morgen)(?:\s*([+-])\s*(\d+))?\b/gi;

  let hasDateKeyword = false;
  const result = expr.replace(dateRegex, (_match, kw, sign, numStr) => {
    hasDateKeyword = true;
    const lowerKw = kw.toLowerCase();
    const isDateTime = lowerKw.includes('now') || lowerKw.includes('jetzt') || lowerKw.includes('current_timestamp');

    let offset = 0;
    if (lowerKw.includes('yesterday') || lowerKw.includes('gestern')) {
      offset = -1;
    } else if (lowerKw.includes('tomorrow') || lowerKw.includes('morgen')) {
      offset = 1;
    }

    if (sign && numStr) {
      const delta = parseInt(numStr, 10);
      if (!isNaN(delta)) {
        offset += sign === '-' ? -delta : delta;
      }
    }

    return buildDateSql(isDateTime, offset);
  });

  return { result, hasDateKeyword };
}

/**
 * Resolves dynamic criteria / form values in SQL criteria expressions.
 */
function resolveCriteriaExpression(
  crit: string,
  forExecution: boolean,
  context?: Record<string, any>,
  dbType?: DbType | string
): string {
  if (!crit) return '';
  let resolved = crit.trim();

  // If starts with Access-style [Forms]![formName]![fieldName]
  const formRefPattern = /\[Forms\]!\[([^\]]+)\]!\[([^\]]+)\]/gi;
  if (forExecution && context) {
    resolved = resolved.replace(formRefPattern, (_match, formName, fieldName) => {
      const key1 = `forms.${formName.toLowerCase()}.${fieldName.toLowerCase()}`;
      if (context[key1] !== undefined) {
        const val = context[key1];
        return typeof val === 'number' ? String(val) : `'${String(val).replace(/'/g, "''")}'`;
      }
      if (context.currentRecord && context.currentRecord[fieldName] !== undefined) {
        const val = context.currentRecord[fieldName];
        return typeof val === 'number' ? String(val) : `'${String(val).replace(/'/g, "''")}'`;
      }
      if (context[fieldName] !== undefined) {
        const val = context[fieldName];
        return typeof val === 'number' ? String(val) : `'${String(val).replace(/'/g, "''")}'`;
      }
      return 'NULL';
    });
  }

  // Check and translate date keywords (e.g. TODAY, Date(), Now(), Heute, etc.)
  const { result: dateResolved, hasDateKeyword } = translateDateKeywordsInExpression(resolved, dbType);
  if (hasDateKeyword) {
    resolved = dateResolved.trim();
    // If it now starts with an operator like '<', '>', '=', 'BETWEEN', return as is
    if (/^(IS|IN|BETWEEN|LIKE|NOT|=|>|<|<>|!=)/i.test(resolved)) {
      return resolved;
    }
    // Otherwise prepend '=' for equality comparison
    return `= ${resolved}`;
  }

  // Format shorthand operators: e.g. "> 50", "= 'Berlin'", "Like '*GmbH*'"
  if (resolved.startsWith('>') || resolved.startsWith('<') || resolved.startsWith('=')) {
    return resolved;
  }

  // Convert Access wildcards * and ? to SQL % and _
  if (/^like\s+/i.test(resolved)) {
    resolved = resolved
      .replace(/\*/g, '%')
      .replace(/\?/g, '_');
    return resolved;
  }

  // If user entered just a bare string or number
  if (/^['"].*['"]$/.test(resolved) || /^-?\d+(\.\d+)?$/.test(resolved)) {
    return `= ${resolved}`;
  }

  // If it doesn't contain comparison operators
  if (!/^(IS|IN|BETWEEN|LIKE|NOT|=|>|<|<>|!=)/i.test(resolved)) {
    // Treat as equality or string match
    return `= '${resolved.replace(/'/g, "''")}'`;
  }

  return resolved;
}

/**
 * Generates a full SQL SELECT statement from Visual Query Designer nodes, columns, and relationships.
 */
export interface GenerateSqlSelectOptions {
  limit?: number;
  offset?: number;
  queries?: readonly Query[];
  visitedQueryIds?: ReadonlySet<string>;
}

export function generateSqlSelect(
  nodes: any[] = [],
  columns: QueryColumn[] = [],
  tables: Table[] = [],
  relationships: Relationship[] = [],
  dbType: DbType | string = DbType.SQLite,
  forExecution: boolean = false,
  context?: Record<string, any>,
  distinct: boolean = false,
  usePascalCaseTableNames: boolean = false,
  omitOrderBy: boolean = false,
  options?: GenerateSqlSelectOptions
): string {
  if (!nodes || nodes.length === 0) {
    return 'SELECT 1;';
  }

  // 0. Resolve saved SELECT queries referenced as canvas nodes (A1) into CTEs + virtual tables
  const cteClauses: string[] = [];
  const effectiveTables: Table[] = [...tables];
  if (options?.queries && options.queries.length > 0) {
    const realIds = new Set(tables.map((t) => t.id));
    const visited = new Set(options.visitedQueryIds ?? []);
    const addedCtes = new Set<string>();
    for (const node of nodes) {
      const refId = node.tableId || node.data?.tableId || node.id;
      if (!refId || realIds.has(refId) || visited.has(refId) || addedCtes.has(refId)) continue;
      const srcQuery = options.queries.find(
        (q): q is SelectQuery => isSelectableSourceQuery(q) && q.id === refId
      );
      if (!srcQuery) continue;
      addedCtes.add(srcQuery.id);
      const nextVisited = new Set(visited);
      nextVisited.add(srcQuery.id);
      effectiveTables.push(buildVirtualTableSchemaFromQuery(srcQuery, tables, options.queries, nextVisited));
      const subSql = generateSqlSelect(
        srcQuery.nodes,
        srcQuery.columns,
        tables,
        relationships,
        dbType,
        forExecution,
        context,
        Boolean(srcQuery.distinct),
        usePascalCaseTableNames,
        false,
        {
          limit: srcQuery.limit,
          offset: srcQuery.offset,
          queries: options.queries,
          visitedQueryIds: nextVisited,
        }
      ).replace(/;\s*$/, '');
      cteClauses.push(`${quoteSqlIdentifier(srcQuery.name, dbType)} AS (\n  ${subSql.replace(/\n/g, '\n  ')}\n)`);
    }
  }

  // 1. Resolve Table Nodes with human-readable SQL aliases (never raw ReactFlow "node_1798..." IDs)
  const nodeTableMap = new Map<string, { tableName: string; alias: string; needsAsAlias: boolean; table?: Table; nodeId: string }>();
  const usedAliases = new Set<string>();
  nodes.forEach((node) => {
    const tableData = node.data || {};
    const tableId = node.tableId || tableData.tableId || (typeof node.id === 'string' && effectiveTables.some(t => t.id === node.id) ? node.id : undefined);
    const nodeTableName = (node as any).tableName || (node as any).name || tableData.name || tableData.tableName;
    const table = effectiveTables.find((t) => 
      (tableId && t.id === tableId) || 
      (nodeTableName && t.name.toLowerCase() === nodeTableName.toLowerCase()) || 
      t.id === node.id ||
      t.name.toLowerCase() === String(node.id).toLowerCase()
    );
    const resolvedName = table ? table.name : (nodeTableName || (effectiveTables.length > 0 ? effectiveTables[0].name : 'Table1'));
    const tableName = usePascalCaseTableNames ? toPascalCase(resolvedName) : resolvedName;
    const explicitAlias = typeof (tableData as any).alias === 'string' ? (tableData as any).alias.trim() : '';
    let alias = explicitAlias || tableName;
    let suffix = 2;
    while (usedAliases.has(alias.toLowerCase())) {
      alias = `${explicitAlias || tableName}_${suffix}`;
      suffix += 1;
    }
    usedAliases.add(alias.toLowerCase());
    const needsAsAlias = alias !== tableName;
    nodeTableMap.set(node.id, { tableName, alias, needsAsAlias, table, nodeId: node.id });
  });

  const rootNode = nodes[0];
  const defaultRootName = tables[0]?.name || 'Table1';
  const rootInfo = nodeTableMap.get(rootNode.id) || {
    tableName: usePascalCaseTableNames ? toPascalCase(defaultRootName) : defaultRootName,
    alias: usePascalCaseTableNames ? toPascalCase(defaultRootName) : defaultRootName,
    needsAsAlias: false,
    table: tables[0],
    nodeId: rootNode.id
  };

  /**
   * Helper to resolve any column to its corresponding node alias in the query graph.
   */
  const resolveColumnNode = (col: QueryColumn): { tableName: string; alias: string; table?: Table; nodeId: string } => {
    // 1. Direct match by nodeId
    if (col.nodeId && nodeTableMap.has(col.nodeId)) {
      return nodeTableMap.get(col.nodeId)!;
    }

    // 2. Match by tableId in nodes or tables
    if (col.tableId) {
      for (const [_, info] of nodeTableMap) {
        if (
          info.nodeId === col.tableId ||
          (info.table && info.table.id === col.tableId)
        ) {
          return info;
        }
      }
    }

    // 3. Match by tableName (exact, case-insensitive, or pascalCase)
    if (col.tableName) {
      const lowerColTableName = col.tableName.trim().toLowerCase();
      const pascalColTableName = toPascalCase(col.tableName).toLowerCase();
      for (const [_, info] of nodeTableMap) {
        if (
          info.tableName.toLowerCase() === lowerColTableName ||
          info.tableName.toLowerCase() === pascalColTableName ||
          (info.table && info.table.name.toLowerCase() === lowerColTableName) ||
          info.alias.toLowerCase() === lowerColTableName
        ) {
          return info;
        }
      }
    }

    // 4. Match by fieldId or fieldName in node's table
    for (const [_, info] of nodeTableMap) {
      if (info.table?.fields) {
        const hasField = info.table.fields.some(
          (f) =>
            (col.fieldId && f.id === col.fieldId) ||
            (col.fieldName && f.name.toLowerCase() === col.fieldName.toLowerCase())
        );
        if (hasField) {
          return info;
        }
      }
    }

    // 5. Fallback to root node
    return rootInfo;
  };

  // 2. Build SELECT Columns
  const selectItems: string[] = [];
  const groupByItems: string[] = [];
  const orderByItems: string[] = [];
  let hasAggregate = false;

  // Filter columns that should be displayed (WHERE-only filter columns are excluded from SELECT & GROUP BY)
  const isHavingAggregate = (agg?: QueryColumn['aggregate']) =>
    Boolean(agg && ['SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'FIRST', 'LAST'].includes(agg));

  const visibleColumns = columns.filter((col) => col.show !== false && col.aggregate !== 'WHERE');

  if (visibleColumns.length === 0) {
    selectItems.push(`${quoteSqlIdentifier(rootInfo.alias, dbType)}.*`);
  } else {
    visibleColumns.forEach((col) => {
      const nodeInfo = resolveColumnNode(col);
      const targetTableOrAlias = nodeInfo.alias;
      const quotedCol = `${quoteSqlIdentifier(targetTableOrAlias, dbType)}.${quoteSqlIdentifier(col.fieldName, dbType)}`;

      let itemSql = quotedCol;
      let sortTargetSql = quotedCol;

      // Handle Expressions vs Aggregates
      if (col.isCalculated && col.expression) {
        itemSql = col.expression;
        sortTargetSql = col.expression;
      } else if (isHavingAggregate(col.aggregate)) {
        hasAggregate = true;
        itemSql = `${col.aggregate}(${quotedCol})`;
        sortTargetSql = itemSql;
      } else if (col.aggregate === 'GROUP_BY') {
        hasAggregate = true;
        groupByItems.push(quotedCol);
      }

      const explicitColAlias = col.alias && col.alias.trim() ? col.alias.trim() : '';
      const isComputed = Boolean(col.isCalculated && col.expression) || isHavingAggregate(col.aggregate);
      if (explicitColAlias && (explicitColAlias !== col.fieldName || isComputed)) {
        itemSql += ` AS ${quoteSqlIdentifier(explicitColAlias, dbType)}`;
      } else if (isComputed && col.fieldName) {
        itemSql += ` AS ${quoteSqlIdentifier(col.fieldName, dbType)}`;
      }

      selectItems.push(itemSql);

      // Collect Sort Orders
      if (col.sort === 'ASC' || col.sort === 'DESC') {
        orderByItems.push(`${sortTargetSql} ${col.sort}`);
      }
    });
  }

  // 3. Build FROM & JOIN Clause
  const formatTableRef = (info: { tableName: string; alias: string; needsAsAlias: boolean }) =>
    info.needsAsAlias
      ? `${quoteSqlIdentifier(info.tableName, dbType)} AS ${quoteSqlIdentifier(info.alias, dbType)}`
      : quoteSqlIdentifier(info.tableName, dbType);

  let fromClause = formatTableRef(rootInfo);

  // Find relationships connecting the current nodes
  const joinedNodeIds = new Set<string>([rootNode.id]);
  const remainingNodes = nodes.slice(1);

  while (remainingNodes.length > 0) {
    let joinedInThisRound = false;

    for (let i = 0; i < remainingNodes.length; i++) {
      const node = remainingNodes[i];
      const nodeInfo = nodeTableMap.get(node.id)!;

      // Check if relationship exists between joinedNodeIds and this node
      let matchedRel: Relationship | null = null;
      let matchedSourceNodeId: string | null = null;
      let isReversed = false;

      for (const joinedId of Array.from(joinedNodeIds)) {
        const sourceInfo = nodeTableMap.get(joinedId);
        const rel = relationships.find(r => {
          const fromMatchesSource = r.fromTableId === joinedId || (sourceInfo?.table && r.fromTableId === sourceInfo.table.id) || r.fromTableId === sourceInfo?.tableName;
          const toMatchesTarget = r.toTableId === node.id || (nodeInfo?.table && r.toTableId === nodeInfo.table.id) || r.toTableId === nodeInfo?.tableName;
          if (fromMatchesSource && toMatchesTarget) {
            isReversed = false;
            return true;
          }
          const fromMatchesTarget = r.fromTableId === node.id || (nodeInfo?.table && r.fromTableId === nodeInfo.table.id) || r.fromTableId === nodeInfo?.tableName;
          const toMatchesSource = r.toTableId === joinedId || (sourceInfo?.table && r.toTableId === sourceInfo.table.id) || r.toTableId === sourceInfo?.tableName;
          if (fromMatchesTarget && toMatchesSource) {
            isReversed = true;
            return true;
          }
          return false;
        });

        if (rel) {
          matchedRel = rel;
          matchedSourceNodeId = joinedId;
          break;
        }
      }

      if (matchedRel && matchedSourceNodeId) {
        const sourceInfo = nodeTableMap.get(matchedSourceNodeId)!;
        const sourceAlias = sourceInfo.alias;
        const targetAlias = nodeInfo.alias;

        // Resolve field IDs to actual column names
        const relFromFieldId = isReversed ? matchedRel.toFieldId : matchedRel.fromFieldId;
        const relToFieldId = isReversed ? matchedRel.fromFieldId : matchedRel.toFieldId;

        const sourceField = sourceInfo.table?.fields.find(f => f.id === relFromFieldId || f.name === relFromFieldId);
        const targetField = nodeInfo.table?.fields.find(f => f.id === relToFieldId || f.name === relToFieldId);

        const sourceCol = sourceField?.name || relFromFieldId || 'id';
        const targetCol = targetField?.name || relToFieldId || 'id';

        fromClause += `\nLEFT JOIN ${formatTableRef(nodeInfo)}\n  ON ${quoteSqlIdentifier(sourceAlias, dbType)}.${quoteSqlIdentifier(
          sourceCol,
          dbType
        )} = ${quoteSqlIdentifier(targetAlias, dbType)}.${quoteSqlIdentifier(targetCol, dbType)}`;

        joinedNodeIds.add(node.id);
        remainingNodes.splice(i, 1);
        joinedInThisRound = true;
        break;
      }
    }

    if (!joinedInThisRound) {
      // Cross join fallback for unlinked tables
      const fallbackNode = remainingNodes.shift()!;
      const fallbackInfo = nodeTableMap.get(fallbackNode.id)!;
      fromClause += `\nCROSS JOIN ${formatTableRef(fallbackInfo)}`;
      joinedNodeIds.add(fallbackNode.id);
    }
  }

  // 4. Build WHERE & HAVING Clauses using MS Access row-wise OR matrix:
  //    Within each criteria row r, all non-empty column conditions are combined with AND;
  //    multiple non-empty rows are combined with OR.
  const buildCriteriaMatrix = (targetCols: QueryColumn[], wrapAggregate: boolean): string[] => {
    const maxRows = targetCols.reduce((m, c) => Math.max(m, c.criteria?.length ?? 0), 0);
    const rowExprs: string[] = [];
    for (let r = 0; r < maxRows; r++) {
      const andParts: string[] = [];
      for (const col of targetCols) {
        const rawCrit = col.criteria?.[r];
        if (!rawCrit || !rawCrit.trim()) continue;
        const nodeInfo = resolveColumnNode(col);
        const quotedCol = col.isCalculated && col.expression
          ? `(${col.expression})`
          : `${quoteSqlIdentifier(nodeInfo.alias, dbType)}.${quoteSqlIdentifier(col.fieldName, dbType)}`;
        const lhs = wrapAggregate && isHavingAggregate(col.aggregate)
          ? `${col.aggregate}(${quotedCol})`
          : quotedCol;
        const resolvedOpAndVal = resolveCriteriaExpression(rawCrit, forExecution, context, dbType)
          .replace(/^(<=|>=|<>|!=|<|>|=)(?![=\s>])(\S)/, '$1 $2');
        andParts.push(`${lhs} ${resolvedOpAndVal}`);
      }
      if (andParts.length > 0) {
        rowExprs.push(`(${andParts.join(' AND ')})`);
      }
    }
    return rowExprs;
  };

  const whereCols = columns.filter((col) => !isHavingAggregate(col.aggregate));
  const havingCols = columns.filter((col) => isHavingAggregate(col.aggregate));
  const whereRowExprs = buildCriteriaMatrix(whereCols, false);
  const havingRowExprs = buildCriteriaMatrix(havingCols, true);

  // 5. Assemble Full SQL Query (multiline SELECT for readability when > 3 columns)
  const limitVal = options?.limit && options.limit > 0 ? Math.floor(options.limit) : undefined;
  const offsetVal = options?.offset && options.offset > 0 ? Math.floor(options.offset) : 0;
  const isMssql = dbType === DbType.SQL || dbType === 'SQL' || dbType === 'MSSQL';

  const distinctKeyword = distinct ? 'DISTINCT ' : '';
  const topKeyword = isMssql && limitVal !== undefined && offsetVal === 0 ? `TOP ${limitVal} ` : '';
  const selectBody =
    selectItems.length > 3
      ? `\n  ${selectItems.join(',\n  ')}`
      : ` ${selectItems.join(', ')}`;
  const withPrefix = cteClauses.length > 0 ? `WITH ${cteClauses.join(',\n')}\n` : '';
  let sql = `${withPrefix}SELECT ${distinctKeyword}${topKeyword}${selectBody.trimStart().startsWith('\n') ? selectBody : selectItems.length > 3 ? selectBody : selectBody.trimStart()}\nFROM ${fromClause}`;

  if (whereRowExprs.length > 0) {
    sql += `\nWHERE ${whereRowExprs.join(' OR ')}`;
  }

  if (hasAggregate && groupByItems.length > 0) {
    sql += `\nGROUP BY ${groupByItems.join(', ')}`;
  }

  if (havingRowExprs.length > 0) {
    sql += `\nHAVING ${havingRowExprs.join(' OR ')}`;
  }

  if (!omitOrderBy && orderByItems.length > 0) {
    sql += `\nORDER BY ${orderByItems.join(', ')}`;
  }

  if (isMssql && offsetVal > 0) {
    if (omitOrderBy || orderByItems.length === 0) {
      sql += `\nORDER BY (SELECT NULL)`;
    }
    sql += `\nOFFSET ${offsetVal} ROWS`;
    if (limitVal !== undefined) {
      sql += ` FETCH NEXT ${limitVal} ROWS ONLY`;
    }
  } else if (!isMssql) {
    if (limitVal !== undefined) {
      sql += `\nLIMIT ${limitVal}`;
      if (offsetVal > 0) sql += `\nOFFSET ${offsetVal}`;
    } else if (offsetVal > 0) {
      sql += `\nLIMIT -1\nOFFSET ${offsetVal}`;
    }
  }

  return sql;
}
