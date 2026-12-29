import { actionText } from './actionText';
import { actionFilter, actionValue } from './actionCriteria';

import { Query, Table, Relationship, SelectQuery, QueryColumn } from '../../../types/index';
import { extractCrosstabConfigFromQuery, executeCrosstabInMemory } from './crosstabGenerator';
import { resolveTablesWithQuerySources } from './querySources';
import { evaluateCanonicalFormula } from '../../../utils/formulaEngine';

// Helper to extract dynamic parameters [Prompt text] from query criteria
export const extractQueryParameters = (query: SelectQuery): string[] => {
  const params: string[] = [];
  query.columns.forEach(col => {
    col.criteria.forEach(crit => {
      if (!crit) return;
      // Match square brackets that are not [Forms] or field identifiers with dots
      const matches = crit.match(/\[([^\]]+)\]/g);
      if (matches) {
        matches.forEach(m => {
          if (!m.toLowerCase().startsWith('[forms]!') && !params.includes(m)) {
            params.push(m);
          }
        });
      }
    });
  });
  return params;
};

// Helper to resolve form values from context or fallback structures
export function resolveFormValue(formName: string, fieldName: string, context?: Record<string, any>): any {
  if (!formName || !fieldName) return undefined;
  const targetForm = formName.toLowerCase();
  const targetField = fieldName.toLowerCase();

  if (context) {
    // 1. Direct forms.formName.fieldName key
    const key1 = `forms.${targetForm}.${targetField}`;
    if (context[key1] !== undefined) return context[key1];

    // 2. Case-insensitive key scan in context
    for (const k of Object.keys(context)) {
      if (k.toLowerCase() === key1) return context[k];
    }

    // 3. Check currentRecord in context
    if (context.currentRecord) {
      const rec = context.currentRecord;
      if (rec[fieldName] !== undefined) return rec[fieldName];
      for (const k of Object.keys(rec)) {
        if (k.toLowerCase() === targetField) return rec[k];
      }
    }

    // 4. Check params in context
    if (context.params) {
      if (context.params[fieldName] !== undefined) return context.params[fieldName];
      for (const k of Object.keys(context.params)) {
        if (k.toLowerCase() === targetField) return context.params[k];
      }
    }

    // 5. Check direct context keys
    if (context[fieldName] !== undefined) return context[fieldName];
    for (const k of Object.keys(context)) {
      if (k.toLowerCase() === targetField) return context[k];
    }
  }

  return undefined;
}

