// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExcelImportWizard } from '../features/tools/ExcelImportWizard';
import { backupBeforeChange } from '../services/backupBeforeChange';
import { uniqueColumnNames, validTargets } from '../features/tools/excel-import/sheetData';
import { excelImportSheetPreview, excelInspectWorkbook } from '../services/localOpsService';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../services/tauriIpc', () => ({ isTauriRuntime: () => true }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: async () => 'test.xlsx' }));
vi.mock('../services/backupBeforeChange', () => ({ backupBeforeChange: vi.fn(async () => true) }));
vi.mock('../services/localOpsService', () => ({
  excelImportSheetPreview: vi.fn(), excelInspectWorkbook: vi.fn(),
}));

const save = vi.fn();
const headers = ['ID', 'Betrag', ' Betrag '];
const meta = (name: string, count: number) => ({ name, headers, rowCount: count + 1, colCount: 3 });
const sheet = (sheetName: string, totalRows: number, loaded = totalRows) => ({
  sheetName, totalRows, headers,
  rows: Array.from({ length: loaded }, (_, i) => [i + 1, 42, 17]),
});
const container = document.createElement('div');
let root: ReturnType<typeof createRoot>;
const button = (label: string) => Array.from(container.querySelectorAll('button'))
  .find(el => el.textContent?.includes(label));
const click = async (label: string) => {
  await act(async () => { button(label)!.click(); });
};
const openFile = async () => {
  await click('openNativelyWithRust');
  await act(async () => { await vi.dynamicImportSettled(); });
};

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('alert', vi.fn());
  root = createRoot(container);
  await act(async () => { root.render(<ExcelImportWizard onSave={save} onClose={vi.fn()} />); });
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each([9999, 10000, 10001])('imports all %i rows with distinct duplicate columns', async count => {
  vi.mocked(excelInspectWorkbook).mockResolvedValue([meta('Club', count)]);
  vi.mocked(excelImportSheetPreview).mockResolvedValue(sheet('Club', count));
  await openFile();
  expect(excelImportSheetPreview).toHaveBeenCalledWith('test.xlsx', 'Club', count);
  await click('sharedBtns.next');
  await act(async () => {
    button('finishImport')!.click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
  });
  expect(save).toHaveBeenCalledTimes(1);
  const rows = save.mock.calls[0][0].data;
  expect(rows).toHaveLength(count);
  expect(Number(rows.at(-1).id)).toBe(count);
  expect(rows.reduce((sum: number, row: any) => sum + Number(row.betrag), 0)).toBe(count * 42);
  expect(Number(rows[0].betrag_2)).toBe(17);
});

it('does not save after closing while the backup is pending', async () => {
  vi.mocked(excelInspectWorkbook).mockResolvedValue([meta('Club', 1)]);
  vi.mocked(excelImportSheetPreview).mockResolvedValue(sheet('Club', 1));
  let finishBackup!: (ok: boolean) => void;
  vi.mocked(backupBeforeChange).mockReturnValueOnce(new Promise<boolean>(resolve => { finishBackup = resolve; }));
  await openFile();
  await click('sharedBtns.next');
  await click('finishImport');
  await act(async () => {
    container.querySelector<HTMLButtonElement>('button[title="tables.common.close"]')!.click();
    finishBackup(true);
  });
  expect(save).not.toHaveBeenCalled();
});

it('blocks incomplete data on first open', async () => {
  vi.mocked(excelInspectWorkbook).mockResolvedValue([meta('Club', 10001)]);
  vi.mocked(excelImportSheetPreview).mockResolvedValue(sheet('Club', 10001, 10000));
  await openFile();
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('10000 von 10001'));
  expect(button('sharedBtns.next')).toBeUndefined();
  expect(save).not.toHaveBeenCalled();
});

it('clears stale mappings when switching to an incomplete sheet', async () => {
  vi.mocked(excelInspectWorkbook).mockResolvedValue([meta('Alpha', 1), meta('Beta', 2)]);
  vi.mocked(excelImportSheetPreview).mockResolvedValueOnce(sheet('Alpha', 1)).mockResolvedValueOnce(sheet('Beta', 2, 1));
  await openFile();
  await click('Alpha');
  const select = container.querySelector('select')!;
  await act(async () => {
    select.value = 'Beta';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('1 von 2'));
  expect(button('sharedBtns.next')).toBeUndefined();
  expect(save).not.toHaveBeenCalled();
});

it('handles generated names and rejects manually introduced collisions', () => {
  expect(uniqueColumnNames(['', 'Spalte_1', 'A-B', 'ab', 'ab_2']))
    .toEqual(['spalte_1', 'spalte_1_2', 'ab', 'ab_2', 'ab_2_2']);
  const columns = ['ID', ' id '].map(targetName => ({ targetName, selected: true }));
  expect(validTargets(columns)).toBe(false);
  columns[1].selected = false;
  expect(validTargets(columns)).toBe(true);
  columns[0].targetName = ' ';
  expect(validTargets(columns)).toBe(false);
});
