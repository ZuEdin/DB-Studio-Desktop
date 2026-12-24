import { test, expect } from '@playwright/test';

test('English template search, external data and local runner', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/');
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await page.getByPlaceholder('e.g. CustomerManagement').fill('Catalog test');
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();

  const ribbon = page.locator('nav.app-ribbon');
  const tab = (name: string) => ribbon.getByRole('button', { name, exact: true }).click();
  await tab('Create');
  await page.getByTitle('Show sample tables and templates').click();
  await page.getByPlaceholder('Filter templates or fields...').fill('invoices');
  await expect(ribbon.getByText('Invoices', { exact: true })).toBeVisible();
  await page.locator('header.app-header').click();
  await tab('External Data');
  await expect(ribbon.getByText('Construction site offline sync')).toBeVisible();
  await tab('Deploy & Generator');
  await page.getByTitle('Show Run Locally options').click();
  await expect(page.getByText('Run on local PC', { exact: true })).toBeVisible();
  await page.locator('header.app-header').click();
  await tab('Create');
  await ribbon.getByText('DACH Templates Hub').click();
  await page.getByPlaceholder('Search templates...').fill('erasure');
  await expect(page.getByText('GDPR access report and erasure log').first()).toBeVisible();
});
