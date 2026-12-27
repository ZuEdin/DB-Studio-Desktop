import { test, expect } from '@playwright/test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

test('Access opens 10,001 records, verifies SQLite and saves a verified project', async ({page}) => {
  const root = process.env.ACCESS_FIXTURES;
  test.skip(!root, 'Generate Access fixtures with scripts/access-fixtures.ps1');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'de'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('button', { name: 'Durchsuchen & Import' }).click();
  await page.locator('input[accept*=".dbsp"]').setInputFiles(join(root!, 'Members.accdb'));
  const next = page.getByRole('button', { name: 'Weiter', exact:true });
  await next.click({ timeout: 10000 });
  await next.click();
  const download = page.waitForEvent('download');
  await page.getByRole('button',{name:'Als .sqlite (WASM) speichern'}).click();
  await expect(page.getByText(/SQLite erneut geöffnet/)).toBeVisible();
  expect((await download).suggestedFilename()).toBe('Members.sqlite');
  await page.getByRole('button',{name:/Als neue .dbsp öffnen/}).click();
  await expect(page.getByText(/Projekt erneut geöffnet und geprüft. 11507 Zeilen/)).toBeVisible();
  const report = page.waitForEvent('download');
  await page.getByRole('button',{name:/Prüfbericht als JSON/}).click();
  const review = JSON.parse(readFileSync(await (await report).path(),'utf8'));
  expect(review.tables.find((t: any) => t.name === 'Members10001')).toMatchObject({
    source:10001, read:10001, written:10001, reopened:10001,
  });
  expect(errors).toEqual([]);
});
