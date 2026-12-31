export interface HealthResult {
  ok: boolean;
  message: string;
  ms: number;
}

export async function checkBackendHealth(baseUrl: string, signal: AbortSignal): Promise<HealthResult> {
  const started = performance.now();
  const result = (ok: boolean, message: string) => ({
    ok, message, ms: Math.round(performance.now() - started),
  });
  try {
    const url = new URL(baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.search || url.hash) {
      return result(false, 'Ungültige Server-URL');
    }
    url.pathname = url.pathname.replace(/\/+$/, '') + '/api/health';
    const response = await fetch(url, {
      cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    if (response.status !== 200) return result(false, `HTTP ${response.status}`);
    const data = await response.json();
    return data?.status === 'ok'
      ? result(true, 'HTTP 200 · status = ok')
      : result(false, 'HTTP 200 · status = ok fehlt');
  } catch (error) {
    return result(false, error instanceof Error ? error.message : 'Anfrage fehlgeschlagen');
  }
}
