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

test('Gespeicherte Tabellenerstellung mit Vorschau, Bestätigung und Moduswechsel', async ({ page }) => {
  const ribbon = page.locator('nav.app-ribbon');
  await ribbon.getByText('Aktionsabfragen', { exact: true }).click();
  await ribbon.getByText('Tabellenerstellungsabfrage', { exact: true }).click();
  await page.getByLabel('Als wiederverwendbare Abfrage speichern').check();
  await page.getByLabel('Abfragename', { exact: true }).fill('Monatskopie');
  await page.locator('input[value^="TabellenExport_"]').fill('Monatsdaten');
  const save = async () => {
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await page.getByRole('button', { name: 'Abfrage Speichern', exact: true }).click();
  };
  await save();
  const sidebar = page.locator('aside.app-sidebar');
  await expect(sidebar).toContainText('Monatskopie');
  await expect(sidebar).not.toContainText('Monatsdaten');
  const preview = page.getByRole('button', { name: 'Vorschau erstellen', exact: true });
  const run = page.getByRole('button', { name: 'Abfrage ausführen', exact: true });
  await expect(run).toBeDisabled();
  await preview.click();
  await expect(page.getByRole('cell', { name: 'Beispieldatensatz 2' })).toBeVisible();
  await run.click();
  await page.getByRole('button', { name: 'Jetzt ausführen', exact: true }).click();
  await expect(sidebar).toContainText('Monatsdaten');
  await page.getByRole('button', { name: 'Zieltabelle öffnen' }).click();
  await sidebar.getByText('Monatskopie', { exact: true }).click();
  await preview.click();
  await expect(page.getByText('Bisher 2 · Quelle 2 · Danach 2 Datensätze')).toBeVisible();
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).last().click();
  await page.getByLabel('Bei bestehendem Ziel').selectOption('create');
  await save();
  await preview.click();
  await expect(page.getByRole('alert')).toHaveText('Die Zieltabelle existiert bereits.');
  await expect(run).toBeDisabled();
  await page.getByRole('button', { name: 'Bearbeiten', exact: true }).last().click();
  await page.getByLabel('Bei bestehendem Ziel').selectOption('replace');
  await page.getByLabel('Direktausführung nach Bestätigung erlauben').check();
  await save();
  await run.click();
  await page.getByRole('button', { name: 'Abbrechen', exact: true }).last().click();
  await expect(page.getByText('Monatsdaten enthält jetzt 2 Datensätze.')).toHaveCount(0);
  await run.click();
  await expect(page.getByRole('button', { name: 'Ohne Sicherung ausführen' })).toBeVisible();
  await page.getByRole('button', { name: 'Sichern und ausführen', exact: true }).click();
  await expect(page.getByText('Monatsdaten enthält jetzt 2 Datensätze.')).toBeVisible();
  const backups = page.locator('details').filter({ hasText: 'Lokale Sicherungen (' });
  await backups.locator('summary').click();
  await backups.getByRole('button', { name: 'Wiederherstellen' }).click();
  await page.locator('.app-modal-layer').getByRole('button', { name: 'Wiederherstellen', exact: true }).click();
  const history = page.locator('details').filter({ hasText: 'Verlauf (' });
  await history.locator('summary').click();
  await expect(history).toContainText('Wiederhergestellt');
  await backups.getByRole('button', { name: 'Sicherung löschen' }).click();
  await page.locator('.app-modal-layer').getByRole('button', { name: 'Sicherung löschen', exact: true }).click();
  await expect(backups).toHaveCount(0);
  await expect(history).toContainText('Abgebrochen');
  await expect(history).toContainText('Blockiert');
  await expect(history).toContainText('Einstellungen geändert');
  await expect(history).toContainText('2 → 2 Datensätze');
});

test('Rollen für die gespeicherte Tabellenerstellung und Benutzerwechsel', async ({ page }) => {
  // Use isolated Vite fixtures instead of real login credentials or a live project.
  await page.evaluate(async () => {
    const path = '/stores/useProjectStore.ts';
    const { useProjectStore } = await import(path);
    const store = useProjectStore.getState();
    store.setTables([...store.tables, { id: 'sys_roles', name: 'sys_roles', fields: [],
      data: [{ Id: 1, Name: 'Administrator' }, { Id: 2, Name: 'Manager' }] }]);
  });
  const signIn = (role: 'manager' | 'admin' | 'user') => page.evaluate(async role => {
    const path = '/stores/useAuthStore.ts';
    const { useAuthStore } = await import(path);
    useAuthStore.setState({ user: { id: role, name: role, email: '', isAuthenticated: true, role, roles: [role] } });
  }, role);
  await signIn('admin');
  const ribbon = page.locator('nav.app-ribbon');
  await ribbon.getByText('Aktionsabfragen', { exact: true }).click();
  await ribbon.getByText('Tabellenerstellungsabfrage', { exact: true }).click();
  await page.getByLabel('Als wiederverwendbare Abfrage speichern').check();
  await page.getByLabel('Abfragename', { exact: true }).fill('Rollenprüfung');
  await page.locator('input[value^="TabellenExport_"]').fill('Rollenziel');
  const overwrite = page.getByLabel('Manager · Ersetzen / neu erstellen');
  await expect(overwrite).toBeDisabled();
  await page.getByLabel('Manager · Abfrage ausführen').check();
  await expect(overwrite).toBeEnabled();
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await page.getByRole('button', { name: 'Abfrage Speichern', exact: true }).click();
  const preview = page.getByRole('button', { name: 'Vorschau erstellen', exact: true });
  await expect(preview).toBeVisible();
  await signIn('manager');
  await expect(page.getByRole('button', { name: 'Bearbeiten', exact: true })).toHaveCount(0);
  await preview.click();
  await page.getByRole('button', { name: 'Abfrage ausführen', exact: true }).click();
  await signIn('user');
  await page.getByRole('button', { name: 'Jetzt ausführen', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Keine Berechtigung');
  await expect(page.locator('aside.app-sidebar')).not.toContainText('Rollenziel');
  await signIn('manager');
  await preview.click();
  await page.getByRole('button', { name: 'Abfrage ausführen', exact: true }).click();
  await page.getByRole('button', { name: 'Jetzt ausführen', exact: true }).click();
  await expect(page.locator('aside.app-sidebar')).toContainText('Rollenziel');
  await expect(preview).toHaveCount(0);
  await signIn('admin');
  await expect(preview).toBeVisible();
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
