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

  // Exercise the real report renderer, replacing only the native dialog and disk write.
  await page.evaluate(() => {
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        async invoke(command: string, args: { bytes: number[]; filePath: string }) {
          if (command === 'plugin:dialog|save') return 'Dues.pdf';
          if (command === 'save_native_file_bytes') {
            const pdf = new TextDecoder().decode(new Uint8Array(args.bytes));
            document.body.dataset.savedReport = JSON.stringify({
              path: args.filePath, pdf: pdf.startsWith('%PDF-'), hasDues: pdf.includes('4200'),
            });
            return args.filePath;
          }
          throw new Error('Unexpected IPC call: ' + command);
        },
      },
    });
  });
  await workspace.getByRole('button', { name: 'PDF', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-saved-report',
    JSON.stringify({ path: 'Dues.pdf', pdf: true, hasDues: true }));
  expect(errors).toEqual([]);
});