// Helper to evaluate criteria
const matchesCriteria = (value: any, criteria: string, context?: Record<string, any>): boolean => {
  if (!criteria) return true; 
  let crit = criteria.trim();

  // Replace Parameter prompts e.g. [Geben Sie ein Datum ein] if provided in context
  if (context && context.parameters) {
    for (const [paramKey, paramVal] of Object.entries(context.parameters)) {
      if (crit.includes(paramKey)) {
        crit = crit.replace(paramKey, String(paramVal));
      }
    }
  }

  // Support for MS Access style form references e.g., [Forms]![FormName]![FieldName] or Forms!FormName!FieldName
  if (/(?:\[?Forms\]?!)/i.test(crit)) {
      const formMatch = crit.match(/(?:\[?Forms\]?!\s*\[?([^!\]]+)\]?!\s*\[?([^!\]\s]+)\]?)/i);
      if (formMatch && formMatch.length >= 3) {
          const formName = formMatch[1];
          const fieldName = formMatch[2];
          const val = resolveFormValue(formName, fieldName, context);
          
          if (val !== undefined && val !== null) {
              const strVal = String(val);
              let opMatch = crit.match(/^(=|like |>|<|>=|<=)/i);
              let op = opMatch ? opMatch[0].trim() : '=';
              
              const rowValStr = String(value !== null && value !== undefined ? value : '');

              if (op === '=') {
                  return rowValStr.toLowerCase() === strVal.toLowerCase();
              } else if (op === '>') {
                  return Number(value) > Number(strVal);
              } else if (op === '<') {
                  return Number(value) < Number(strVal);
              } else if (op === '>=') {
                  return Number(value) >= Number(strVal);
              } else if (op === '<=') {
                  return Number(value) <= Number(strVal);
              } else if (op.toLowerCase() === 'like') {
                  const pattern = strVal.replace(/\*/g, '.*').replace(/\?/g, '.');
                  return new RegExp(`^${pattern}$`, 'i').test(rowValStr);
              }
          } else {
              // Form parameter value is empty/not found: match only if row value is also empty
              return value === null || value === undefined || String(value).trim() === '';
          }
      }
  }

  crit = crit.toLowerCase();
  if (crit === '') return true;

  const strValue = String(value !== null && value !== undefined ? value : '').toLowerCase();
  
  // DATE LOGIC
  let targetDate = new Date();
  let isDateComparison = false;
  let operator = '=';

  // Check for keywords
  if (crit.includes('today') || crit.includes('heute') || crit.includes('date()') || crit.includes('date') || crit.includes('now()') || crit.includes('now') || crit.includes('curdate()') || crit.includes('jetzt')) {
      isDateComparison = true;
      targetDate.setHours(0,0,0,0);
  } else if (crit.includes('yesterday') || crit.includes('gestern')) {
      isDateComparison = true;
      targetDate.setDate(targetDate.getDate() - 1);
      targetDate.setHours(0,0,0,0);
  } else if (crit.includes('tomorrow') || crit.includes('morgen')) {
      isDateComparison = true;
      targetDate.setDate(targetDate.getDate() + 1);
      targetDate.setHours(0,0,0,0);
  } else {
      const cleanDateStr = crit.replace(/(>=|<=|>|<|=)/, '').trim();
      if (cleanDateStr.match(/^\d{4}-\d{2}-\d{2}$/) || cleanDateStr.match(/^\d{2}\.\d{2}\.\d{4}$/)) {
          isDateComparison = true;
          const iso = cleanDateStr.includes('.') ? cleanDateStr.split('.').reverse().join('-') : cleanDateStr;
          targetDate = new Date(iso);
          targetDate.setHours(0,0,0,0);
      }
  }

  if (isDateComparison) {
      // Check for date offsets like Date() - 7 or TODAY + 3
      const offsetMatch = crit.match(/([+-])\s*(\d+)/);
      if (offsetMatch) {
          const sign = offsetMatch[1];
          const delta = parseInt(offsetMatch[2], 10);
          if (!isNaN(delta)) {
              targetDate.setDate(targetDate.getDate() + (sign === '-' ? -delta : delta));
          }
      }
      if (crit.startsWith('>=')) operator = '>=';
      else if (crit.startsWith('<=')) operator = '<=';
      else if (crit.startsWith('>')) operator = '>';
      else if (crit.startsWith('<')) operator = '<';
      
      let valDate = new Date();
      if (typeof value === 'number') {
          valDate = new Date(value > 10000000000 ? value : value * 1000);
      } else {
          valDate = new Date(value);
      }
      
      if (isNaN(valDate.getTime())) return false;
      valDate.setHours(0,0,0,0);

      const t1 = valDate.getTime();
      const t2 = targetDate.getTime();

      switch(operator) {
          case '>': return t1 > t2;
          case '<': return t1 < t2;
          case '>=': return t1 >= t2;
          case '<=': return t1 <= t2;
          default: return t1 === t2;
      }
  }

  if (crit === 'is null' || crit === 'null') {
      return value === null || value === undefined || value === '' || String(value).trim() === '';
  }
  if (crit === 'is not null' || crit === 'not null') {
      return value !== null && value !== undefined && value !== '' && String(value).trim() !== '';
  }

  // Compound criteria with UND / AND (e.g., ">= 10 und <= 50", "> 5 und < 20")
  if ((crit.includes(' und ') || crit.includes(' and ')) && !crit.startsWith('zwischen') && !crit.startsWith('between')) {
    const subCrits = crit.split(/\s+(?:und|and)\s+/i);
    return subCrits.every(sc => matchesCriteria(value, sc.trim(), context));
  }

  // BETWEEN / ZWISCHEN syntax (e.g., "Zwischen 10 Und 50", "Between 2025-01-01 And 2025-12-31", "Zwischen 'A' Und 'M'")
  if (crit.startsWith('zwischen') || crit.startsWith('between') || crit.includes(' und ') || crit.includes(' and ')) {
    const clean = crit.replace(/^(zwischen|between)\s+/i, '');
    const parts = clean.split(/\s+(?:und|and)\s+/i);
    if (parts.length === 2) {
      const p1 = parts[0].trim().replace(/^["']|["']$/g, '');
      const p2 = parts[1].trim().replace(/^["']|["']$/g, '');

      // Check if both parts are dates
      const isDate1 = p1.match(/^\d{4}-\d{2}-\d{2}$/) || p1.match(/^\d{2}\.\d{2}\.\d{4}$/) || p1.includes('heute') || p1.includes('today');
      const isDate2 = p2.match(/^\d{4}-\d{2}-\d{2}$/) || p2.match(/^\d{2}\.\d{2}\.\d{4}$/) || p2.includes('heute') || p2.includes('today');

      if (isDate1 || isDate2) {
        let valDate = new Date(typeof value === 'number' ? (value > 10000000000 ? value : value * 1000) : value);
        if (!isNaN(valDate.getTime())) {
          valDate.setHours(0,0,0,0);
          const parseD = (s: string) => {
            if (s.includes('heute') || s.includes('today')) { const d = new Date(); d.setHours(0,0,0,0); return d; }
            const iso = s.includes('.') ? s.split('.').reverse().join('-') : s;
            const d = new Date(iso); d.setHours(0,0,0,0); return d;
          };
          const d1 = parseD(p1);
          const d2 = parseD(p2);
          if (!isNaN(d1.getTime()) && !isNaN(d2.getTime())) {
            const vt = valDate.getTime();
            return vt >= Math.min(d1.getTime(), d2.getTime()) && vt <= Math.max(d1.getTime(), d2.getTime());
          }
        }
      }

      const numVal = parseFloat(value);
      const minNum = parseFloat(p1);
      const maxNum = parseFloat(p2);
      if (!isNaN(numVal) && !isNaN(minNum) && !isNaN(maxNum)) {
        return numVal >= Math.min(minNum, maxNum) && numVal <= Math.max(minNum, maxNum);
      }

      const strVal = String(value ?? '').toLowerCase();
      return strVal >= p1.toLowerCase() && strVal <= p2.toLowerCase();
    }
  }

  if (crit.startsWith('>=')) return parseFloat(value) >= parseFloat(crit.substring(2).trim());
  if (crit.startsWith('<=')) return parseFloat(value) <= parseFloat(crit.substring(2).trim());
  if (crit.startsWith('>')) return parseFloat(value) > parseFloat(crit.substring(1).trim());
  if (crit.startsWith('<')) return parseFloat(value) < parseFloat(crit.substring(1).trim());
  if (crit.startsWith('!=')) return String(value) != crit.substring(2).trim();
  if (crit.startsWith('=')) {
      const target = crit.substring(1).trim();
      if (target === '""' || target === "''") return strValue === '';
      return strValue == target.replace(/^["']|["']$/g, '').toLowerCase();
  }

  if (crit.startsWith('wie') || crit.includes('*') || crit.includes('%')) {
    const pattern = crit.replace('wie', '').trim().replace(/\*/g, '.*').replace(/%/g, '.*');
    try {
      const regex = new RegExp(`^${pattern}$`, 'i');
      return regex.test(strValue);
    } catch (e) { return false; } 
  }

  if ((crit.startsWith('"') && crit.endsWith('"')) || (crit.startsWith("'") && crit.endsWith("'"))) {
    return strValue === crit.substring(1, crit.length - 1).toLowerCase();
  }
  
  if (!isNaN(Number(crit)) && !isNaN(Number(value))) {
      return Number(value) === Number(crit);
  }

  return strValue === crit;
};

const lookupRowFieldValue = (row: Record<string, any>, tableRef: string | undefined, fieldRef: string): any => {
  const f = fieldRef.trim();
  const t = tableRef?.trim();
  if (t && row[`${t}.${f}`] !== undefined) return row[`${t}.${f}`];
  if (row[f] !== undefined) return row[f];
  const targetFull = t ? `${t}.${f}`.toLowerCase() : null;
  const targetField = f.toLowerCase();
  for (const [k, v] of Object.entries(row)) {
    const kl = k.toLowerCase();
    if (targetFull && kl === targetFull) return v;
    if (kl === targetField || kl.endsWith('.' + targetField)) return v;
  }
  return undefined;
};

export const resolveExpression = (row: Record<string, any>, expression: string): any => {
  if (!expression) return null;
  let result = expression.trim();

  // 1. Replace {{field}} / {{table.field}} placeholders
  result = result.replace(/\{\{([^}]+)\}\}/g, (_, rawKey: string) => {
    const parts = rawKey.trim().split('.');
    const val = parts.length === 2
      ? lookupRowFieldValue(row, parts[0], parts[1])
      : lookupRowFieldValue(row, undefined, parts[0]);
    return val !== undefined && val !== null ? String(val) : '';
  });

  // 2. If formula uses '=' or known canonical/localized functions, evaluate via central formulaEngine
  if (
    result.startsWith('=') ||
    /\b(?:IF|IIF|WENN|CASE|FALL|ROUND|RUNDEN|ABS|FORMAT|NOW|JETZT|DATE|DATUM|UPPER|GROSS|LOWER|KLEIN|TRIM|COALESCE|NZ|SWITCH)\s*\(/i.test(result)
  ) {
    // Normalize "table"."field" and `table`.`field` into [field] for formulaEngine
    const normalizedForFormula = result
      .replace(/["`\[]([^"`\]]+)["`\]]\s*\.\s*["`\[]([^"`\]]+)["`\]]/g, '[$1.$2]')
      .replace(/["`]([a-zA-Z_ÄÖÜäöüß][\wÄÖÜäöüß]*)["`]/g, '[$1]');
    const formulaInput = normalizedForFormula.startsWith('=') ? normalizedForFormula : `=${normalizedForFormula}`;
    const evaluated = evaluateCanonicalFormula(formulaInput, { currentItem: row });
    if (evaluated !== '' && evaluated !== formulaInput && evaluated !== normalizedForFormula) {
      return evaluated;
    }
  }

  // 3. Replace SQL-quoted table.column identifiers: "table"."field", `table`.`field`, [table].[field], or [field]
  const resolvedSqlIdentifiers = result
    .replace(/(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\])\s*\.\s*(?:"([^"]+)"|`([^`]+)`|\[([^\]]+)\])/g, (match, t1, t2, t3, f1, f2, f3) => {
      const val = lookupRowFieldValue(row, t1 ?? t2 ?? t3, f1 ?? f2 ?? f3);
      if (val === undefined || val === null || val === '') return '0';
      if (typeof val === 'number') return String(val);
      const num = Number(String(val).replace(',', '.'));
      return Number.isFinite(num) ? String(num) : JSON.stringify(String(val));
    })
    .replace(/\[([^\]]+)\]/g, (match, fName: string) => {
      const val = lookupRowFieldValue(row, undefined, fName);
      if (val === undefined || val === null) return match;
      if (typeof val === 'number') return String(val);
      const num = Number(String(val).replace(',', '.'));
      return Number.isFinite(num) ? String(num) : JSON.stringify(String(val));
    });

  try {
    // 4. String concatenation via '&'
    if (resolvedSqlIdentifiers.includes('&')) {
      const parts = resolvedSqlIdentifiers.split('&').map(p => {
        p = p.trim();
        if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'"))) {
          return p.substring(1, p.length - 1);
        }
        return p;
      });
      return parts.join('');
    }

    // 5. Safe arithmetic evaluation (e.g. "mitgliedsbeitraege"."bezahlt_eur" - "mitgliedsbeitraege"."soll_eur")
    if (/^[0-9\s+\-*/().]+$/.test(resolvedSqlIdentifiers) && /[+\-*/]/.test(resolvedSqlIdentifiers)) {
      const computed = Function('"use strict"; return (' + resolvedSqlIdentifiers + ');')();
      if (typeof computed === 'number' && Number.isFinite(computed)) {
        return Math.round(computed * 1_000_000) / 1_000_000;
      }
    }

    return resolvedSqlIdentifiers;
  } catch {
    return '#ERROR';
  }
};

export const executeSelectQuery = (
    query: SelectQuery,
    tables: Table[],
    relationships: Relationship[],
    context?: Record<string, any>,
    allQueries?: readonly Query[],
    visitedQueryIds: Set<string> = new Set()
): Record<string, any>[] => {
    if (!query || !query.nodes || query.nodes.length === 0) return [];
    if (visitedQueryIds.has(query.id)) return [];

    // 0. Resolve any saved SELECT queries referenced as canvas nodes (A1, cycle-safe)
    const queryTableIds = new Set(query.nodes.map(n => n.tableId || (n as any).data?.tableId || n.id));
    const effectiveTables = allQueries && allQueries.length > 0
        ? resolveTablesWithQuerySources(
            query.id,
            tables,
            allQueries,
            queryTableIds,
            (srcQuery, nextVisited) => executeSelectQuery(srcQuery, tables, relationships, context, allQueries, nextVisited),
            visitedQueryIds
        )
        : tables;

    // 1. Prepare Data (Cartesian Product / Join)
    let workingData: Record<string, any>[] = [];
    const initialNode = query.nodes[0];
    const initialTableId = initialNode.tableId || (initialNode as any).data?.tableId || initialNode.id;
    const initialTableName = (initialNode as any).tableName || (initialNode as any).name || (initialNode as any).data?.name;
    const initialTable = effectiveTables.find(t => 
        (initialTableId && t.id === initialTableId) || 
        (initialTableName && t.name.toLowerCase() === initialTableName.toLowerCase()) ||
        t.id === initialNode.id ||
        t.name === initialTableId || 
        t.name?.toLowerCase() === initialTableId?.toLowerCase()
    ) || effectiveTables[0];
    
    if (!initialTable || !initialTable.data) return [];

    // Helper to extract field value safely from working row
    const getFieldValue = (r: Record<string, any>, col: QueryColumn) => {
        if (r[`COL_${col.id}`] !== undefined) return r[`COL_${col.id}`];
        if (col.isCalculated) return r[`CALC_${col.id}`];
        if (col.tableName && r[`${col.tableName}.${col.fieldName}`] !== undefined) return r[`${col.tableName}.${col.fieldName}`];
        if (r[col.fieldName] !== undefined) return r[col.fieldName];
        // Case-insensitive & suffix fallback search
        const lowerField = col.fieldName.toLowerCase();
        for (const k of Object.keys(r)) {
            const lowerK = k.toLowerCase();
            if (lowerK === lowerField || lowerK.endsWith('.' + lowerField)) {
                return r[k];
            }
        }
        return undefined;
    };

    workingData = initialTable.data.map(row => {
        const newRow: Record<string, any> = {};
        for (const key in row) {
            newRow[`${initialTable.name}.${key}`] = row[key];
            newRow[key] = row[key];
        }
        return newRow;
    });
    
    const joinedTables = new Set([initialTableId]);
    const relevantRels = relationships.filter(r => queryTableIds.has(r.fromTableId) && queryTableIds.has(r.toTableId));

    let progress = true;
    while(progress) {
        progress = false;
        for (const rel of relevantRels) {
            const join = (t1Id: string, t2Id: string, f1Id: string, f2Id: string) => {
                if (joinedTables.has(t1Id) && !joinedTables.has(t2Id)) {
                    const table1 = effectiveTables.find(t => t.id === t1Id || t.name === t1Id || t.name?.toLowerCase() === t1Id?.toLowerCase());
                    const table2 = effectiveTables.find(t => t.id === t2Id || t.name === t2Id || t.name?.toLowerCase() === t2Id?.toLowerCase());
                    if (!table1 || !table2 || !table2.data) return;
                    
                    const field1 = table1.fields.find(f => f.id === f1Id || f.name === f1Id || f.name?.toLowerCase() === f1Id?.toLowerCase());
                    const field2 = table2.fields.find(f => f.id === f2Id || f.name === f2Id || f.name?.toLowerCase() === f2Id?.toLowerCase());
                    if (!field1 || !field2) return;
                    
                    const newData: Record<string, any>[] = [];
                    workingData.forEach(row1 => {
                        table2.data!.forEach(row2 => {
                            const val1 = row1[`${table1.name}.${field1.name}`] ?? row1[field1.name] ?? row1[`${table1.name}.${field1.name.toLowerCase()}`] ?? row1[field1.name.toLowerCase()];
                            const val2 = row2[field2.name] ?? row2[field2.name.toLowerCase()];
                            if (val1 !== undefined && val2 !== undefined && String(val1).trim().toLowerCase() === String(val2).trim().toLowerCase()) {
                                const newRow = {...row1};
                                for (const key in row2) {
                                    newRow[`${table2.name}.${key}`] = row2[key];
                                    if (newRow[key] === undefined) newRow[key] = row2[key];
                                }
                                newData.push(newRow);
                            }
                        });
                    });
                    workingData = newData;
                    joinedTables.add(t2Id);
                    progress = true;
                }
            };
            join(rel.fromTableId, rel.toTableId, rel.fromFieldId, rel.toFieldId);
            join(rel.toTableId, rel.fromTableId, rel.toFieldId, rel.fromFieldId);
        }
    }

    // 2. Add Calculated Fields (Pre-Aggregation)
    query.columns.filter(c => c.isCalculated && c.expression).forEach(col => {
        workingData.forEach(row => {
            row[`CALC_${col.id}`] = resolveExpression(row, col.expression!);
        });
    });

    // 3. Filter (WHERE) using MS Access row-wise OR matrix
    const isHavingAgg = (agg?: QueryColumn['aggregate']) =>
        Boolean(agg && ['SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'FIRST', 'LAST'].includes(agg));

    const buildRowCriteria = (cols: QueryColumn[]) => {
        const maxRows = cols.reduce((m, c) => Math.max(m, c.criteria?.length ?? 0), 0);
        const rows: { col: QueryColumn; crit: string }[][] = [];
        for (let r = 0; r < maxRows; r++) {
            const entries: { col: QueryColumn; crit: string }[] = [];
            for (const col of cols) {
                const crit = col.criteria?.[r];
                if (crit && crit.trim() !== '') entries.push({ col, crit });
            }
            if (entries.length > 0) rows.push(entries);
        }
        return rows;
    };

    const whereCols = query.columns.filter(c => !isHavingAgg(c.aggregate));
    const whereMatrix = buildRowCriteria(whereCols);

    let filteredData = whereMatrix.length === 0
        ? workingData
        : workingData.filter(row =>
            whereMatrix.some(rowEntries =>
                rowEntries.every(({ col, crit }) => matchesCriteria(getFieldValue(row, col), crit, context))
            )
        );

    // 3.5 Check for Crosstab / Pivot Query Execution
    const crosstabConfig = extractCrosstabConfigFromQuery(query, effectiveTables);
    if (query.type === 'CROSSTAB' || crosstabConfig !== null) {
        if (crosstabConfig) {
            // Flatten working row keys for crosstab transformer
            const flattenedData = filteredData.map(row => {
                const flatRow: Record<string, any> = {};
                query.columns.forEach(col => {
                    const val = getFieldValue(row, col);
                    flatRow[col.fieldName] = val;
                    if (col.alias) flatRow[col.alias] = val;
                });
                return flatRow;
            });
            const crosstabMatrix = executeCrosstabInMemory(crosstabConfig, flattenedData);
            return crosstabMatrix.rows;
        }
    }

    // 4. Aggregation / Grouping
    const strictAggregation = query.columns.some(c => ['SUM','COUNT','AVG','MIN','MAX'].includes(c.aggregate || ''));

    if (strictAggregation) {
        const groups: Record<string, any[]> = {};
        const groupByCols = query.columns.filter(c => c.aggregate === 'GROUP_BY');
        
        filteredData.forEach(row => {
            const groupKey = groupByCols.length > 0 ? groupByCols.map(c => {
                 return getFieldValue(row, c);
            }).join('|||') : 'ALL';
            
            if (!groups[groupKey]) groups[groupKey] = [];
            groups[groupKey].push(row);
        });

        filteredData = Object.values(groups).map(groupRows => {
            const resultRow: Record<string, any> = {};
            query.columns.forEach(col => {
                const key = `COL_${col.id}`;
                const legacyKey = col.isCalculated ? `CALC_${col.id}` : `${col.tableName}.${col.fieldName}`;

                if (col.aggregate === 'GROUP_BY') {
                    resultRow[key] = getFieldValue(groupRows[0], col);
                } else if (col.aggregate === 'COUNT') {
                    resultRow[key] = groupRows.length;
                } else if (col.aggregate === 'SUM') {
                    resultRow[key] = groupRows.reduce((sum, r) => sum + (parseFloat(getFieldValue(r, col)) || 0), 0);
                } else if (col.aggregate === 'AVG') {
                    const sum = groupRows.reduce((s, r) => s + (parseFloat(getFieldValue(r, col)) || 0), 0);
                    resultRow[key] = groupRows.length ? Number((sum / groupRows.length).toFixed(2)) : 0;
                } else if (col.aggregate === 'MIN') {
                    resultRow[key] = groupRows.reduce((min, r) => {
                        const val = getFieldValue(r, col);
                        return val < min ? val : min;
                    }, getFieldValue(groupRows[0], col));
                } else if (col.aggregate === 'MAX') {
                    resultRow[key] = groupRows.reduce((max, r) => {
                        const val = getFieldValue(r, col);
                        return val > max ? val : max;
                    }, getFieldValue(groupRows[0], col));
                } else if (col.aggregate === 'FIRST') {
                    resultRow[key] = getFieldValue(groupRows[0], col);
                } else if (col.aggregate === 'LAST') {
                    resultRow[key] = getFieldValue(groupRows[groupRows.length - 1], col);
                } else {
                    resultRow[key] = getFieldValue(groupRows[0], col);
                }
                if (resultRow[legacyKey] === undefined) {
                    resultRow[legacyKey] = resultRow[key];
                }
            });
            return resultRow;
        });

        // 4.5 Filter (HAVING) on aggregated columns using row-wise OR matrix
        const havingCols = query.columns.filter(c => isHavingAgg(c.aggregate));
        const havingMatrix = buildRowCriteria(havingCols);
        if (havingMatrix.length > 0) {
            filteredData = filteredData.filter(row =>
                havingMatrix.some(rowEntries =>
                    rowEntries.every(({ col, crit }) => matchesCriteria(getFieldValue(row, col), crit, context))
                )
            );
        }
    }

    // 5. Sorting
    if (query.columns.some(c => c.sort)) {
        filteredData.sort((a, b) => {
            for (const col of query.columns) {
                if (col.sort) {
                    const valA = getFieldValue(a, col); 
                    const valB = getFieldValue(b, col);
                    
                    if (valA === valB) continue;

                    const direction = col.sort.toUpperCase() === 'DESC' ? -1 : 1;
                    
                    if (!isNaN(Number(valA)) && !isNaN(Number(valB))) {
                        return (Number(valA) - Number(valB)) * direction;
                    }
                    if (valA < valB) return -1 * direction;
                    if (valA > valB) return 1 * direction;
                }
            }
            return 0;
        });
    }

    // 6. Projection (Aliases)
    const finalData = filteredData.map(row => {
        const newRow: Record<string, any> = {};
        const usedKeys = new Set<string>();
        query.columns.filter(c => c.show && c.aggregate !== 'WHERE').forEach(col => {
           const val = getFieldValue(row, col);
           let outputKey = col.alias && col.alias.trim() !== '' ? col.alias : col.fieldName;
           
           if (usedKeys.has(outputKey)) {
               if (!col.alias || col.alias.trim() === '') {
                   outputKey = `${col.tableName}_${col.fieldName}`;
               }
               let suffix = 1;
               let originalKey = outputKey;
               while (usedKeys.has(outputKey)) {
                   outputKey = `${originalKey}_${suffix}`;
                   suffix++;
               }
           }
           usedKeys.add(outputKey);
           newRow[outputKey] = val;
        });
        return newRow;
    });

    let output = finalData;
    if (query.distinct) {
        const seen = new Set<string>();
        output = finalData.filter(row => {
            const key = JSON.stringify(row);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    // 7. LIMIT / OFFSET (A2)
    const offset = query.offset && query.offset > 0 ? Math.floor(query.offset) : 0;
    const limit = query.limit && query.limit > 0 ? Math.floor(query.limit) : undefined;
    if (offset > 0 || limit !== undefined) {
        return output.slice(offset, limit !== undefined ? offset + limit : undefined);
    }

    return output;
};

export interface ActionQueryResult {
  error?: string;
  affectedRows: number;
  message: string;
  updatedTables: Table[];
  createdTable?: Table;
}

/**
 * Validates and prepares a saved RAW_SQL / Pass-Through SELECT query for safe read-only execution.
 * Rejects non-SELECT/WITH statements and DDL/DML keywords outside string literals.
 */
export function prepareSafeRawSql(rawSql: string, context?: Record<string, any>): string {
  const trimmed = rawSql.trim().replace(/;\s*$/, '');
  if (!trimmed) throw new Error('Leeres SQL-Statement.');
  if (!/^(SELECT|WITH)\b/i.test(trimmed)) {
    throw new Error('Freitext-Abfragen (Pass-Through) dürfen nur SELECT- oder WITH-Abfragen enthalten.');
  }
  const withoutStrings = trimmed.replace(/'(?:''|[^'])*'/g, "''");
  if (/\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|ATTACH|DETACH|PRAGMA|REPLACE|TRUNCATE)\b/i.test(withoutStrings)) {
    throw new Error('Schreibende SQL-Befehle sind in gespeicherten Auswahlabfragen nicht zulässig.');
  }
  if (withoutStrings.includes(';')) {
    throw new Error('Mehrere SQL-Anweisungen in einer Freitext-Abfrage sind nicht zulässig.');
  }
  let resolved = trimmed;
  if (context?.parameters) {
    for (const [key, val] of Object.entries(context.parameters)) {
      const bracketed = key.startsWith('[') ? key : `[${key}]`;
      if (resolved.includes(bracketed)) {
        const num = Number(val);
        const literal = val !== '' && !Number.isNaN(num)
          ? String(num)
          : `'${String(val ?? '').replace(/'/g, "''")}'`;
        resolved = resolved.split(bracketed).join(literal);
      }
    }
  }
  return resolved;
}

/**
 * Evaluates a formula expression (starting with '=') for UPDATE queries, supporting:
 * - Field references: [field], [Table.field], [Table].[field]
 * - Arithmetic: +, -, *, /, parentheses, ROUND(expr, digits)
 * - String concatenation with '&' and UPPER/LOWER/TRIM
 */
function evaluateUpdateFormula(
  rawExpr: string,
  row: Record<string, unknown>,
  joinedRow?: Record<string, unknown>,
  sourceTableName?: string
): unknown {
  const expr = rawExpr.trim().slice(1).trim();
  const lookup = (token: string): unknown => {
    const clean = token.replace(/[\[\]"]/g, '').trim();
    const dot = clean.indexOf('.');
    if (dot > 0) {
      const tbl = clean.slice(0, dot).toLowerCase();
      const fld = clean.slice(dot + 1);
      if (joinedRow && sourceTableName && tbl === sourceTableName.toLowerCase()) {
        if (Object.hasOwn(joinedRow, fld)) return joinedRow[fld];
        const ci = Object.keys(joinedRow).find(k => k.toLowerCase() === fld.toLowerCase());
        if (ci) return joinedRow[ci];
      }
      if (Object.hasOwn(row, fld)) return row[fld];
      const ci = Object.keys(row).find(k => k.toLowerCase() === fld.toLowerCase());
      if (ci) return row[ci];
      return undefined;
    }
    if (Object.hasOwn(row, clean)) return row[clean];
    const ci = Object.keys(row).find(k => k.toLowerCase() === clean.toLowerCase());
    if (ci) return row[ci];
    if (joinedRow) {
      if (Object.hasOwn(joinedRow, clean)) return joinedRow[clean];
      const jci = Object.keys(joinedRow).find(k => k.toLowerCase() === clean.toLowerCase());
      if (jci) return joinedRow[jci];
    }
    return undefined;
  };

  // String concatenation with '&'
  if (expr.includes('&')) {
    return expr.split('&').map(part => {
      const p = part.trim();
      if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'"))) {
        return p.slice(1, -1);
      }
      const ref = p.match(/^\[([^\]]+)\](?:\.\[([^\]]+)\])?$/);
      if (ref) {
        const key = ref[2] ? `${ref[1]}.${ref[2]}` : ref[1];
        return String(lookup(key) ?? '');
      }
      return p;
    }).join('');
  }

  // String helper functions: UPPER([f]), LOWER([f]), TRIM([f])
  const strFn = expr.match(/^(UPPER|LOWER|TRIM)\s*\(\s*\[([^\]]+)\](?:\.\[([^\]]+)\])?\s*\)$/i);
  if (strFn) {
    const key = strFn[3] ? `${strFn[2]}.${strFn[3]}` : strFn[2];
    const val = String(lookup(key) ?? '');
    const fn = strFn[1].toUpperCase();
    if (fn === 'UPPER') return val.toUpperCase();
    if (fn === 'LOWER') return val.toLowerCase();
    return val.trim();
  }

  // Direct single field copy: =[Source.field] or =[field]
  const directRef = expr.match(/^\[([^\]]+)\](?:\.\[([^\]]+)\])?$/);
  if (directRef) {
    const key = directRef[2] ? `${directRef[1]}.${directRef[2]}` : directRef[1];
    return lookup(key);
  }

  // Arithmetic expression (with optional ROUND(expr, decimals))
  const roundMatch = expr.match(/^ROUND\s*\((.+),\s*(\d+)\s*\)$/i);
  const mathBody = roundMatch ? roundMatch[1].trim() : expr;
  const roundDigits = roundMatch ? Number(roundMatch[2]) : null;

  const substituted = mathBody.replace(/\[([^\]]+)\](?:\.\[([^\]]+)\])?/g, (_, a, b) => {
    const key = b ? `${a}.${b}` : a;
    const val = lookup(key);
    const num = Number(val);
    if (val === undefined || val === null || val === '' || Number.isNaN(num)) {
      throw new Error(actionText('value') + ': ' + key);
    }
    return String(num);
  });

  if (!/^[\d\s+\-*/().]+$/.test(substituted)) {
    throw new Error(actionText('value') + ': ' + rawExpr);
  }
  const computed = Function(`"use strict"; return (${substituted});`)();
  if (typeof computed !== 'number' || !Number.isFinite(computed)) {
    throw new Error(actionText('value') + ': ' + rawExpr);
  }
  return roundDigits !== null ? Number(computed.toFixed(roundDigits)) : computed;
}

