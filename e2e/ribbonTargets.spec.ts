import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'de'));
  await page.goto('/');
  await page.getByRole('button', { name: /Leere Datenbank/i }).click();
  await page.getByPlaceholder('z. B. Kundenverwaltung').fill('Menütest');
  await page.getByRole('button', { name: 'Datenbank erstellen', exact: true }).click();
  await expect(page.locator('aside.app-sidebar')).toContainText(/Tabelle1/i);
  await page.locator('nav.app-ribbon').getByRole('button', { name: 'Erstellen', exact: true }).click();
});

test('Tabellenerstellungsabfrage erstellt eine Kopie', async ({ page }) => {
  const ribbon = page.locator('nav.app-ribbon');
  await ribbon.getByText('Aktionsabfragen', { exact: true }).click();
  await ribbon.getByText('Tabellenerstellungsabfrage', { exact: true }).click();
  await page.locator('input[value^="TabellenExport_"]').fill('Testkopie');
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await page.getByRole('button', { name: /Tabelle Erstellen \(SELECT INTO\)/ }).click();
  await expect(page.locator('aside.app-sidebar')).toContainText(/Testkopie/i);
  await ribbon.getByRole('button', { name: 'Erstellen', exact: true }).click();
  await ribbon.getByText('Aktionsabfragen', { exact: true }).click();
  await ribbon.getByText('Anfügeabfrage', { exact: true }).click();
  await page.locator('select').filter({ hasText: 'Tabelle1' }).first().selectOption({ label: 'Tabelle1' });
  await page.locator('select').filter({ hasText: /Testkopie/i }).last().selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await page.getByRole('button', { name: 'Abfrage Speichern', exact: true }).click();
  await page.getByRole('button', { name: /Testlauf ausführen/ }).click();
  await page.getByRole('button', { name: 'Änderungen jetzt anwenden' }).click();
  await expect(page.getByText(/Erfolgreich ausgeführt: 2 Datensätze/)).toBeVisible();
});

test('Diagramm anlegen und speichern', async ({ page }) => {
  await page.locator('nav.app-ribbon').getByText('Diagramm', { exact: true }).click();
  await page.locator('input[value="Diagramm"]').fill('Umsatztest');
  await page.keyboard.press('Control+s');
  await expect(page.locator('aside.app-sidebar')).toContainText('Umsatztest');
});

for (const action of ['Aktualisierungsabfrage', 'Löschabfrage']) {
  test(action + ' prüft den Filter vor der Übernahme', async ({ page }) => {
    const ribbon = page.locator('nav.app-ribbon');
    await ribbon.getByText('Aktionsabfragen', { exact: true }).click();
    await ribbon.getByText(action, { exact: true }).click();
    await page.locator('select').filter({ hasText: 'Tabelle1 (2 Zeilen)' }).first().selectOption({ index: 1 });
    if (action === 'Aktualisierungsabfrage') {
      await page.getByRole('row').filter({ hasText: 'Feld1' }).locator('input').fill('Geändert');
    }
    const save = page.getByRole('button', { name: 'Abfrage Speichern', exact: true });
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Kriterium hinzufügen' }).click();
    await expect(save).toBeDisabled();
    await page.getByPlaceholder('Wert', { exact: true }).fill('1');
    await save.click();
    const commit = page.getByRole('button', { name: 'Änderungen jetzt anwenden' });
    await expect(commit).toBeDisabled();
    await page.getByRole('button', { name: /Testlauf ausführen/ }).click();
    await expect(page.getByText(/Dry-Run erfolgreich: 1 Datensätze/)).toBeVisible();
    await commit.click();
    await expect(page.getByText(/Erfolgreich ausgeführt: 1 Datensätze/)).toBeVisible();
    await expect(commit).toBeDisabled();
  });
}

test('Debug-Konsole ein- und ausblenden', async ({ page }) => {
  const ribbon = page.locator('nav.app-ribbon');
  await ribbon.getByText('Workflow', { exact: true }).click();
  await ribbon.getByText('Workflow-Entwurf', { exact: true }).click();
  const toggle = ribbon.getByText('Debug-Konsole', { exact: true });
  const log = page.getByText('Workflow Ausführungs-Historie & Run-Logs');
  await expect(page.locator('.react-flow')).toBeVisible();
  await toggle.click();
  await expect(log).toBeVisible();
  await toggle.click();
  await expect(log).toBeHidden();
});
