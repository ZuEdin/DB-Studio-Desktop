import { QueryValidationError } from './actionText';
import { makeTableAccess } from './makeTableAccess';
import { formatTimestampSuffix, type BackupSnapshot } from './tableBackups';
import type { User } from '../../../types';
import type { MakeTableQuery, MakeTableTrigger, ProjectData, Query, Table } from '../../../types';
import { extractQueryParameters } from './queryExecution';

export const modes = {
  create: 'actionQueries.create',
  append: 'actionQueries.append',
  replace: 'actionQueries.replace',
  recreate: 'actionQueries.recreate'
} as const;

export function prompts(source?: Query) {
  if (!source || !('columns' in source)) return [];
  return [...new Set([...extractQueryParameters(source), ...(source.parameters ?? []).map(p =>
    p.name.startsWith('[') ? p.name : '[' + p.name + ']')])];
}

function references(value: unknown, id: string): boolean {
  if (value === id) return true;
  return !!value && typeof value === 'object' && Object.values(value).some(v => references(v, id));
}

export function planMakeTable(q: MakeTableQuery, project: ProjectData,
  execute: (source: Query, context: Record<string, unknown>) => Record<string, unknown>[],
  parameters: Record<string, string> = {}, user: User | null = null) {
  const { tables, queries, relationships } = project;
  const saved = queries.find(other => other.id === q.id);
  if (!makeTableAccess(q, tables, queries, user).execute ||
      (saved?.type === 'MAKE_TABLE' && !makeTableAccess(saved, tables, queries, user).execute))
    throw new QueryValidationError('denied');
  const timestamped = Boolean(q.appendTimestamp);
  const rawName = q.targetName.trim();
  if (!q.id || !q.targetId || !rawName || !q.projection.length || !Object.hasOwn(modes, q.mode))
    throw new QueryValidationError('invalid');

  const resolveTimestampedName = () => {
    const baseName = rawName.replace(/_\d{8}(?:_\d{6})?$/, '') || rawName;
    const stamp = formatTimestampSuffix(new Date());
    let candidate = `${baseName}_${stamp}`;
    let counter = 2;
    while (tables.some(t => t.name.trim().toLowerCase() === candidate.toLowerCase())) {
      candidate = `${baseName}_${stamp}_${counter++}`;
    }
    return candidate;
  };

  const name = timestamped ? resolveTimestampedName() : rawName;
  const target = timestamped ? undefined : tables.find(t => t.id === q.targetId);
  const resolvedTargetId = timestamped ? crypto.randomUUID() : q.targetId;

  if (!timestamped && tables.some(t => t.id !== q.targetId && t.name.trim().toLowerCase() === name.toLowerCase()))
    throw new QueryValidationError('collision');
  if (target && target.name !== name) throw new QueryValidationError('collision');
  if (target && q.mode === 'create') throw new QueryValidationError('exists');
  if (target && q.mode === 'recreate' && target.createdByQueryId !== q.id)
    throw new QueryValidationError('owner');
  if (!timestamped && q.sourceId === q.targetId) throw new QueryValidationError('self');
  const destructive = !!target && (q.mode === 'replace' || q.mode === 'recreate');
  if (destructive && relationships.some(r => r.fromTableId === q.targetId || r.toTableId === q.targetId))
    throw new QueryValidationError('relations');
  if (target && q.mode === 'recreate') {
    const dependents = [queries.filter(other => other.id !== q.id), project.forms, project.reports, project.pages,
      project.charts, project.workflows, project.customComponents, project.backendConfig?.navigationConfig,
      tables.filter(t => t !== target).map(t => t.fields)];
    if (references(dependents, target.id)) throw new QueryValidationError('dependencies');
  }
  const source = q.sourceType === 'query' ? queries.find(s => s.id === q.sourceId) : undefined;
  const table = q.sourceType === 'table' ? tables.find(t => t.id === q.sourceId) : undefined;
  if (!table && !(source && 'columns' in source)) throw new QueryValidationError('source');
  if (source && 'columns' in source) {
    if (!source.nodes.length) throw new QueryValidationError('source');
    for (const node of source.nodes) {
      const id = node.tableId || node.data?.tableId || node.id;
      const input = tables.find(t => t.id === id);
      if (!input || !input.data) throw new QueryValidationError('source');
      if (input.id === q.targetId) throw new QueryValidationError('self');
    }
    if (references(source.columns, q.targetId)) throw new QueryValidationError('self');
  }
  if (prompts(source).some(key => !parameters[key]?.trim())) throw new QueryValidationError('params');
  const rows = source ? execute(source, { parameters }) : table?.data;
  if (!rows) throw new QueryValidationError('source');
  if (!rows.length && destructive && !q.allowEmpty) throw new QueryValidationError('noRows');
  const names = q.projection.map(f => f.name.toLowerCase());
  if (names.some(n => !n.trim()) || new Set(names).size !== names.length)
    throw new QueryValidationError('schema');
  const keepStructure = target && (q.mode === 'append' || q.mode === 'replace');
  if (keepStructure && (target.fields.length !== names.length ||
    q.projection.some(p => !target.fields.some(f => f.name === p.name && f.type === p.type))))
    throw new QueryValidationError('schema');
  if (target && !target.data) throw new QueryValidationError('invalid');
  const fields = keepStructure ? target.fields : q.projection.map(p => ({
    id: crypto.randomUUID(), name: p.name, type: p.type, isPrimaryKey: p.primary
  }));
  const incoming = rows.map(row => Object.fromEntries(q.projection.map(p => {
    if (!Object.hasOwn(row, p.name) || row[p.name] === undefined) throw new QueryValidationError('schema', p.name);
    return [p.name, row[p.name]];
  })));
  const data = q.mode === 'append' ? [...(target?.data ?? []), ...incoming] : incoming;
  const keys = fields.filter(f => f.isPrimaryKey);
  if (keys.length) {
    const seen = new Set<string>();
    for (const row of data) {
      const values = keys.map(k => row[k.name]);
      const key = JSON.stringify(values);
      if (values.some(v => v == null || v === '') || seen.has(key))
        throw new QueryValidationError('pk');
      seen.add(key);
    }
  }
  const next: Table = keepStructure ? { ...target, data } : {
    id: resolvedTargetId, name, createdByQueryId: q.id, fields, data,
    isTemporary: !!q.tempScope, tempScope: q.tempScope
  };
  return { next, previous: target?.data?.length ?? 0, incoming: incoming.length, destructive };
}

