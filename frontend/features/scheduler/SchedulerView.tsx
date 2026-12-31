import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Workflow } from '../../types/index';
import { 
  CalendarClock, 
  Play, 
  Edit, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  Sparkles, 
  Zap, 
  RotateCw 
} from 'lucide-react';
import { CronBuilderModal } from './CronBuilderModal';
import { describeCronExpression, calculateNextCronRun } from './utils/cronHelper';
import { WorkflowExecutionEngine } from '../logic/WorkflowEngine';
import { useProjectStore } from '../../stores/useProjectStore';
import {
  listScheduledJobs,
  minimizeToTray,
  registerScheduledJob,
  removeScheduledJob,
  runScheduledJobNow,
  ScheduledJobDef,
} from '../../services/localOpsService';
import { isTauriRuntime } from '../../services/tauriIpc';

interface SchedulerViewProps {
  workflows: Workflow[];
  onUpdateWorkflow: (workflow: Workflow) => void;
  onShowToast?: (msg: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

export const SchedulerView: React.FC<SchedulerViewProps> = ({ 
  workflows, 
  onUpdateWorkflow,
  onShowToast 
}) => {
  const { t, i18n } = useTranslation();
  const [editingWorkflowId, setEditingWorkflowId] = useState<string | null>(null);
  const [executingWorkflowId, setExecutingWorkflowId] = useState<string | null>(null);
  const [tokioJobs, setTokioJobs] = useState<ScheduledJobDef[]>([]);
  const [newJobName, setNewJobName] = useState('Webhook-Sync');
  const [newJobTarget, setNewJobTarget] = useState('https://httpbin.org/post');
  const [newJobInterval, setNewJobInterval] = useState(60);
  const store = useProjectStore();

  React.useEffect(() => {
    if (!isTauriRuntime()) return;
    void listScheduledJobs().then(setTokioJobs).catch(() => {});
  }, []);

  // Filter workflows that have at least one schedule trigger node, and deduplicate by ID
  const scheduledWorkflows = workflows.filter((w, index, self) => 
      w.nodes.some(n => n.type === 'triggerNode' && (n.data?.triggerConfig?.event === 'onSchedule' || (n.data?.triggerConfig?.event as string) === 'schedule')) &&
      self.findIndex(t => t.id === w.id) === index
  );

  const getCronExpression = (wf: Workflow) => {
      const node = wf.nodes.find(n => n.type === 'triggerNode' && (n.data?.triggerConfig?.event === 'onSchedule' || (n.data?.triggerConfig?.event as string) === 'schedule'));
      return node?.data?.triggerConfig?.cronExpression || '0 8 * * *';
  };

  const updateCron = (cron: string) => {
      if (!editingWorkflowId) return;
      const wf = workflows.find(w => w.id === editingWorkflowId);
      if (!wf) return;

      const newNodes = wf.nodes.map(n => {
          if (n.type === 'triggerNode' && n.data?.triggerConfig && (n.data.triggerConfig.event === 'onSchedule' || (n.data.triggerConfig.event as string) === 'schedule')) {
              return { ...n, data: { ...n.data, triggerConfig: { ...n.data.triggerConfig, cronExpression: cron } } };
          }
          return n;
      });
      
      onUpdateWorkflow({ ...wf, nodes: newNodes });
      setEditingWorkflowId(null);
      onShowToast?.(t('small_mod.scheduler.updated_toast', { name: wf.name, desc: describeCronExpression(cron) }), 'success');
  };

  const handleManualTrigger = async (wf: Workflow) => {
    setExecutingWorkflowId(wf.id);
    try {
      const triggerTable = store.tables.find(t => t.id === wf.nodes.find(n => n.type === 'triggerNode')?.data.triggerConfig?.tableId) || store.tables[0];
      const record = triggerTable?.data?.[0] || { id: 'SCHED_001', name: 'Scheduled Job Trigger', betrag: 0 };
      
      const log = await WorkflowExecutionEngine.executeWorkflow(
        wf,
        'onSchedule',
        record,
        undefined,
        { onShowToast }
      );

      // Persist log into store
      const updatedWorkflows = (store.workflows || []).map(w => w.id === wf.id ? {
        ...w,
        executionLogs: [log, ...(w.executionLogs || [])].slice(0, 50)
      } : w);
      store.setWorkflows(updatedWorkflows);

      onShowToast?.(t('small_mod.scheduler.manual_toast', {
        name: wf.name,
        status: log.status === 'success' ? t('small_mod.scheduler.manual_success') : t('small_mod.scheduler.manual_failed'),
        ms: log.durationMs,
      }), log.status === 'success' ? 'success' : 'error');
    } catch (err: any) {
      console.error('Trigger failed:', err);
    } finally {
      setExecutingWorkflowId(null);
    }
  };

  return (
    <div className="p-8 h-full bg-slate-100 overflow-y-auto" id="scheduler-view-root">
        <div className="max-w-6xl mx-auto space-y-6">
            
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                  <div className="p-3 bg-teal-600 rounded-2xl text-white shadow-lg shadow-teal-600/20">
                      <CalendarClock size={32} />
                  </div>
                  <div>
                      <h1 className="text-2xl font-bold text-slate-800">{t('small_mod.scheduler.page_title')}</h1>
                      <p className="text-sm text-slate-500">{t('small_mod.scheduler.page_subtitle')}</p>
                  </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-sm">
                  {t('small_mod.scheduler.active_jobs_badge', { count: scheduledWorkflows.length })}
                </span>
              </div>
            </div>

            {/* Jobs Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex justify-between items-center">
                    <span className="font-bold text-slate-700 text-xs uppercase tracking-wider">
                      {t('small_mod.scheduler.table_heading', { count: scheduledWorkflows.length })}
                    </span>
                </div>
                
                {scheduledWorkflows.length === 0 ? (
                    <div className="p-12 text-center text-slate-400">
                        <Clock size={48} className="mx-auto mb-4 opacity-20"/>
                        <p className="font-bold text-slate-600">{t('small_mod.scheduler.empty_title')}</p>
                        <p className="text-xs mt-2 text-slate-400">
                          {t('small_mod.scheduler.empty_hint')}
                        </p>
                    </div>
                ) : (
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            <tr>
                                <th className="p-4">{t('small_mod.scheduler.col_name')}</th>
                                <th className="p-4">{t('small_mod.scheduler.col_cron')}</th>
                                <th className="p-4">{t('small_mod.scheduler.col_meaning')}</th>
                                <th className="p-4">{t('small_mod.scheduler.col_next')}</th>
                                <th className="p-4">{t('small_mod.scheduler.col_status')}</th>
                                <th className="p-4 text-right">{t('small_mod.scheduler.col_actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                            {scheduledWorkflows.map((wf, index) => {
                                const cron = getCronExpression(wf);
                                const isExecuting = executingWorkflowId === wf.id;
                                const nextRun = calculateNextCronRun(cron);

                                return (
                                    <tr key={`${wf.id}-${index}`} className="hover:bg-slate-50/80 transition-colors">
                                        <td className="p-4 font-bold text-slate-800 flex items-center gap-2.5">
                                            <div className="p-1.5 rounded-lg bg-teal-50 text-teal-600 border border-teal-100">
                                              <Zap size={14} />
                                            </div>
                                            <div>
                                              <div>{wf.name}</div>
                                              <div className="text-[10px] text-slate-400 font-normal">
                                                {t('small_mod.scheduler.nodes_runs', { nodes: wf.nodes.length, runs: wf.executionLogs?.length || 0 })}
                                              </div>
                                            </div>
                                        </td>
                                        <td className="p-4 font-mono text-xs text-indigo-600 font-bold">
                                            <span className="bg-indigo-50 border border-indigo-100 px-2 py-1 rounded">
                                              {cron}
                                            </span>
                                        </td>
                                        <td className="p-4 text-slate-600 font-medium">
                                            {describeCronExpression(cron)}
                                        </td>
                                        <td className="p-4 text-slate-500 font-mono text-[11px]">
                                            <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                                              <Clock size={13} className="text-teal-600" />
                                              <span>{nextRun.nextDate.toLocaleString(i18n.language || 'de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            {wf.active ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                    {t('small_mod.scheduler.status_active')}
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                                    {t('small_mod.scheduler.status_inactive')}
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                              <button 
                                                  type="button"
                                                  onClick={() => handleManualTrigger(wf)}
                                                  disabled={isExecuting}
                                                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-lg transition-colors border border-emerald-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                                  title={t('small_mod.scheduler.trigger_title')}
                                              >
                                                  {isExecuting ? <RotateCw size={13} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
                                                  <span>{isExecuting ? t('small_mod.scheduler.trigger_running') : t('small_mod.scheduler.trigger_btn')}</span>
                                              </button>

                                              <button 
                                                  type="button"
                                                  onClick={() => setEditingWorkflowId(wf.id)}
                                                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-lg transition-colors border border-slate-200 flex items-center gap-1 cursor-pointer"
                                                  title={t('small_mod.scheduler.edit_title')}
                                              >
                                                  <Edit size={13}/>
                                                  <span>{t('small_mod.scheduler.edit_btn')}</span>
                                              </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Rust Tokio Hintergrund-Jobs */}
            {isTauriRuntime() && (
              <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Zap size={16} className="text-amber-500" />
                      Rust Tokio-Hintergrund-Scheduler
                    </h3>
                    <p className="text-xs text-slate-500">
                      Läuft nativ im Hintergrund weiter – unabhängig von Browser-Timer-Drosselung.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      value={newJobName}
                      onChange={(e) => setNewJobName(e.target.value)}
                      placeholder="Job-Name"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs w-36"
                    />
                    <input
                      type="text"
                      value={newJobTarget}
                      onChange={(e) => setNewJobTarget(e.target.value)}
                      placeholder="Webhook-URL"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs w-52"
                    />
                    <input
                      type="number"
                      min={5}
                      value={newJobInterval}
                      onChange={(e) => setNewJobInterval(Number(e.target.value) || 60)}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs w-20"
                      title="Intervall in Sekunden"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void minimizeToTray().catch(() => {});
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      title={t('sharedBtns.minimizeToTheWindowsTrayAnd')}
                    >
                      {t('sharedBtns.minimizeToTray')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void registerScheduledJob({
                          id: `job-${Date.now().toString(36)}`,
                          name: newJobName.trim() || 'Hintergrund-Job',
                          intervalSecs: Math.max(5, newJobInterval),
                          jobType: 'webhook',
                          target: newJobTarget.trim(),
                          enabled: true,
                        })
                          .then((jobs) => {
                            setTokioJobs(jobs);
                            onShowToast?.('Tokio-Hintergrund-Job registriert.', 'success');
                          })
                          .catch((err) =>
                            onShowToast?.(`Fehler: ${err?.message || err}`, 'error')
                          );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('sharedBtns.startJob')}
                    </button>
                  </div>
                </div>

                {tokioJobs.length > 0 && (
                  <div className="space-y-2">
                    {tokioJobs.map((job) => (
                      <div
                        key={job.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800">
                            {job.name} <span className="font-mono text-slate-500">({job.intervalSecs}s)</span>
                          </div>
                          <div className="text-slate-500 truncate">
                            {job.target} {job.lastStatus ? `· ${job.lastStatus}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              void runScheduledJobNow(job.id).then((ev) => {
                                onShowToast?.(ev.message, ev.success ? 'success' : 'error');
                                void listScheduledJobs().then(setTokioJobs);
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            {t('sharedBtns.runNow')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void removeScheduledJob(job.id).then(setTokioJobs);
                            }}
                            className="px-2.5 py-1 rounded bg-red-100 hover:bg-red-200 text-red-700 font-semibold cursor-pointer"
                          >
                            {t('local_git_backup.stop_btn')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Information Card */}
            <div className="p-4 bg-teal-50/70 border border-teal-200 rounded-2xl flex items-start gap-3">
                <AlertCircle className="text-teal-700 shrink-0 mt-0.5" size={20} />
                <div className="text-xs text-teal-900 leading-relaxed">
                    <strong className="block mb-1 text-sm text-teal-950">{t('small_mod.scheduler.info_title')}</strong>
                    {t('small_mod.scheduler.info_desc')}
                    <ul className="list-disc list-inside mt-1 space-y-0.5">
                        <li><strong>Node.js Express:</strong> {t('small_mod.scheduler.info_node')}</li>
                        <li><strong>.NET 10:</strong> {t('small_mod.scheduler.info_dotnet')}</li>
                    </ul>
                </div>
            </div>
        </div>

        {editingWorkflowId && (
            <CronBuilderModal 
                initialValue={getCronExpression(workflows.find(w => w.id === editingWorkflowId)!)}
                onSave={updateCron}
                onClose={() => setEditingWorkflowId(null)}
            />
        )}
    </div>
  );
};
