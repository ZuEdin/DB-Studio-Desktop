import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/');
});

test('File options display English provider, add-in and shortcut labels', async ({ page }) => {
  await page.getByText('Options', { exact: true }).click();
  await expect(page.getByText('External template and schema providers')).toBeVisible();
  await expect(page.getByText('Audit log and change tracker')).toBeVisible();
  await expect(page.getByText('Ctrl + S', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Vorlagen|Strg|Datenbank|Abhängigkeiten/);
});

test('Database creation, deletion and rename dialogs use English', async ({ page }) => {
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await expect(page.getByPlaceholder('e.g. CustomerManagement')).toHaveValue('Database1');
  await expect(page.getByText('Initial database structure', { exact: true })).toBeVisible();
  await expect(page.getByText('API and security options', { exact: true })).toBeVisible();
  await page.getByPlaceholder('e.g. CustomerManagement').fill('Language test');
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();
  await expect(page.locator('header.app-header')).toContainText('Language test');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const menu = page.getByTitle('Options', { exact: true });
  await menu.click();
  await menu.locator('..').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Delete database', { exact: true })).toBeVisible();
  await expect(page.getByText('Permanently delete this database from local storage?')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await menu.click();
  await menu.locator('..').getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.getByText('Rename database', { exact: true })).toBeVisible();
  await expect(page.getByText('New name', { exact: true })).toBeVisible();
});

test('The keyboard shortcut opens the translated table dialog', async ({ page }) => {
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();
  await expect(page.locator('header.app-header')).toContainText('Database1');
  await page.keyboard.press('Alt+n');
  const heading = page.getByRole('heading', { name: 'Create a new table' });
  await expect(heading).toBeVisible();
  await expect(heading.locator('..').getByRole('textbox')).toHaveValue('NewTable');
});
