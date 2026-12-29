import type { Chart, Query, Table } from '../../types';

export function getChartSource(source: Pick<Chart, 'sourceId' | 'sourceType'>,
  tables: Table[], queries: Query[], execute: (query: Query) => Record<string, unknown>[]) {
  const table = source.sourceType === 'table' ? tables.find(t => t.id === source.sourceId) : undefined;
  const query = source.sourceType === 'query' ? queries.find(q => q.id === source.sourceId) : undefined;
  const select = query?.type === 'SELECT' || query?.type === 'CROSSTAB' ? query : undefined;
  const data = table?.data ?? (select ? execute(select) : []);
  const fields = table?.fields.map(f => f.name) ?? (data.length
    ? Object.keys(data[0])
    : select?.columns.filter(c => c.show !== false).map(c => c.alias || c.fieldName) ?? []);
  const numeric = fields.filter(name =>
    typeof data[0]?.[name] === 'number' ||
    table?.fields.some(f => f.name === name && /^(INTEGER|FLOAT|DECIMAL|REAL|NUMBER|DOUBLE|CURRENCY)$/i.test(f.type)));
  const x = fields.find(name => !numeric.includes(name)) ?? fields[0] ?? '';
  const y = numeric.find(name => name !== x && !/^id$/i.test(name)) ?? numeric.find(name => name !== x) ?? numeric[0];
  return { data, fields, config: { xAxisFieldId: x, yAxisFieldIds: y ? [y] : [] } };
}
