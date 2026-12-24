import { test, expect } from '@playwright/test';
import { join } from 'node:path';

test('Club project opens its member form and dues report', async ({ page }) => {
  const folder = process.env.CLUB_EXPORT;
  test.skip(!folder, 'Generate the Club export with CLUB_EXPORT before running this test.');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'de'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
  await page.getByRole('button', { name: 'Durchsuchen & Import' }).click();
  await page.locator('input[accept*=".dbsp"]').setInputFiles(join(folder!, 'Club.dbsp'));
  const sidebar = page.locator('aside.app-sidebar');
  const workspace = page.locator('.app-workspace-content');
  await sidebar.getByText('Formular Members', { exact: true }).click();
  await expect(workspace.locator('input[value="Müller"]').first()).toBeVisible();
  await sidebar.getByText('Bericht Dues', { exact: true }).click();
  await expect(workspace).toContainText('4200');
  expect(errors).toEqual([]);
});
