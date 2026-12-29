import React, { useState } from 'react';
import { Pencil, Play, TableProperties } from 'lucide-react';
import { useProjectStore } from '../../../stores/useProjectStore';
import { useUIStore } from '../../../stores/useUIStore';
import type { ViewType } from '../../../types';
import { modes, planMakeTable, prompts } from '../utils/makeTable';
import { MakeTableWizard } from '../wizards/MakeTableWizard';
import { logAuditTrail } from '../../../utils/auditTrail';

type Props = { queryId: string; onSetView: (view: ViewType) => void };
type Snapshot = ReturnType<typeof useProjectStore.getState>;

export default function MakeTableRunner({ queryId, onSetView }: Props) {
  const project = useProjectStore();
  const ui = useUIStore();
  const query = project.queries.find(q => q.id === queryId);
  const [editing, setEditing] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ snapshot: Snapshot; plan: ReturnType<typeof planMakeTable> }>();
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  if (query?.type !== 'MAKE_TABLE') return <p>Abfrage nicht gefunden.</p>;
  const source = query.sourceType === 'table' ? project.tables.find(t => t.id === query.sourceId)
    : project.queries.find(q => q.id === query.sourceId);
  const parameters = { ...query.parameterDefaults, ...inputs };
  const plan = preview?.snapshot === project ? preview.plan : undefined;
  const reset = () => { setPreview(undefined); setError(''); setResult(''); };
  const prepare = () => {
    reset();
    try {
      const prepared = planMakeTable(query, project, project.executeQuery, parameters);
      setPreview({ snapshot: project, plan: prepared });
      return prepared;
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const commit = (prepared: ReturnType<typeof planMakeTable>) => {
    if (useProjectStore.getState() !== project) {
      setError('Projektdaten wurden geändert. Bitte Vorschau neu erstellen.');
      return;
    }
    const { next, previous } = prepared;
    const exists = project.tables.some(t => t.id === query.targetId);
    project.setTables(exists ? project.tables.map(t => t.id === query.targetId ? next : t)
      : [...project.tables, next]);
    logAuditTrail({ action: 'EXECUTE_QUERY', user: 'DB Studio (lokal)', tableName: next.name, recordId: query.id,
      details: [project.projectId, query.name, modes[query.mode], previous + ' → ' + next.data!.length].join(' · ') });
    setPreview(undefined);
    setResult(next.name + ' enthält jetzt ' + next.data!.length + ' Datensätze.');
  };
  const run = () => {
    const prepared = plan ?? (query.directRun ? prepare() : undefined);
    if (!prepared) return;
    ui.setConfirmationModal({
      title: 'Tabellenerstellungsabfrage ausführen',
      message: [query.name, modes[query.mode], query.targetName,
        prepared.previous + ' → ' + prepared.next.data!.length + ' Datensätze',
        prepared.destructive ? 'Die bisherigen Zieldaten werden überschrieben.' : ''].join('\n'),
      confirmText: 'Jetzt ausführen', cancelText: 'Abbrechen', onConfirm: () => commit(prepared)
    });
  };
  return <div className="flex-1 overflow-auto bg-slate-50 p-6 text-slate-800 dark:bg-slate-950 dark:text-slate-100">
    <section className="mx-auto max-w-4xl space-y-5 rounded-xl border border-slate-300 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <header className="flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 text-lg font-bold"><TableProperties size={20}/>{query.name}</h2>
        <button className="flex items-center gap-2 rounded border px-3 py-2" onClick={() => { reset(); setEditing(true); }}>
          <Pencil size={14}/> Bearbeiten
        </button>
      </header>
      <div className="rounded bg-teal-50 p-4 dark:bg-teal-950">
        <p className="font-semibold">{source?.name ?? 'Quelle fehlt'} → {query.targetName}</p>
        <p>{modes[query.mode]}</p>
        <p className="mt-2 text-sm">{query.projection.map(f => f.name).join(' · ')}</p>
      </div>
      {prompts(source && 'type' in source ? source : undefined).map(key =>
        <label key={key} className="block">{key}
          <input className="ml-3 rounded border bg-transparent p-2" value={parameters[key] ?? ''}
            onChange={e => { reset(); setInputs({ ...inputs, [key]: e.target.value }); }}/>
        </label>)}
      <div className="flex flex-wrap gap-3">
        <button className="rounded border px-4 py-2" onClick={prepare}>Vorschau erstellen</button>
        <button disabled={!plan && !query.directRun} className="flex items-center gap-2 rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-40" onClick={run}>
          <Play size={15}/> Abfrage ausführen
        </button>
        {project.tables.some(t => t.id === query.targetId) && <button className="rounded border px-4 py-2"
          onClick={() => onSetView({ type: 'table_data', tableId: query.targetId })}>Zieltabelle öffnen</button>}
      </div>
      {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
      {result && <p role="status">{result}</p>}
      {preview && !plan && <p>Projektdaten geändert. Bitte die Vorschau aktualisieren.</p>}
      {plan && <div className="overflow-auto">
        <p className="mb-3">Bisher {plan.previous} · Quelle {plan.incoming} · Danach {plan.next.data!.length} Datensätze</p>
        <table className="w-full text-left text-sm">
          <caption className="text-left">Vorschau der ersten 20 Zielzeilen</caption>
          <thead><tr>{plan.next.fields.map(f => <th className="p-2" key={f.id}>{f.name}</th>)}</tr></thead>
          <tbody>{plan.next.data!.slice(0, 20).map((row, i) => <tr key={i} className="border-t">
            {plan.next.fields.map(f => <td className="p-2" key={f.id}>{String(row[f.name] ?? '')}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    {editing && <MakeTableWizard definition={query} tables={project.tables}
      queries={project.queries.filter(q => 'columns' in q)}
      onClose={() => setEditing(false)} onSaveDefinition={next => {
        project.setQueries(project.queries.map(q => q.id === next.id ? next : q));
        ui.setActiveObject(next);
        setInputs({});
      }}/>}
  </div>;
}
