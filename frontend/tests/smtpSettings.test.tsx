// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { SmtpSettings } from '../components/settings/SmtpSettings';
import { invokeIpc } from '../services/tauriIpc';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../services/tauriIpc', () => ({ isTauriRuntime: () => true, invokeIpc: vi.fn() }));
vi.mock('../stores/useConfigStore', () => ({ getApiUrl: vi.fn() }));
vi.mock('../stores/useAuthStore', () => ({ getAuthHeaders: vi.fn() }));
vi.mock('../stores/useUIStore', () => ({ useUIStore: () => ({ addToast: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(['SMTP abgelehnt', new Error('SMTP abgelehnt')])('shows the original IPC error without retrying (%s)', async failure => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', vi.fn());
  const container = document.createElement('div');
  const root = createRoot(container);
  const ipc = vi.mocked(invokeIpc);
  ipc.mockResolvedValueOnce(JSON.stringify({
    enabled: true, host: 'smtp.example.invalid', port: 587, secure: false,
    from: 'test@example.invalid', user: 'test', pass: '',
  })).mockRejectedValue(failure);
  try {
    await act(async () => { root.render(<SmtpSettings />); });
    expect(ipc).toHaveBeenCalledWith('load_secure_secret', { key: 'smtp_config' });
    ipc.mockClear();
    const testButton = Array.from(container.querySelectorAll('button'))
      .find(button => button.textContent?.includes('ftp_deploy.test_conn'))!;
    await act(async () => { testButton.click(); });
    expect(ipc).toHaveBeenCalledTimes(1);
    expect(ipc).toHaveBeenCalledWith('send_local_smtp_email', {
      request: expect.objectContaining({ text: expect.any(String), to: 'test@example.invalid' }),
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(container.textContent).toContain('SMTP abgelehnt');
    expect(testButton.disabled).toBe(false);
  } finally {
    act(() => root.unmount());
  }
});