export function planRestoreBackup(
  q: MakeTableQuery,
  saved: BackupSnapshot | undefined,
  project: ProjectData,
  user: User | null = null
) {
  const { tables, queries, relationships } = project;
  const savedDef = queries.find(other => other.id === q.id);
  if (!makeTableAccess(q, tables, queries, user).restore ||
      (savedDef?.type === 'MAKE_TABLE' && !makeTableAccess(savedDef, tables, queries, user).restore))
    throw new QueryValidationError('denied');

  const target = tables.find(t => t.id === q.targetId);
  if (!target || !target.data || !saved || !saved.data) throw new QueryValidationError('invalid');
  if (saved.id !== target.id || saved.createdByQueryId !== q.id || target.createdByQueryId !== q.id)
    throw new QueryValidationError('owner');

  const blockingRelations = relationships.filter(r => r.fromTableId === target.id || r.toTableId === target.id);
  if (blockingRelations.length > 0) {
    const names = blockingRelations.map(r => {
      const otherId = r.fromTableId === target.id ? r.toTableId : r.fromTableId;
      return tables.find(t => t.id === otherId)?.name ?? otherId;
    });
    throw new QueryValidationError('relations', [...new Set(names)].join(', '));
  }
  const fkRefs = tables.filter(t => t.id !== target.id && references(t.fields, target.id));
  if (fkRefs.length > 0 || target.fields.some(f => !!f.isForeignKey)) {
    const names = fkRefs.map(t => t.name);
    throw new QueryValidationError('relations', names.join(', ') || target.name);
  }

  const diffs: string[] = [];
  const savedByName = new Map(saved.fields.map(f => [f.name, f]));
  const targetByName = new Map(target.fields.map(f => [f.name, f]));

  for (const sf of saved.fields) {
    const tf = targetByName.get(sf.name);
    if (!tf) {
      diffs.push(`-${sf.name}`);
      continue;
    }
    if (tf.type !== sf.type) diffs.push(`${sf.name} (${sf.type} → ${tf.type})`);
    if (!!tf.isPrimaryKey !== !!sf.isPrimaryKey) diffs.push(`${sf.name} (PK)`);
  }
  for (const tf of target.fields) {
    if (!savedByName.has(tf.name)) diffs.push(`+${tf.name}`);
  }
  if (!diffs.length && saved.fields.some((f, idx) => target.fields[idx]?.name !== f.name)) {
    diffs.push('order');
  }
  if (diffs.length > 0) {
    throw new QueryValidationError('schema', diffs.join(', '));
  }

  const keys = target.fields.filter(f => f.isPrimaryKey);
  const seen = new Set<string>();
  const rows = saved.data.map(row => {
    const clean: Record<string, unknown> = {};
    for (const field of target.fields) {
      if (!Object.hasOwn(row, field.name) || row[field.name] === undefined) {
        throw new QueryValidationError('schema', field.name);
      }
      clean[field.name] = row[field.name];
    }
    if (keys.length) {
      const values = keys.map(k => clean[k.name]);
      const keyStr = JSON.stringify(values);
      if (values.some(v => v == null || v === '') || seen.has(keyStr)) {
        throw new QueryValidationError('pk');
      }
      seen.add(keyStr);
    }
    return clean;
  });

  return { target, rows, before: target.data.length, after: rows.length };
}

