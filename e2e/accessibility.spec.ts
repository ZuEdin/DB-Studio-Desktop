import { expect, test } from '@playwright/test';

test.describe('A5 – WCAG & Accessibility Smoke Audit', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    await page.goto('/');
  });

  test('Backstage and Options expose accessible headings, buttons, and keyboard navigation', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Options', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Options', exact: true }).click();

    // Primary landmark & heading hierarchy
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();

    // Privacy toggle must be keyboard-accessible checkbox
    const privacyCheckbox = page.getByRole('checkbox').first();
    await expect(privacyCheckbox).toBeVisible();
    await privacyCheckbox.focus();
    await expect(privacyCheckbox).toBeFocused();
    await page.keyboard.press('Space');
    await expect(privacyCheckbox).toBeChecked();
  });

  test('Workspace exposes semantic landmarks (banner, navigation, complementary) and labeled controls', async ({ page }) => {
    await page.getByRole('button', { name: /Blank Database/i }).click();
    await page.getByRole('button', { name: 'Create Database', exact: true }).click();

    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('navigation')).toBeVisible();
    await expect(page.getByRole('complementary')).toBeVisible();

    // Every visible icon-only button in header must have an accessible name (title / aria-label / text)
    const unlabeledHeaderButtons = await page.locator('header.app-header button').evaluateAll((buttons) =>
      buttons
        .filter((btn) => {
          const text = (btn.textContent || '').trim();
          const title = (btn.getAttribute('title') || '').trim();
          const aria = (btn.getAttribute('aria-label') || '').trim();
          return !text && !title && !aria;
        })
        .map((btn) => btn.outerHTML)
    );
    expect(unlabeledHeaderButtons).toEqual([]);
  });
});
