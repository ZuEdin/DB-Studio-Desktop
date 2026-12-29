import { useTranslation } from 'react-i18next';
import React, { useEffect, useRef, useState } from 'react';
import { formatBackupLabel, listBackups, readBackup, removeBackup, saveBackup, type BackupKey } from '../utils/tableBackups';
import { Pencil, Play, TableProperties } from 'lucide-react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import type { ViewType } from '../../../types';
import { modes, planMakeTable, planRestoreBackup, prompts } from '../utils/makeTable';
import { MakeTableWizard } from '../wizards/MakeTableWizard';
import { getAuditLogs, logAuditTrail, type AuditLogEntry } from '../../../utils/auditTrail';
import { QueryValidationError } from '../utils/actionText';
import { makeTableAccess } from '../utils/makeTableAccess';
import { useAuthStore } from '../../../stores/useAuthStore';

type Props = { queryId: string; onSetView: (view: ViewType) => void };
type Snapshot = ReturnType<typeof useProjectStore.getState>;
type Event = NonNullable<AuditLogEntry['makeTable']>;

export default function MakeTableRunner({ queryId, onSetView }: Props) {
  const { t, i18n } = useTranslation();
  const project = useProjectStore();
  const user = useAuthStore(s => s.user);
  const ui = useUIStore();
  const query = project.queries.find(q => q.id === queryId);
  const access = query?.type === 'MAKE_TABLE' ? makeTableAccess(query, project.tables, project.queries, user) : null;
  const [editing, setEditing] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ snapshot: Snapshot; plan: ReturnType<typeof planMakeTable> }>();
  const [error, setError] = useState<QueryValidationError>();
  const [result, setResult] = useState<{ name: string; n: number }>();
  const [logs, setLogs] = useState(getAuditLogs);
  const [backups, setBackups] = useState<BackupKey[]>([]);
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    if (project.projectId && access?.backups) {
      listBackups(project.projectId, queryId).then(keys => {
        if (active) setBackups(keys);
      }).catch(() => { if (active) setError(new QueryValidationError('backupError')); });
    }
    return () => { active = false; mounted.current = false; };
  }, [project.projectId, queryId, revision, access?.backups]);
  useEffect(() => {
    setPreview(undefined);
    setEditing(false);
    setInputs({});
    setResult(undefined);
    setError(undefined);
  }, [user, project.projectId, queryId]);
  if (query?.type !== 'MAKE_TABLE' || !access) return <p>{t('actionQueries.missing')}</p>;
  if (!access.execute) return <p role="alert" className="p-6">{t('actionQueries.denied')}</p>;
  const history = logs.filter(log => log.makeTable?.projectId === project.projectId && log.recordId === queryId);
  const record = (status: Event['status'], options: Pick<Event, 'reason' | 'before' | 'after' | 'backup'> = {}, definition = query) => {
    if (!project.projectId) return;
    const details = [definition.name, t(modes[definition.mode]),
      status === 'done' ? t('actionQueries.done', { name: definition.targetName, n: options.after }) : t('actionQueries.' + status)];
    if (options.reason) details.push(t('actionQueries.' + options.reason));
    logAuditTrail({
      action: 'EXECUTE_QUERY', user: user?.isAuthenticated ? user.id : 'DB Studio', tableName: definition.targetName, recordId: definition.id,
      makeTable: { projectId: project.projectId, mode: definition.mode, status, ...options },
      details: details.join(' · ')
    });
    setLogs(getAuditLogs());
  };
  const source = query.sourceType === 'table' ? project.tables.find(t => t.id === query.sourceId)
    : project.queries.find(q => q.id === query.sourceId);
  const parameters = { ...query.parameterDefaults, ...inputs };
  const plan = preview?.snapshot === project ? preview.plan : undefined;
  const reset = () => { setPreview(undefined); setError(undefined); setResult(undefined); };
  const prepare = () => {
    reset();
    try {
      const prepared = planMakeTable(query, project, project.executeQuery, parameters, user);
      setPreview({ snapshot: project, plan: prepared });
      return prepared;
    } catch (e) {
      const problem = e instanceof QueryValidationError ? e : new QueryValidationError('invalid');
      setError(problem);
      record('blocked', { reason: problem.key });
    }
  };
  const target = project.tables.find(t => t.id === query.targetId);
  const valid = (right: 'execute' | 'backups' | 'restore' | 'manage' = 'execute') => {
    const currentUser = useAuthStore.getState().user;
    if (currentUser !== user || !makeTableAccess(query, project.tables, project.queries, currentUser)[right]) {
      setError(new QueryValidationError('denied'));
      record('blocked', { reason: 'denied' });
      return false;
    }
    if (!mounted.current || useProjectStore.getState() !== project) {
      setError(new QueryValidationError('stale'));
      record('blocked', { reason: 'stale' });
      return false;
    }
    return true;
  };
  const withStorage = async (operation: () => Promise<void>) => {
    if (busy || !valid()) return;
    setBusy(true);
    try { await operation(); }
    catch (e) {
      const problem = e instanceof QueryValidationError ? e : new QueryValidationError('backupError');
      setError(problem);
      record('blocked', { reason: problem.key });
    } finally {
      setBusy(false);
      refresh(n => n + 1);
    }
  };
  const commit = (prepared: ReturnType<typeof planMakeTable>, backup: boolean) => withStorage(async () => {
    if (backup && target) {
      await saveBackup(project.projectId!, query.id, target, query.backupLimit ?? 5);
      if (!valid()) return;
    }
    const { next, previous } = prepared;
    const exists = project.tables.some(t => t.id === next.id);
    project.setTables(exists ? project.tables.map(t => t.id === next.id ? next : t)
      : [...project.tables, next]);
    record('done', { before: previous, after: next.data!.length, backup }, { ...query, targetName: next.name });
    setError(undefined);
    setPreview(undefined);
    setResult({ name: next.name, n: next.data!.length });
  });
  const manage = (key: BackupKey, restore: boolean) => {
    const title = t(restore ? 'actionQueries.restore' : 'actionQueries.remove');
    ui.setConfirmationModal({
      title, confirmText: title, cancelText: t('queries.common.cancel'),
      message: [formatBackupLabel(key[4], key[2]), new Date(key[2]).toLocaleString(i18n.resolvedLanguage),
        restore ? t('actionQueries.warning') : ''].join(' · '),
      onCancel: () => record('cancelled'),
      onConfirm: () => withStorage(async () => {
        if (!valid(restore ? 'restore' : 'backups')) return;
        reset();
        if (key[0] !== project.projectId || key[1] !== queryId) throw new QueryValidationError('invalid');
        if (!restore) {
          await removeBackup(key);
          record('remove');
          return;
        }
        const saved = await readBackup(key);
        if (!valid('restore')) return;
        const planned = planRestoreBackup(query, saved, project, user);
        project.setTables(project.tables.map(table => table.id === planned.target.id ? { ...table, data: planned.rows } : table));
        record('restored', { before: planned.before, after: planned.after });
        setResult({ name: planned.target.name, n: planned.after });
      })
    });
  };
  const run = () => {
    const prepared = plan ?? (query.directRun ? prepare() : undefined);
    if (!prepared) return;
    const backup = !!target && query.backup !== 'never';
    const ask = backup && query.backup !== 'always';
    ui.setConfirmationModal({
      title: t('queries_ex.make_table_wizard.title'),
      message: [query.name, t(modes[query.mode]), query.targetName,
        prepared.previous + ' → ' + prepared.next.data!.length + ' ' + t('actionQueries.rows'),
        prepared.destructive ? t('actionQueries.warning') : ''].join('\n'),
      confirmText: t(backup ? 'actionQueries.saveFirst' : 'actionQueries.now'),
      alternateText: ask ? t('actionQueries.skip') : undefined,
      onAlternate: ask ? () => commit(prepared, false) : undefined,
      cancelText: t('queries.common.cancel'), onConfirm: () => commit(prepared, backup),
      onCancel: () => record('cancelled')
    });
  };
  return <div className="flex-1 overflow-auto bg-slate-50 p-6 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
    <section className="mx-auto max-w-4xl space-y-5 rounded-xl border border-slate-300 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <header className="flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><TableProperties size={20}/>{query.name}</h2>
        {access.manage && <button className="flex items-center gap-2 rounded border px-3 py-2" onClick={() => { reset(); setEditing(true); }}>
          <Pencil size={14}/> {t('actionQueries.edit')}
        </button>}
      </header>
      <div className="rounded bg-teal-50 p-4 dark:bg-teal-950">
        <p className="font-semibold">{source?.name ?? t('actionQueries.source')} → {query.targetName}</p>
        <p>{t(modes[query.mode])}</p>
        <p className="mt-2 text-sm">{query.projection.map(f => f.name).join(' · ')}</p>
      </div>
      {prompts(source && 'type' in source ? source : undefined).map(key => {
        const cleanKey = key.replace(/^\[|\]$/g, '').toLowerCase();
        const paramDef = source && 'parameters' in source
          ? source.parameters?.find(p => p.name.replace(/^\[|\]$/g, '').toLowerCase() === cleanKey)
          : undefined;
        const paramType = paramDef?.type ?? 'STRING';
        const val = parameters[key] ?? '';
        return (
          <label key={key} className="block">
            <span className="font-medium">{key}</span>
            {paramType === 'BOOLEAN' ? (
              <input
                type="checkbox"
                className="ml-3 h-4 w-4 align-middle"
                checked={val === 'true' || val === '1'}
                onChange={e => { reset(); setInputs({ ...inputs, [key]: e.target.checked ? 'true' : 'false' }); }}
              />
            ) : (
              <input
                type={paramType === 'DATE' ? 'date' : paramType === 'NUMBER' ? 'number' : 'text'}
                className="ml-3 rounded border bg-transparent p-2"
                placeholder={paramType === 'ARRAY' ? 'a, b, c' : undefined}
                value={val}
                onChange={e => { reset(); setInputs({ ...inputs, [key]: e.target.value }); }}
              />
            )}
          </label>
        );
      })}
      <div className="flex flex-wrap gap-3">
        <button className="rounded border px-4 py-2" onClick={prepare}>{t('actionQueries.preview')}</button>
        <button disabled={busy || (!plan && !query.directRun)} className="flex items-center gap-2 rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-40" onClick={run}>
          <Play size={15}/> {t('actionQueries.run')}
        </button>
        {project.tables.some(t => t.id === query.targetId) && <button className="rounded border px-4 py-2"
          onClick={() => onSetView({ type: 'table_data', tableId: query.targetId })}>{t('actionQueries.open')}</button>}
      </div>
      {error && <p role="alert" className="text-red-600 dark:text-red-300">{t('actionQueries.' + error.key)} {error.field}</p>}
      {result && <p role="status">{t('actionQueries.done', result)}</p>}
      {preview && !plan && <p>{t('actionQueries.stale')}</p>}
      {plan && <div className="overflow-auto">
        <p className="mb-3">{t('actionQueries.summary', { a: plan.previous, b: plan.incoming, c: plan.next.data!.length })}</p>
        <table className="w-full text-left text-sm">
          <caption className="text-left">{t('actionQueries.caption')}</caption>
          <thead><tr>{plan.next.fields.map(f => <th className="p-2" key={f.id}>{f.name}</th>)}</tr></thead>
          <tbody>{plan.next.data!.slice(0, 20).map((row, i) => <tr key={i} className="border-t">
            {plan.next.fields.map(f => <td className="p-2" key={f.id}>{String(row[f.name] ?? '')}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
      {access.backups && backups.length > 0 && <details className="border-t pt-3 text-sm">
        <summary className="cursor-pointer font-semibold">{t('actionQueries.backups')} ({backups.length})</summary>
        {backups.map(key => <div key={key[3]} className="mt-2 flex flex-wrap items-center gap-3">
          <span className="flex-1">{new Date(key[2]).toLocaleString(i18n.resolvedLanguage)} · {formatBackupLabel(key[4], key[2])} · {key[5]} {t('actionQueries.rows')}</span>
          <button className="rounded border px-3 py-1" disabled={busy || !target || !access.restore} onClick={() => manage(key, true)}>{t('actionQueries.restore')}</button>
          <button className="rounded border px-3 py-1 text-red-600" disabled={busy} onClick={() => manage(key, false)}>{t('actionQueries.remove')}</button>
        </div>)}
      </details>}
      {history.length > 0 && <details className="border-t pt-3 text-sm">
        <summary className="cursor-pointer font-semibold">{t('actionQueries.history')} ({history.length})</summary>
        <ol className="mt-2 max-h-60 overflow-auto">
          {history.map(log => {
            const event = log.makeTable!;
            return <li key={log.id} className="border-t py-2">
              <time dateTime={log.timestamp}>{new Date(log.timestamp).toLocaleString(i18n.resolvedLanguage)}</time>
              {' · '}{log.tableName} · {t(modes[event.mode])} · {event.status === 'done'
                ? event.before + ' → ' + event.after + ' ' + t('actionQueries.rows')
                : t('actionQueries.' + event.status)}
              {event.reason && ' · ' + t('actionQueries.' + event.reason)}
              {event.backup && ' · ' + t('actionQueries.backups')}
            </li>;
          })}
        </ol>
      </details>}
    </section>
    {editing && access.manage && <MakeTableWizard definition={query} tables={project.tables}
      queries={project.queries.filter(q => 'columns' in q)}
      onClose={() => setEditing(false)} onSaveDefinition={next => {
        if (!valid('manage')) return;
        project.setQueries(project.queries.map(q => q.id === next.id ? next : q));
        ui.setActiveObject(next);
        record('changed', {}, next);
        setInputs({});
      }}/>}
  </div>;
}
