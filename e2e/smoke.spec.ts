import { test, expect } from '@playwright/test';
import fs from 'fs';

test.describe('DB Studio Pro Smoke E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('i18nextLng', 'de');
    });
  });

  test('Datenbanknamen bis außerhalb des Dialogs markieren', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Leere Datenbank/i }).click();
    const name = page.getByPlaceholder('z. B. Kundenverwaltung');
    await name.fill('Kunden');
    await name.hover();
    const box = (await name.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.down();
    await page.mouse.move(5, y, { steps: 12 });
    await page.mouse.up();

    await expect(name).toBeFocused();
    await page.keyboard.type('Projekte');
    await expect(name).toHaveValue('Projekte');

    await page.mouse.click(5, y);
    await expect(name).toBeHidden();
  });

  test('Projekt anlegen -> Tabelle erstellen -> Query ausführen -> Export', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    // 1. App öffnen (Backstage Startseite)
    await page.goto('/');
    await expect(page.getByRole('button', { name: /Leere Datenbank/i })).toBeVisible();

    // 2. Projekt anlegen
    await page.getByRole('button', { name: /Leere Datenbank/i }).click();
    await expect(page.getByRole('heading', { name: 'Neue Datenbank erstellen' })).toBeVisible();

    const dbNameInput = page.getByPlaceholder('z. B. Kundenverwaltung');
    await dbNameInput.fill('E2E Smoke Projekt');
    await page.getByRole('button', { name: 'Datenbank erstellen', exact: true }).click();

    await expect(page.locator('header.app-header')).toContainText('E2E Smoke Projekt');
    await expect(page.locator('aside.app-sidebar')).toContainText('Tabelle1');

    // 3. Tabelle erstellen
    await page.locator('nav.app-ribbon').getByRole('button', { name: 'Erstellen', exact: true }).click();
    await page.getByTitle('Neue leere Tabelle erstellen').click();
    await expect(page.getByText('Tabellen-Designer')).toBeVisible();

    const tableNameInput = page.locator('div:has(> label:text-is("Tabellenname")) input');
    await tableNameInput.fill('Bauprojekte');
    await page.getByRole('button', { name: 'Feld hinzufügen', exact: true }).click();

    // Tabelle speichern (Ctrl+S) -> erscheint in Sidebar (Clean Code normalisiert zu snake_case)
    await page.keyboard.press('Control+s');
    await expect(page.locator('aside.app-sidebar')).toContainText('bauprojekte');

    // 10 Testdatensätze über Tabellen-Entwurf Ribbon erzeugen und speichern
    await page.getByTitle('Generiert 10 realistische Testdatensätze für die aktuelle Tabelle').click();
    await page.keyboard.press('Control+s');

    // 4. Query erstellen & ausführen
    await page.locator('nav.app-ribbon').getByRole('button', { name: 'Erstellen', exact: true }).click();
    await page.locator('nav.app-ribbon').getByRole('button', { name: 'Abfrageentwurf' }).click();

    const queryCanvas = page.locator('.app-workspace-content div.bg-slate-200').last();
    await expect(queryCanvas).toContainText('Visueller Query Designer');

    // Tabelle "bauprojekte" per Drag & Drop in den Query Canvas ziehen
    const sidebarTableItem = page.locator('aside.app-sidebar').getByText('bauprojekte').first();
    await sidebarTableItem.dragTo(queryCanvas);

    // Sternchen (*) aus dem TableNode ins QBE-Grid ziehen
    const wildcardField = queryCanvas.getByText('*', { exact: true });
    await expect(wildcardField).toBeVisible();
    const gridDropZone = page.getByText('Ziehen Sie Felder aus den obigen Tabellen hierher.');
    await wildcardField.dragTo(gridDropZone);

    // Prüfen, ob Spalten im QBE-Grid angekommen sind, Abfrage speichern & ausführen (QBE zeigt lesbare Caption)
    await expect(page.locator('table').filter({ hasText: 'Feld:' })).toContainText('Bauprojekte');
    await page.keyboard.press('Control+s');
    await expect(page.locator('aside.app-sidebar')).toContainText('NeueAbfrage');

    await page.getByRole('button', { name: 'Ausführen', exact: true }).first().click();

    // QueryResultsView validieren
    await expect(page.getByText('10 Zeilen gesamt')).toBeVisible();
    const resultRows = page.locator('tbody tr');
    await expect(resultRows).toHaveCount(10);

    // 5a. Query-Ergebnis als JSON exportieren
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'JSON', exact: true }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toBe('NeueAbfrage.json');
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).toBeTruthy();
    const exportedRows = JSON.parse(fs.readFileSync(jsonPath!, 'utf-8'));
    expect(Array.isArray(exportedRows)).toBe(true);
    expect(exportedRows).toHaveLength(10);
    expect(exportedRows[0]).toHaveProperty('Feld2');

    // 5b. Gesamtes Projekt als .dbsp Backup exportieren
    const [dbspDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('header.app-header').getByRole('button', { name: /Sicherung erstellen/i }).click(),
    ]);
    expect(dbspDownload.suggestedFilename()).toMatch(/\.dbsp$/);
    const dbspPath = await dbspDownload.path();
    expect(dbspPath).toBeTruthy();
    const exportedProject = JSON.parse(fs.readFileSync(dbspPath!, 'utf-8'));
    expect(exportedProject.name).toBe('E2E Smoke Projekt');
    expect(exportedProject.data.tables.some((t: any) => t.name === 'Bauprojekte')).toBe(true);
    expect(exportedProject.data.queries.some((q: any) => q.name === 'NeueAbfrage')).toBe(true);

    expect(pageErrors).toEqual([]);
  });
});
