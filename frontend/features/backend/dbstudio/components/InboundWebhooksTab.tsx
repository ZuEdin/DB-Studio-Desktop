import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Check, Copy, Radio, RefreshCw, Send, Terminal } from 'lucide-react';
import {
  computeClientHmacSha256,
  fetchWebhookQueue,
} from '../../../webhooks/services/webhookIngestionEngine';
import {
  INBOUND_CHANNEL_CONFIGS,
  InboundChannelKey,
} from './inboundWebhookChannels';

interface InboundWebhooksTabProps {
  remoteServerUrl: string;
  showMessage: (title: string, message: string, type: 'info' | 'warning' | 'error' | 'success') => void;
}

export interface InboundEventItem {
  id: string;
  channel: string;
  provider: string;
  timestamp: string;
  status: string;
  payload: any;
}

export const InboundWebhooksTab: React.FC<InboundWebhooksTabProps> = ({
  remoteServerUrl,
  showMessage,
}) => {
  const { t } = useTranslation();
  const [selectedChannel, setSelectedChannel] = useState<InboundChannelKey>('stripe');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testPayload, setTestPayload] = useState<string>(() =>
    JSON.stringify(INBOUND_CHANNEL_CONFIGS.stripe.samplePayload, null, 2)
  );
  const [events, setEvents] = useState<InboundEventItem[]>([]);

  const loadQueue = async () => {
    const queue = await fetchWebhookQueue();
    setEvents(
      queue.map((ev: any) => ({
        id: ev.id,
        channel: ev.hookId || ev.provider || 'custom',
        provider: ev.provider || ev.endpointName || 'Webhook',
        timestamp: ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : '-',
        status: ev.status || 'QUEUED',
        payload: ev.payload || {},
      }))
    );
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  const currentCfg = INBOUND_CHANNEL_CONFIGS[selectedChannel];
  const baseUrl = remoteServerUrl.endsWith('/') ? remoteServerUrl.slice(0, -1) : remoteServerUrl;
  const fullEndpointUrl = `${baseUrl}${currentCfg.endpoint}`;

  const handleSelectChannel = (ch: InboundChannelKey) => {
    setSelectedChannel(ch);
    setTestPayload(JSON.stringify(INBOUND_CHANNEL_CONFIGS[ch].samplePayload, null, 2));
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedUrl(key);
    setTimeout(() => setCopiedUrl(null), 2000);
    showMessage(t('backend.common.copied'), 'In die Zwischenablage kopiert.', 'success');
  };

  const handleSendTestWebhook = async () => {
    setIsSendingTest(true);
    let parsed: any = {};
    try {
      parsed = JSON.parse(testPayload);
    } catch {
      showMessage('JSON Syntaxfehler', 'Bitte geben Sie ein gültiges JSON-Format ein.', 'error');
      setIsSendingTest(false);
      return;
    }

    try {
      const bodyStr = JSON.stringify(parsed);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (currentCfg.defaultSecret) {
        const sig = await computeClientHmacSha256(currentCfg.defaultSecret, bodyStr);
        headers[currentCfg.headerName] =
          currentCfg.headerName === 'X-Hub-Signature-256' ? `sha256=${sig}` : sig;
      }

      const res = await fetch(fullEndpointUrl, {
        method: 'POST',
        headers,
        body: bodyStr,
      });
      const resData = await res.json().catch(() => ({}));

      if (res.ok) {
        showMessage(
          'Webhook Ingestion Erfolgreich',
          `Ereignis von ${currentCfg.provider} wurde signiert über ${currentCfg.endpoint} in die Queue eingereiht.`,
          'success'
        );
      } else {
        showMessage(
          `Webhook abgelehnt (${res.status})`,
          resData?.error || 'Signatur- oder JSON-Schema-Validierung fehlgeschlagen.',
          'error'
        );
      }
      await loadQueue();
    } catch (err: any) {
      showMessage('Verbindungsfehler', err?.message || 'Inbound-Endpunkt nicht erreichbar.', 'error');
    } finally {
      setIsSendingTest(false);
    }
  };

  const curlCommand = `curl -X POST "${fullEndpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "X-Webhook-Secret: ${currentCfg.defaultSecret || '<OPTIONAL_SECRET>'}" \\
  -d '${testPayload.replace(/\n/g, '').replace(/\s\s+/g, ' ')}'`;

  return (
    <div id="inbound_webhooks_tab_container" className="space-y-6 max-w-7xl mx-auto">
      <div className="bg-slate-800/60 rounded-2xl p-6 border border-slate-700/80 shadow-xl space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-700/60 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Radio className="text-emerald-400" size={20} />
              <h2 className="text-base font-bold text-white">{t('backend.dbstudio.webhooksTitle')}</h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {t('backend.dbstudio.webhooksSubtitle')}
            </p>
          </div>
          <button
            onClick={() => void loadQueue()}
            className="flex items-center gap-2 bg-slate-950 hover:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 text-xs text-slate-300 font-bold"
          >
            <RefreshCw size={12} />
            <span>{t('backend.dbstudio.refreshQueue')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {(['stripe', 'github', 'iot', 'n8n', 'custom'] as const).map((ch) => {
            const cfg = INBOUND_CHANNEL_CONFIGS[ch];
            const Icon = cfg.icon;
            const isSelected = selectedChannel === ch;
            return (
              <button
                key={ch}
                onClick={() => handleSelectChannel(ch)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-slate-900 border-indigo-500 ring-1 ring-indigo-500'
                    : 'bg-slate-950/60 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className={`p-2 rounded-lg ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                    <Icon size={16} />
                  </div>
                  <span className="text-[10px] font-mono uppercase text-slate-500 font-bold">{cfg.provider}</span>
                </div>
                <div>
                  <div className="text-xs font-bold text-white">{cfg.name.split(' ')[0]}</div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">{cfg.endpoint}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-300">{t('backend.dbstudio.dedicatedEndpoint')}</span>
                <button
                  onClick={() => handleCopy(fullEndpointUrl, 'url')}
                  className="flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer font-mono font-bold"
                >
                  {copiedUrl === 'url' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  <span>{copiedUrl === 'url' ? t('backend.common.copied') : t('backend.dbstudio.copyUrl')}</span>
                </button>
              </div>
              <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-emerald-400 break-all select-all">
                {fullEndpointUrl}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Test-Payload (JSON):</label>
                <button
                  onClick={() => setTestPayload(JSON.stringify(currentCfg.samplePayload, null, 2))}
                  className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer font-mono"
                >
                  {t('backendButtons.reset')}
                </button>
              </div>
              <textarea
                rows={7}
                value={testPayload}
                onChange={(e) => setTestPayload(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 font-mono text-xs p-3 rounded-xl border border-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleSendTestWebhook}
                disabled={isSendingTest}
                className="flex-1 py-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send size={14} className={isSendingTest ? 'animate-spin' : ''} />
                <span>{t('backendButtons.sendSigned', { endpoint: currentCfg.endpoint })}</span>
              </button>
              <button
                onClick={() => handleCopy(curlCommand, 'curl')}
                className="px-4 py-3 rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedUrl === 'curl' ? <Check size={14} className="text-emerald-400" /> : <Terminal size={14} />}
                <span>{t('backendButtons.curl')}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-950 rounded-xl border border-slate-800 p-4 font-mono text-xs flex flex-col min-h-[350px]">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800 text-slate-400">
              <div className="flex items-center gap-2">
                <Activity size={14} className="text-emerald-400" />
                <span className="font-bold text-slate-200">{t('backend.dbstudio.serverEventQueue')}</span>
              </div>
              <span className="text-[11px] bg-slate-900 px-2 py-0.5 rounded text-slate-400">{events.length} Events</span>
            </div>

            <div className="p-2 overflow-y-auto flex-1 space-y-3 max-h-[340px] mt-2">
              {events.length === 0 ? (
                <div className="text-center text-slate-500 py-8">{t('backend.dbstudio.noQueueEvents')}</div>
              ) : (
                events.map((ev, i) => (
                  <div key={`${ev.id}_${i}`} className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 space-y-1.5">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="font-bold text-indigo-300 uppercase">{ev.provider}</span>
                      <span className="text-slate-500">{ev.timestamp}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded font-bold border border-emerald-500/20">
                        {ev.status}
                      </span>
                      <span className="text-slate-400 truncate">ID: {ev.id}</span>
                    </div>
                    <div className="bg-slate-950 p-2 rounded-lg border border-slate-900 text-[11px] text-slate-300 overflow-x-auto max-h-24">
                      <pre><code>{JSON.stringify(ev.payload, null, 2)}</code></pre>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
