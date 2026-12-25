import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Wifi, WifiOff, RefreshCw, AlertTriangle, CheckCircle2, Clock, 
  Trash2, X, Download, HardHat, FileText, Camera, Smartphone, Database,
  GitMerge, Archive, Zap, Radio
} from 'lucide-react';
import { OfflineSyncService } from './offlineSyncService';
import { IndexedDbStorage } from './indexedDbStorage';
import { BackgroundSyncService } from './backgroundSyncService';
import { OutboxMutation, SyncConflict, LocalDailyReport, LocalDefect, LocalTimeTracking, OfflineSyncStats } from './outboxTypes';
import { ConflictResolutionModal } from './ConflictResolutionModal';
import { CrdtSimulatorPanel } from './CrdtSimulatorPanel';
import { CompressionWorkbenchPanel } from './CompressionWorkbenchPanel';

interface OfflineSyncDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OfflineSyncDashboardModal: React.FC<OfflineSyncDashboardModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'outbox' | 'crdt' | 'compression' | 'conflicts' | 'construction' | 'pwa'>('outbox');
  const [stats, setStats] = useState<OfflineSyncStats>({
    pendingCount: 0,
    conflictCount: 0,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    backgroundSyncSupported: BackgroundSyncService.isSupported(),
    backgroundSyncRegistered: false,
    totalBytesSavedByCompression: 0,
    autoResolvedCrdtCount: 0,
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [mutations, setMutations] = useState<OutboxMutation[]>([]);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [selectedConflict, setSelectedConflict] = useState<SyncConflict | null>(null);
  
  // Local construction data
  const [reports, setReports] = useState<LocalDailyReport[]>([]);
  const [defects, setDefects] = useState<LocalDefect[]>([]);
  const [times, setTimes] = useState<LocalTimeTracking[]>([]);

  const loadData = async () => {
    try {
      const muts = await IndexedDbStorage.getAllMutations();
      const cnfs = await IndexedDbStorage.getConflicts();
      const reps = await IndexedDbStorage.getDailyReports();
      const defs = await IndexedDbStorage.getDefects();
      const tms = await IndexedDbStorage.getTimeTrackings();
      const currentStats = await OfflineSyncService.getStats();

      setMutations(muts);
      setConflicts(cnfs);
      setReports(reps);
      setDefects(defs);
      setTimes(tms);
      setStats(currentStats);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    loadData();
    const unsub = OfflineSyncService.subscribe((newStats) => {
      setStats(newStats);
      setIsSyncing(!!newStats.isSyncing);
      loadData();
    });
    return () => unsub();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualSync = async () => {
    setIsSyncing(true);
    await OfflineSyncService.flushOutbox();
    await loadData();
    setIsSyncing(false);
  };

  const handleClearSynced = async (id: string) => {
    await IndexedDbStorage.markSynced(id);
    await loadData();
  };

  const handleTriggerBackgroundSync = async () => {
    const success = await BackgroundSyncService.requestBackgroundSync();
    if (success) {
      alert(t('mid_mod.offline_sync.bg_sync_registered_alert'));
    } else {
      await handleManualSync();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl max-w-5xl w-full flex flex-col h-[88vh] overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300">
              <HardHat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span>{t('mid_mod.offline_sync.dash_title')}</span>
                {stats.isOnline ? (
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> {t('mid_mod.offline_sync.online_badge')}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded-full flex items-center gap-1">
                    <WifiOff className="w-3 h-3" /> {t('mid_mod.offline_sync.offline_badge')}
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('mid_mod.offline_sync.dash_subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              disabled={isSyncing || !stats.isOnline}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white flex items-center gap-1.5 transition shadow"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? t('mid_mod.offline_sync.syncing_btn') : t('mid_mod.offline_sync.sync_now_btn')}</span>
            </button>
            <button title={t('tables.common.close')}
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Quick Bar */}
        <div className="px-4 py-2 bg-slate-100/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between text-[11px] gap-2">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">{t('mid_mod.offline_sync.sw_bg_sync')}</span>
              <span className={`px-1.5 py-0.5 rounded font-mono font-bold ${
                stats.backgroundSyncRegistered
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
              }`}>
                {stats.backgroundSyncRegistered ? t('mid_mod.offline_sync.sw_active') : t('mid_mod.offline_sync.sw_ready')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">{t('mid_mod.offline_sync.auto_crdt_label')}</span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {t('mid_mod.offline_sync.auto_crdt_solved', { count: stats.autoResolvedCrdtCount })}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">{t('mid_mod.offline_sync.saved_vol_label')}</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                {(stats.totalBytesSavedByCompression / 1024).toFixed(1)} KB
              </span>
            </div>
          </div>

          <button
            onClick={handleTriggerBackgroundSync}
            className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1"
          >
            <Radio className="w-3 h-3 text-indigo-500" />
            <span>{t('mid_mod.offline_sync.request_bg_sync_btn')}</span>
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60 px-4 pt-2 gap-2 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveTab('outbox')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'outbox'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_outbox', { count: mutations.length })}</span>
          </button>
          <button
            onClick={() => setActiveTab('crdt')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'crdt'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_crdt')}</span>
          </button>
          <button
            onClick={() => setActiveTab('compression')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'compression'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_compression')}</span>
          </button>
          <button
            onClick={() => setActiveTab('conflicts')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'conflicts'
                ? 'border-amber-600 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_conflicts', { count: conflicts.length })}</span>
          </button>
          <button
            onClick={() => setActiveTab('construction')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'construction'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_construction')}</span>
          </button>
          <button
            onClick={() => setActiveTab('pwa')}
            className={`pb-2 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'pwa'
                ? 'border-cyan-600 text-cyan-600 dark:text-cyan-400'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{t('mid_mod.offline_sync.tab_pwa')}</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'outbox' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500">
                {t('mid_mod.offline_sync.outbox_desc')}
              </div>
              {mutations.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs border border-dashed rounded-lg border-slate-300 dark:border-slate-700">
                  {t('mid_mod.offline_sync.outbox_empty')}
                </div>
              ) : (
                <div className="space-y-2">
                  {mutations.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-mono font-semibold">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              m.operation === 'INSERT'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : m.operation === 'UPDATE'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {m.operation}
                          </span>
                          <span>{m.tableName}</span>
                          <span className="text-slate-400">ID: {m.recordId}</span>
                          {m.isCompressed && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-bold">
                              GZIP ({(m.compressedSizeBytes || 0)} B)
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 text-[11px] font-mono truncate max-w-md">
                          Payload: {JSON.stringify(m.payload)}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right text-[11px] text-slate-400">
                          <div>Status: <span className="font-semibold text-slate-700 dark:text-slate-200">{m.status}</span></div>
                          <div>{t('mid_mod.offline_sync.attempts_label')} {m.retryCount}</div>
                        </div>
                        <button
                          onClick={() => handleClearSynced(m.id)}
                          title={t('mid_mod.offline_sync.discard_local_title')}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'crdt' && <CrdtSimulatorPanel />}

          {activeTab === 'compression' && <CompressionWorkbenchPanel />}

          {activeTab === 'conflicts' && (
            <div className="space-y-3">
              {conflicts.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs border border-dashed rounded-lg border-slate-300 dark:border-slate-700">
                  {t('mid_mod.offline_sync.conflicts_empty')}
                </div>
              ) : (
                <div className="space-y-2">
                  {conflicts.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                          <span>{t('mid_mod.offline_sync.conflict_in_table', { table: c.tableName, id: c.recordId })}</span>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-1">
                          {t('mid_mod.offline_sync.affected_fields')} <span className="font-mono">{c.conflictFields.join(', ')}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setSelectedConflict(c)}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white shadow"
                      >
                        {t('mid_mod.offline_sync.resolve_conflict_btn')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'construction' && (
            <div className="space-y-4 text-xs">
              <div>
                <h3 className="font-bold text-slate-700 dark:text-slate-200 mb-2">
                  {t('mid_mod.offline_sync.local_reports_heading', { count: reports.length })}
                </h3>
                {reports.length === 0 ? (
                  <p className="text-slate-400 italic">{t('mid_mod.offline_sync.no_local_reports')}</p>
                ) : (
                  <div className="space-y-1.5">
                    {reports.map((r) => (
                      <div key={r.id} className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex justify-between">
                        <div>
                          <span className="font-bold">{t('dialogText.offlineSyncDashboard.date')} {r.reportDate}</span> {t('dialogText.offlineSyncDashboard.weather')} {r.weatherTemp ?? 20}°C, {r.weatherCondition ?? t('dialogText.offlineSyncDashboard.clear')} ({r.workerCount ?? 5} {t('dialogText.offlineSyncDashboard.workers')}
                        </div>
                        <span className="text-[10px] font-mono text-indigo-500">{r.syncStatus}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-bold text-slate-700 dark:text-slate-200 mb-2">
                  {t('mid_mod.offline_sync.local_defects_heading', { count: defects.length })}
                </h3>
                {defects.length === 0 ? (
                  <p className="text-slate-400 italic">{t('mid_mod.offline_sync.no_local_defects')}</p>
                ) : (
                  <div className="space-y-1.5">
                    {defects.map((d) => (
                      <div key={d.id} className="p-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex justify-between">
                        <div>
                          <span className="font-bold">{d.title}</span> ({d.trade}{t('dialogText.offlineSyncDashboard.severity')} {d.severity}
                        </div>
                        <span className="text-[10px] font-mono text-indigo-500">{d.syncStatus}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'pwa' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
                <div className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-indigo-500" />
                  <span>{t('mid_mod.offline_sync.pwa_heading')}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  {t('mid_mod.offline_sync.pwa_desc')}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{t('mid_mod.offline_sync.pwa_card1_title')}</div>
                    <div className="text-slate-500">{t('mid_mod.offline_sync.pwa_card1_desc')}</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{t('mid_mod.offline_sync.pwa_card2_title')}</div>
                    <div className="text-slate-500">{t('mid_mod.offline_sync.pwa_card2_desc')}</div>
                  </div>
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{t('mid_mod.offline_sync.pwa_card3_title')}</div>
                    <div className="text-slate-500">{t('mid_mod.offline_sync.pwa_card3_desc')}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
          >
            {t('mid_mod.offline_sync.close_btn')}
          </button>
        </div>
      </div>

      {selectedConflict && (
        <ConflictResolutionModal
          conflict={selectedConflict}
          onResolved={async () => {
            setSelectedConflict(null);
            await loadData();
          }}
          onClose={() => setSelectedConflict(null)}
        />
      )}
    </div>
  );
};
