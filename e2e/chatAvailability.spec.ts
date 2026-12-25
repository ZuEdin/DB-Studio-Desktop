import { expect, test } from '@playwright/test';

test('tickets remain available when project chat is disabled', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/api/chat/messages', route => {
    requests.push(route.request().method());
    return route.fulfill({ json: [] });
  });
  await page.route('**/api/team/members', route => route.fulfill({ json: [] }));
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/');
  await page.getByRole('button', { name: /Blank Database/i }).click();
  await page.getByRole('button', { name: 'Create Database', exact: true }).click();
  const header = page.locator('header.app-header');
  await expect(header).toContainText('Database1');
  await page.evaluate(async () => {
    const { useAuthStore } = await import('/stores/useAuthStore.ts');
    useAuthStore.setState({
      user: { id: 'tester', name: 'Tester', email: 'tester@example.com', isAuthenticated: true, roles: [] },
    });
  });
  const panel = page.locator('.app-chat-panel');
  const tickets = header.getByTitle('Tickets', { exact: true });
  await tickets.click();
  await expect(panel.getByText('Tickets', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('Chat', { exact: true })).toHaveCount(0);
  expect(requests).toEqual([]);

  const setChat = (enabled: boolean) => page.evaluate(async enabled => {
    const { useProjectStore } = await import('/stores/useProjectStore.ts');
    const { backendConfig } = useProjectStore.getState();
    useProjectStore.setState({
      backendConfig: {
        ...backendConfig,
        integrations: { collaboration: { provider: enabled ? 'signalr' : 'none', serverUrl: 'https://example.com' } },
      },
    });
  }, enabled);

  await setChat(true);
  await expect(header).toContainText('Chat & Tickets');
  await expect(panel.getByText('Chat', { exact: true })).toBeVisible();
  await setChat(false);
  await expect(tickets).toBeVisible();
  await expect(panel.getByText('Chat', { exact: true })).toHaveCount(0);
});
