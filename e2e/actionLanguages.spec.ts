import { test, expect } from '@playwright/test';

test('English make-table wizard, confirmation, history and validation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/');
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await page.getByPlaceholder('e.g. CustomerManagement').fill('Language test');
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();
  const ribbon = page.locator('nav.app-ribbon');
  await ribbon.getByRole('button', { name: 'Create', exact: true }).click();
  await ribbon.getByText('Action Queries', { exact: true }).click();
  await ribbon.getByText('Make-table query', { exact: true }).click();
  await page.getByLabel('Save as a reusable query').check();
  await page.getByLabel('Query name', { exact: true }).fill('Archive');
  await page.getByLabel('If the target exists').selectOption('create');
  await page.locator('input[value^="TableExport_"]').fill('Monthly');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Save Query', exact: true }).click();
  const preview = page.getByRole('button', { name: 'Preview', exact: true });
  await preview.click();
  await expect(page.getByText('First 20 target rows')).toBeVisible();
  await page.getByRole('button', { name: 'Run query', exact: true }).click();
  await page.getByRole('button', { name: 'Run now', exact: true }).click();
  await expect(page.getByText('Monthly now contains 2 rows.')).toBeVisible();
  await preview.click();
  await expect(page.getByRole('alert')).toHaveText('The target table already exists.');
  await page.locator('summary').filter({ hasText: 'History (' }).click();
  await expect(page.locator('details').filter({ hasText: 'History (' })).toContainText('Blocked');
});
