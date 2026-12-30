import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/');
});

test('File options display English provider, add-in and shortcut labels', async ({ page }) => {
  await page.getByText('Options', { exact: true }).click();
  await expect(page.getByText('General & Security').first()).toBeVisible();
  await expect(page.getByText('Ctrl + S', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Vorlagen|Strg|Datenbank|Abhängigkeiten|Allgemein & Sicherheit/);
  await page.getByRole('button', { name: /Add-Ins & Plugins/i }).click();
  await expect(page.getByText('Audit log and change tracker')).toBeVisible();
  await expect(page.getByText('Schema and database inspector')).toBeVisible();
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

test('The title bar translates the save status and its tooltip on language changes', async ({ page }) => {
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();
  const header = page.locator('header.app-header');
  const language = header.getByRole('combobox');
  await expect(header.getByTitle('All changes saved')).toHaveText('Saved');
  await page.evaluate(async () => {
    const { useUIStore } = await import('/stores/useUIStore.ts');
    useUIStore.getState().setIsDirty(true);
  });
  await expect(header.getByTitle('Unsaved changes (Ctrl+S)')).toHaveText('Unsaved · Ctrl+S');
  await language.selectOption('de');
  await expect(header.getByTitle('Änderungen noch nicht gespeichert (Strg+S)')).toHaveText('Ungespeichert · Strg+S');
  await page.keyboard.press('Control+s');
  await expect(header.getByTitle('Alle Änderungen gespeichert')).toHaveText('Gespeichert');
  await language.selectOption('fr');
  await expect(header.getByTitle('Toutes les modifications sont enregistrées')).toHaveText('Enregistré');
});

test('About displays the English license and links to the notice inventory', async ({ page }) => {
  await page.getByText('About DB Studio', { exact: true }).click();
  await page.getByRole('button', { name: 'License & attribution' }).click();
  await expect(page.getByRole('heading', { name: '5.1 Direct dependencies' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Apache License 2.0', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy LICENSE.txt', exact: true })).toBeVisible();
  await expect(page.locator('pre').filter({ hasText: 'Version 2.0, January 2004' })).toContainText('END OF TERMS AND CONDITIONS');
  await expect(page.getByRole('link', { name: 'NOTICE.txt', exact: true })).toHaveAttribute('download', 'NOTICE.txt');
  const [license] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save LICENSE.txt', exact: true }).click(),
  ]);
  expect(license.suggestedFilename()).toBe('LICENSE.txt');
  expect(await readFile(await license.path())).toEqual(await readFile('LICENSE.txt'));
  const notices = page.getByRole('link', { name: 'Download third-party notices' });
  const response = await page.request.get(new URL((await notices.getAttribute('href'))!, page.url()).href);
  expect(response.ok()).toBe(true);
  expect(await response.text()).toContain('npm frontend / react@18.3.1');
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
