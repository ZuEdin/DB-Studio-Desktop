import React, { useEffect, useRef, useState } from 'react';
import { checkBackendHealth, type HealthResult } from '../utils/backendHealth';

interface Props {
  baseUrl: string | null;
  onAppendLog?: (log: string) => void;
}

// Remount on target changes so a previous server's result can never be reused.
export function BackendHealthCheck(props: Props) {
  return <HealthProbe key={props.baseUrl} {...props} />;
}

function HealthProbe({ baseUrl, onAppendLog }: Props) {
  const [result, setResult] = useState<HealthResult | null>(null);
  const [running, setRunning] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const run = async () => {
    if (!baseUrl || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    setResult(null);
    const next = await checkBackendHealth(baseUrl, controller.signal);
    if (controller.signal.aborted) return;
    active.current = null;
    setRunning(false);
    setResult(next);
    onAppendLog?.(`[Health] ${next.ok ? 'OK' : 'Fehler'} · ${next.message} (${next.ms} ms)`);
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-950 p-4 text-xs text-slate-300">
      <h3 className="font-bold text-white">Backend Health Check</h3>
      <p className="break-all">{baseUrl ? `GET ${baseUrl.replace(/\/+$/, '')}/api/health` : 'Kein aktiver Server'}</p>
      <p>Prüft ausschließlich HTTP 200 und den JSON-Wert status = ok.</p>
      <button type="button" disabled={!baseUrl || running} onClick={run}
        className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-50">
        {running ? 'Prüfe …' : 'Server prüfen'}
      </button>
      <div role="status" className={result?.ok ? 'text-emerald-400' : 'text-rose-400'}>
        {result && `${result.ok ? 'Bestanden' : 'Fehlgeschlagen'} · ${result.message} (${result.ms} ms)`}
      </div>
    </section>
  );
}