export const executeActionQuery = (
  query: Query,
  tables: Table[],
  relationships: Relationship[],
  context?: Record<string, any>
): ActionQueryResult => {
  if (query.type === 'SELECT') {
    const data = executeSelectQuery(query, tables, relationships, context);
    return {
      affectedRows: data.length,
      message: actionText('selected', data.length),
      updatedTables: tables
    };
  }

  const fail = (error: string): ActionQueryResult => ({ error, affectedRows: 0, message: error, updatedTables: tables });
  if (!('targetTableId' in query)) return fail(actionText('invalid'));
  const target = tables.find(t => t.id === query.targetTableId);
  if (!target) return fail(actionText('invalid'));
  const rows = target.data ?? [];
  const finish = (data: any[], affectedRows: number, verb: 'added' | 'deleted' | 'updated'): ActionQueryResult => ({
    affectedRows,
    message: actionText(verb, affectedRows),
    updatedTables: tables.map(t => t === target ? { ...target, data } : t)
  });

  const resolveParam = (raw: string) => {
    const form = raw.match(/^\[?Forms\]?!\[?([^!\]]+)\]?!\[?([^!\]]+)\]?$/i);
    if (form) return String(resolveFormValue(form[1], form[2], context) ?? '');
    if (/^\[.*\]$/.test(raw)) return String(context?.parameters?.[raw] ?? '');
    return raw;
  };

  try {
    if (query.type === 'INSERT') {
      const source = tables.find(t => t.id === query.sourceTableId);
      if (!source) return fail(actionText('source'));
      const mapping = Object.entries(query.fieldMapping).filter(([, from]) => from !== '').map(([to, from]) => {
        const dest = target.fields.find(f => f.id === to);
        const src = source.fields.find(f => f.id === from);
        if (dest && from.startsWith('CONST:')) {
          const value = actionValue(dest, from.slice(6));
          return { dest, read: () => value };
        }
        if (!dest || !src) throw new Error(actionText('mapping'));
        return { dest, read: (row: Record<string, unknown>) => row[src.name] };
      });
      if (!mapping.length) return fail(actionText('mapping'));

      // A5: Optional source-row filtering via criteria
      let sourceRows = source.data ?? [];
      if (query.criteria && query.criteria.length > 0) {
        const matchesSource = actionFilter(source, query.criteria, query.allowAllRows === true, resolveParam);
        sourceRows = sourceRows.filter(matchesSource);
      }

      const autoFields = target.fields.filter(f => f.isAutoIncrement && !query.fieldMapping[f.id])
        .map(f => ({
          name: f.name,
          last: rows.reduce((max, row) => Math.max(max, Number(row[f.name] ?? 0)), 0)
        }));
      const added = sourceRows.map(row => {
        const result: Record<string, unknown> = {};
        for (const field of autoFields) {
          if (!Number.isSafeInteger(++field.last)) throw new Error(actionText('value') + ': ' + field.name);
          result[field.name] = field.last;
        }
        for (const { dest, read } of mapping) result[dest.name] = read(row);
        return result;
      });
      return finish([...rows, ...added], added.length, 'added');
    }

    const matches = actionFilter(target, query.criteria, query.allowAllRows === true, resolveParam);
    if (query.type === 'DELETE') {
      const kept = rows.filter(row => !matches(row));
      return finish(kept, rows.length - kept.length, 'deleted');
    }

    // A5: Optional JOIN source for UPDATE ... FROM / JOIN
    let joinLookup: Map<string, Record<string, unknown>> | null = null;
    let joinTargetFieldName = '';
    let joinSourceTableName = '';
    if (query.joinSource) {
      const joinSourceTable = tables.find(t => t.id === query.joinSource!.sourceTableId);
      const tField = target.fields.find(f => f.id === query.joinSource!.targetFieldId || f.name === query.joinSource!.targetFieldId);
      const sField = joinSourceTable?.fields.find(f => f.id === query.joinSource!.sourceFieldId || f.name === query.joinSource!.sourceFieldId);
      if (!joinSourceTable || !tField || !sField) return fail(actionText('source'));
      joinTargetFieldName = tField.name;
      joinSourceTableName = joinSourceTable.name;
      joinLookup = new Map();
      for (const sRow of joinSourceTable.data ?? []) {
        const keyVal = sRow[sField.name];
        if (keyVal !== undefined && keyVal !== null) {
          joinLookup.set(String(keyVal).trim().toLowerCase(), sRow);
        }
      }
    }

    const updateEntries = Object.entries(query.updateMap).map(([id, rawValue]) => {
      const field = target.fields.find(f => f.id === id);
      if (!field) throw new Error(actionText('mapping'));
      const isFormula = rawValue.trim().startsWith('=');
      const staticVal = isFormula ? undefined : actionValue(field, rawValue);
      return { field, rawValue, isFormula, staticVal };
    });
    if (!updateEntries.length) return fail(actionText('updateValues'));

    let count = 0;
    const updated = rows.map(row => {
      if (!matches(row)) return row;
      let joinedRow: Record<string, unknown> | undefined;
      if (joinLookup) {
        const keyVal = row[joinTargetFieldName];
        if (keyVal === undefined || keyVal === null) return row;
        joinedRow = joinLookup.get(String(keyVal).trim().toLowerCase());
        if (!joinedRow) return row;
      }
      const nextRow: Record<string, unknown> = { ...row };
      for (const entry of updateEntries) {
        if (entry.isFormula) {
          const evaluated = evaluateUpdateFormula(entry.rawValue, row, joinedRow, joinSourceTableName);
          nextRow[entry.field.name] = actionValue(entry.field, String(evaluated ?? ''));
        } else {
          nextRow[entry.field.name] = entry.staticVal;
        }
      }
      count++;
      return nextRow;
    });
    return finish(updated, count, 'updated');
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
};
