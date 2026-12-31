// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ApiPlaygroundTab } from '../features/backend/dbstudio/components/ApiPlaygroundTab';
import { AiSwarmDashboard } from '../features/ai/AiSwarmDashboard';
import { BackendHealthCheck } from '../features/backend/dbstudio/components/BackendHealthCheck';

it('clears stale success on failure, target change and shutdown', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const request = vi.fn().mockResolvedValueOnce(Response.json({ status: 'ok' }))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json({ status: 'ok' }));
  vi.stubGlobal('fetch', request);
  const view = document.createElement('div');
  const root = createRoot(view);
  const render = (baseUrl: string | null) => act(() => root.render(<BackendHealthCheck baseUrl={baseUrl} />));
  const run = () => act(async () => { view.querySelector('button')!.click(); });
  try {
    render('http://localhost:5000');
    await run();
    expect(view.textContent).toContain('Bestanden');
    await run();
    expect(view.textContent).toContain('offline');
    expect(view.textContent).not.toContain('Bestanden');
    await run();
    expect(view.textContent).toContain('Bestanden');
    render('http://localhost:5001');
    expect(view.textContent).not.toContain('Bestanden');
    render(null);
    expect(view.querySelector('button')!.disabled).toBe(true);
    expect(request).toHaveBeenCalledTimes(3);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('shows actual playground errors and labels the AI demo', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const request = vi.fn().mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
    .mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch', request);
  const view = document.createElement('div');
  const root = createRoot(view);
  const noop = () => {};
  try {
    act(() => root.render(<ApiPlaygroundTab
      tables={[]} selectedTables={{}} apiSpecTab="playground" setApiSpecTab={noop}
      playgroundTable="AD_WhoAmI" setPlaygroundTable={noop}
      playgroundMethod="GET" setPlaygroundMethod={noop}
      playgroundPayload="" setPlaygroundPayload={noop} isExecutingApiReq={false}
      playgroundResponse={null} remoteServerUrl="http://localhost:5000" showMessage={noop}
    />));
    const send = Array.from(view.querySelectorAll('button')).find(b => b.textContent?.includes('sendRequest'))!;
    await act(async () => send.click());
    expect(request.mock.calls[0][0].pathname).toBe('/api/ad/whoami');
    expect(view.textContent).toContain('503');
    expect(view.textContent).toContain('unavailable');
    await act(async () => send.click());
    expect(view.textContent).toContain('offline');
    expect(view.textContent).not.toContain('503');
    act(() => root.render(<AiSwarmDashboard />));
    expect(view.querySelector('h1')?.textContent).toContain('DEMO');
    expect(request).toHaveBeenCalledTimes(2);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
