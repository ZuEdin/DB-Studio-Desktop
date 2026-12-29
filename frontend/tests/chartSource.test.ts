import { expect, it, vi } from 'vitest';
import { getChartSource } from '../features/charts/chartSource';
import type { Query, Table } from '../types';

it('chooses a category and a numeric measure instead of the record ID', () => {
  const table = { id: 't', fields: [{ name: 'id' }, { name: 'City' }, { name: 'Total' }],
    data: [{ id: 1, City: 'Graz', Total: 42 }] } as Table;
  const source = getChartSource({ sourceType: 'table', sourceId: 't' }, [table], [], vi.fn());
  expect(source.config).toEqual({ xAxisFieldId: 'City', yAxisFieldIds: ['Total'] });
});

it('uses actual query results and preserves aliases for empty results', () => {
  const query = { id: 'q', type: 'SELECT', columns: [{ alias: 'Total', show: true }] } as Query;
  const source = { sourceType: 'query', sourceId: 'q' } as const;
  const execute = vi.fn(() => [{ Total: 12 }]);
  expect(getChartSource(source, [], [query], execute).data).toEqual([{ Total: 12 }]);
  expect(execute).toHaveBeenCalledWith(query);
  expect(getChartSource(source, [], [query], () => []).fields).toEqual(['Total']);
});