export interface UnattendedPolicyDecision {
  allowed: boolean;
  reason?: 'params';
  missingParameters: string[];
  requiresConfirmation: boolean;
  effectiveBackup: 'ask' | 'always' | 'never';
  requiresLock: boolean;
  trigger: MakeTableTrigger;
}

/**
 * B3: Binding policy for interactive vs. unattended Make-Table runs (startup, schedule, workflow).
 * - Unattended runs require all prompt parameters to have non-empty defaults.
 * - Backup mode 'ask' is automatically escalated to 'always' on unattended runs so existing data
 *   is never overwritten without a safety backup.
 * - Unattended runs always require a concurrency lock and skip interactive confirmation.
 */
export function evaluateUnattendedMakeTablePolicy(
  q: MakeTableQuery,
  source: Query | undefined,
  targetExists: boolean,
  trigger: MakeTableTrigger
): UnattendedPolicyDecision {
  const isUnattended = trigger === 'startup' || trigger === 'schedule' || trigger === 'workflow';
  const requiredParams = prompts(source);
  const defaults = q.parameterDefaults ?? {};
  const missingParameters = requiredParams.filter((key) => !defaults[key]?.trim());

  if (isUnattended && missingParameters.length > 0) {
    return {
      allowed: false,
      reason: 'params',
      missingParameters,
      requiresConfirmation: false,
      effectiveBackup: 'never',
      requiresLock: true,
      trigger,
    };
  }

  let effectiveBackup: 'ask' | 'always' | 'never' = 'never';
  if (targetExists) {
    const configured = q.backup ?? 'ask';
    if (isUnattended) {
      effectiveBackup = configured === 'never' ? 'never' : 'always';
    } else {
      effectiveBackup = configured;
    }
  }

  return {
    allowed: true,
    missingParameters: [],
    requiresConfirmation: !isUnattended,
    effectiveBackup,
    requiresLock: true,
    trigger,
  };
}
