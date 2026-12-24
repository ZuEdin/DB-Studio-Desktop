import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Layers,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { Table } from '../../../types/index';
import {
  IngestionLogEntry,
  WebhookEndpoint,
  ackWebhookQueueEvent,
  fetchWebhookQueue,
  getDefaultWebhookEndpoints,
  sendRealWebhookIngest,
} from '../services/webhookIngestionEngine';
import { WebhookSecurityTab } from './WebhookSecurityTab';

interface WebhookIngestionModalProps {
  tables: Table[];
  onClose: () => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const WebhookIngestionModal: React.FC<WebhookIngestionModalProps> = ({
  tables,
  onClose,
  onShowToast,
}) => {
  const { t } = useTranslation();
  const [endpoints] = useState<WebhookEndpoint[]>(() => getDefaultWebhookEndpoints(tables));
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(endpoints[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'simulator' | 'endpoints' | 'logs' | 'security'>('simulator');
  const [rawJson, setRawJson] = useState<string>(() => JSON.stringify(endpoints[0]?.samplePayload || {}, null, 2));
  const [logs, setLogs] = useState<IngestionLogEntry[]>([]);
  const [latestResult, setLatestResult] = useState<IngestionLogEntry | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const selectedEndpoint = endpoints.find((e) => e.id === selectedEndpointId) || endpoints[0];

  const loadQueue = async () => {
    const serverLogs = await fetchWebhookQueue();
    if (serverLogs.length > 0) setLogs(serverLogs);
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  const handleSelectEndpoint = (ep: WebhookEndpoint) => {
    setSelectedEndpointId(ep.id);
    setRawJson(JSON.stringify(ep.samplePayload, null, 2));
    setLatestResult(null);
  };

  const handleRunLiveIngest = async (forceInvalidSignature = false) => {
    setIsSending(true);
    try {
      JSON.parse(rawJson);
      const result = await sendRealWebhookIngest(
        selectedEndpoint,
        rawJson,
        tables,
        forceInvalidSignature ? 'sha256=invalid_signature_test' : undefined
      );
      setLatestResult(result);
      await loadQueue();
      if (result.status === 'QUEUED') {
        onShowToast?.(t('small_mod.webhooks.queued_toast', { id: result.id }), 'success');
      } else if (result.status === 'REJECTED') {
        onShowToast?.(t('small_mod.webhooks.rejected_toast'), 'warning');
      } else {
        onShowToast?.(t('small_mod.webhooks.validation_failed_toast'), 'warning');
      }
    } catch (err: any) {
      onShowToast?.(t('small_mod.webhooks.error_toast', { message: err.message }), 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleAck = async (eventId: string) => {
    if (await ackWebhookQueueEvent(eventId)) {
      await loadQueue();
      onShowToast?.(t('small_mod.webhooks.ack_toast'), 'success');
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    onShowToast?.(t('small_mod.webhooks.copy_toast'), 'success');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Radio size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">{t('small_mod.webhooks.title')}</h3>
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
                  {t('small_mod.webhooks.badge')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('small_mod.webhooks.subtitle')}
              </p>
            </div>
          </div>
          <button title={t('tables.common.close')} onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
            <X size={18} />
          </button>
        </div>

        <div className="flex items-center gap-2 px-6 pt-3 bg-slate-950/80 border-b border-slate-800 text-xs font-semibold">
          {[
            { id: 'simulator', label: t('small_mod.webhooks.tab_simulator'), icon: <Play size={14} />, active: 'text-cyan-400 border-cyan-500' },
            { id: 'endpoints', label: t('small_mod.webhooks.tab_endpoints', { count: endpoints.length }), icon: <Database size={14} />, active: 'text-emerald-400 border-emerald-500' },
            { id: 'logs', label: t('small_mod.webhooks.tab_logs', { count: logs.length }), icon: <Terminal size={14} />, active: 'text-amber-400 border-amber-500' },
            { id: 'security', label: t('small_mod.webhooks.tab_security'), icon: <ShieldCheck size={14} />, active: 'text-indigo-400 border-indigo-500' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-t-2 ${
                activeTab === tab.id ? `bg-slate-900 font-bold ${tab.active}` : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'simulator' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300">{t('small_mod.webhooks.endpoint_label')}</label>
                  <span className="text-[11px] text-cyan-400 font-mono">
                    POST /api/webhooks/ingest/{selectedEndpoint?.id}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {endpoints.map((ep) => (
                    <button
                      key={ep.id}
                      onClick={() => handleSelectEndpoint(ep)}
                      className={`p-2 rounded-lg border text-left text-xs ${
                        selectedEndpointId === ep.id
                          ? 'bg-cyan-950/40 border-cyan-500/60 text-cyan-300 font-bold'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-900'
                      }`}
                    >
                      <div className="truncate font-semibold">{ep.name}</div>
                      <div className="text-[10px] text-slate-500 capitalize">{ep.provider}</div>
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">{t('small_mod.webhooks.payload_label')}</span>
                    <button onClick={() => handleCopy(rawJson)} className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1">
                      {copied ? <Check size={12} /> : <Copy size={12} />} {t('small_mod.webhooks.copy_btn')}
                    </button>
                  </div>
                  <textarea
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    rows={11}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => void handleRunLiveIngest(false)}
                    disabled={isSending}
                    className="py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Play size={14} />
                    <span>{t('small_mod.webhooks.send_signed_btn')}</span>
                  </button>
                  <button
                    onClick={() => void handleRunLiveIngest(true)}
                    disabled={isSending}
                    className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ShieldCheck size={14} />
                    <span>{t('small_mod.webhooks.send_invalid_btn')}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
                <span className="text-xs font-bold text-slate-300 block">{t('small_mod.webhooks.report_heading')}</span>
                {latestResult ? (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                      {latestResult.status === 'QUEUED' || latestResult.status === 'SUCCESS' ? (
                        <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-xs bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                          <CheckCircle2 size={15} />
                          <span>QUEUED ({latestResult.id.slice(0, 14)})</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-rose-400 font-bold text-xs bg-rose-950/50 border border-rose-500/30 px-2.5 py-1 rounded-lg">
                          <XCircle size={15} />
                          <span>{latestResult.status}</span>
                        </div>
                      )}
                      <span className="text-[11px] text-slate-400 font-mono">{t('small_mod.webhooks.duration_ms', { ms: latestResult.durationMs })}</span>
                    </div>
                    {latestResult.validationResult.issues.length > 0 && (
                      <div className="space-y-1.5">
                        {latestResult.validationResult.issues.map((issue, idx) => (
                          <div key={idx} className="p-2 rounded-lg text-xs flex items-start gap-2 border bg-amber-950/30 border-amber-500/30 text-amber-300">
                            {issue.type === 'error' ? <AlertTriangle size={14} className="shrink-0 mt-0.5" /> : <Sparkles size={14} className="shrink-0 mt-0.5" />}
                            <span>{issue.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div>
                      <span className="text-[11px] font-bold text-slate-400 block mb-1">{t('small_mod.webhooks.mapped_record')}</span>
                      <pre className="bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-[11px] font-mono text-emerald-400 max-h-48 overflow-x-auto">
                        {JSON.stringify(latestResult.validationResult.mappedRecord, null, 2)}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-500 text-xs space-y-2">
                    <Layers size={28} className="mx-auto text-slate-600" />
                    <p>{t('small_mod.webhooks.empty_report')}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'endpoints' && (
            <div className="space-y-3">
              {endpoints.map((ep) => {
                const targetTbl = tables.find((t) => t.id === ep.targetTableId);
                return (
                  <div key={ep.id} className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-white">{ep.name}</span>
                        <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-400 text-[10px] font-mono uppercase font-bold">{ep.provider}</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        URL: <code className="text-cyan-300">/api/webhooks/ingest/{ep.id}</code> • {t('small_mod.webhooks.target_label')} <code className="text-emerald-400">{targetTbl?.name || 'Standard'}</code>
                      </p>
                    </div>
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <button onClick={() => void loadQueue()} className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-bold">
                  <RefreshCw size={12} /> {t('small_mod.webhooks.refresh_queue')}
                </button>
              </div>
              {logs.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs">{t('small_mod.webhooks.empty_logs')}</div>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${l.status === 'QUEUED' || l.status === 'PROCESSED' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {l.status}
                      </span>
                      <span className="font-semibold text-white">{l.endpointName}</span>
                      <span className="text-slate-400 text-[11px]">{l.timestamp}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {l.status === 'QUEUED' && (
                        <button onClick={() => void handleAck(l.id)} className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold">
                          {t('small_mod.webhooks.ack_btn')}
                        </button>
                      )}
                      <span className="text-[11px] font-mono text-cyan-400">{l.durationMs} ms</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'security' && <WebhookSecurityTab selectedEndpoint={selectedEndpoint} tables={tables} onCopy={handleCopy} />}
        </div>

        <div className="px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Radio size={14} className="text-cyan-400" />
            <span>{t('small_mod.webhooks.footer_info')}</span>
          </div>
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold">
            {t('small_mod.webhooks.close_btn')}
          </button>
        </div>
      </div>
    </div>
  );
};
