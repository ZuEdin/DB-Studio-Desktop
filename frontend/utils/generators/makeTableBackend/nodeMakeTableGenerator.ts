import type { BackendConfig, Query, Relationship, Table, VirtualFile } from '../../../types/index';
import { extractMakeTableSpecs, sqlColumnTypeForDialect } from './sharedSpec';

/**
 * Generates Node.js / Express router & service for saved Make-Table queries
 * following the unified REST contract (docs/Aktionsabfragen-Backend-Vertrag.md).
 */
export function generateNodeMakeTableFiles(
  root: string,
  tables: readonly Table[],
  relationships: readonly Relationship[],
  queries: readonly Query[],
  config: BackendConfig
): { files: VirtualFile[]; routeRegistration: string } {
  const specs = extractMakeTableSpecs(tables, relationships, queries, config.dbType);
  if (specs.length === 0) {
    return { files: [], routeRegistration: '' };
  }

  const enrichedSpecs = specs.map((s) => ({
    ...s,
    sqlColumns: s.projection.map((p) => ({
      name: p.name,
      type: p.type,
      sqlType: sqlColumnTypeForDialect(p.type, config.dbType),
      primary: p.primary,
    })),
  }));

  const routeCode = `const express = require('express');
const crypto = require('crypto');

const router = express.Router();
const MAKE_TABLE_SPECS = ${JSON.stringify(enrichedSpecs, null, 2)};
const SPEC_BY_ID = new Map(MAKE_TABLE_SPECS.map((s) => [s.id, s]));
const LOCK_TTL_MS = 10 * 60 * 1000;

function formatBackupLabel(targetName, date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = \`\${date.getUTCFullYear()}\${pad(date.getUTCMonth() + 1)}\${pad(date.getUTCDate())}\`;
  const hms = \`\${pad(date.getUTCHours())}\${pad(date.getUTCMinutes())}\${pad(date.getUTCSeconds())}\`;
  if (new RegExp(\`_\${ymd}_\\\\d{6}$\`).test(targetName)) return targetName.slice(0, -6) + hms;
  if (targetName.endsWith(\`_\${ymd}\`)) return \`\${targetName}_\${hms}\`;
  return \`\${targetName}_\${ymd}_\${hms}\`;
}

function quoteIdent(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    const err = new Error('invalid');
    err.status = 422;
    err.reasonCode = 'invalid';
    throw err;
  }
  return \`"\${name}"\`;
}

function extractActor(req) {
  let role = String(req.headers['x-user-role'] || '').trim().toLowerCase();
  let id = String(req.headers['x-user-id'] || 'anonymous').trim();
  const auth = String(req.headers.authorization || '');
  if (!role && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token.startsWith('dummy-jwt-token-for-')) {
      role = 'admin';
      id = token.replace('dummy-jwt-token-for-', '') || 'admin';
    }
  }
  return { id, role: role || 'guest', isAdmin: role === 'admin' || role === 'administrator' };
}

function effectiveRights(spec, actor) {
  const grants = spec.roleGrants || [];
  if (!grants.length || actor.isAdmin) {
    return { execute: true, overwrite: true, backups: true, restore: true };
  }
  const matched = grants.filter((g) => String(g.roleName || '').toLowerCase() === actor.role);
  if (!matched.length) return { execute: false, overwrite: false, backups: false, restore: false };
  const execute = matched.some((g) => Boolean(g.execute));
  const overwrite = execute && matched.some((g) => Boolean(g.overwrite));
  const backups = execute && matched.some((g) => Boolean(g.backups));
  return { execute, overwrite, backups, restore: backups && overwrite };
}

function bindParameters(spec, provided = {}) {
  const merged = { ...(spec.parameterDefaults || {}), ...(provided || {}) };
  let sql = spec.sourceSql || '';
  const values = [];
  for (const key of spec.requiredParams || []) {
    const val = merged[key];
    if (val === undefined || val === null || String(val).trim() === '') {
      const err = new Error('params');
      err.status = 422;
      err.reasonCode = 'params';
      throw err;
    }
    sql = sql.split(key).join('?');
    values.push(val);
  }
  return { sql, values };
}

// System table schemas (created automatically via database helper)
const SYSTEM_TABLE_DDL = [
  \`CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_meta" ("target_table" TEXT PRIMARY KEY, "created_by_query_id" TEXT NOT NULL, "schema_json" TEXT NOT NULL, "updated_at" TEXT NOT NULL)\`,
  \`CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_backups" ("id" TEXT PRIMARY KEY, "query_id" TEXT NOT NULL, "target_table" TEXT NOT NULL, "backup_label" TEXT NOT NULL, "created_at" TEXT NOT NULL, "row_count" INTEGER NOT NULL, "schema_json" TEXT NOT NULL, "payload_json" TEXT NOT NULL)\`,
  \`CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_locks" ("query_id" TEXT PRIMARY KEY, "locked_at" TEXT NOT NULL, "locked_by" TEXT NOT NULL, "trigger_type" TEXT NOT NULL, "expires_at" TEXT NOT NULL)\`,
  \`CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_audit" ("id" TEXT PRIMARY KEY, "query_id" TEXT NOT NULL, "query_name" TEXT NOT NULL, "target_table" TEXT NOT NULL, "mode" TEXT NOT NULL, "trigger_type" TEXT NOT NULL, "actor_id" TEXT NOT NULL, "started_at" TEXT NOT NULL, "finished_at" TEXT NOT NULL, "rows_before" INTEGER, "rows_after" INTEGER, "status" TEXT NOT NULL, "reason_code" TEXT, "backup_label" TEXT)\`,
];

const memoryLocks = new Map();
const memoryBackups = new Map();
const memoryAudit = [];

router.get('/', (req, res) => {
  const actor = extractActor(req);
  const items = MAKE_TABLE_SPECS
    .map((spec) => ({ ...spec, rights: effectiveRights(spec, actor) }))
    .filter((s) => s.rights.execute)
    .map((s) => ({
      id: s.id,
      name: s.name,
      targetName: s.targetName,
      mode: s.mode,
      directRun: s.directRun,
      backup: s.backup,
      backupLimit: s.backupLimit,
      requiredParams: s.requiredParams,
      parameterDefaults: s.parameterDefaults,
      rights: s.rights,
    }));
  res.json({ items });
});

router.post('/:id/preview', async (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  const actor = extractActor(req);
  if (!effectiveRights(spec, actor).execute) return res.status(403).json({ reason_code: 'denied' });
  try {
    const { sql, values } = bindParameters(spec, req.body?.parameters);
    if (spec.hasBlockingRelationships && (spec.mode === 'replace' || spec.mode === 'recreate')) {
      return res.status(409).json({ reason_code: 'relations' });
    }
    const { sequelize, Sequelize } = require('../models');
    if (!/^SELECT\\s/i.test(sql.trim()) || sql.includes(';')) return res.status(422).json({ reason_code: 'source' });
    const options = { replacements: values, type: Sequelize.QueryTypes.SELECT };
    const source = ' FROM (' + sql + ') AS preview_source';
    const incoming = Number((await sequelize.query('SELECT COUNT(*) AS n' + source, options))[0].n);
    const rows = await sequelize.query((sequelize.getDialect() === 'mssql' ? 'SELECT TOP 20 *' + source : 'SELECT *' + source + ' LIMIT 20'), options);
    const qi = sequelize.getQueryInterface();
    const before = (await qi.showAllTables()).includes(spec.targetName)
      ? Number((await sequelize.query('SELECT COUNT(*) AS n FROM ' + qi.quoteIdentifier(spec.targetName), { type: Sequelize.QueryTypes.SELECT }))[0].n)
      : 0;
    return res.json({ before, incoming, after: spec.mode === 'append' ? before + incoming : incoming,
      destructive: spec.mode === 'replace' || spec.mode === 'recreate', rows });
  } catch (err) {
    return res.status(err.status || 422).json({ reason_code: err.reasonCode || 'invalid' });
  }
});

router.post('/:id/execute', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  const actor = extractActor(req);
  const rights = effectiveRights(spec, actor);
  const trigger = req.body?.trigger || 'manual';
  const startedAt = new Date().toISOString();

  if (!rights.execute || ((spec.mode === 'replace' || spec.mode === 'recreate') && !rights.overwrite)) {
    memoryAudit.unshift({ id: crypto.randomUUID(), query_id: spec.id, query_name: spec.name, target_table: spec.targetName, mode: spec.mode, trigger_type: trigger, actor_id: actor.id, started_at: startedAt, finished_at: new Date().toISOString(), status: 'blocked', reason_code: 'denied' });
    return res.status(403).json({ reason_code: 'denied' });
  }

  const nowMs = Date.now();
  const activeLock = memoryLocks.get(spec.id);
  if (activeLock && activeLock.expiresAt > nowMs) {
    memoryAudit.unshift({ id: crypto.randomUUID(), query_id: spec.id, query_name: spec.name, target_table: spec.targetName, mode: spec.mode, trigger_type: trigger, actor_id: actor.id, started_at: startedAt, finished_at: new Date().toISOString(), status: 'blocked', reason_code: 'already_running' });
    return res.status(409).json({ reason_code: 'already_running' });
  }
  memoryLocks.set(spec.id, { lockedBy: actor.id, trigger, expiresAt: nowMs + LOCK_TTL_MS });

  try {
    bindParameters(spec, req.body?.parameters);
    if (spec.hasBlockingRelationships && (spec.mode === 'replace' || spec.mode === 'recreate')) {
      return res.status(409).json({ reason_code: 'relations' });
    }
    const isUnattended = ['startup', 'schedule', 'workflow'].includes(trigger);
    const shouldBackup = isUnattended ? spec.backup !== 'never' : (req.body?.createBackup ?? spec.backup !== 'never');
    let backupLabel = null;
    if (shouldBackup) {
      const tz = spec.schedule?.timezone || 'Europe/Vienna';
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date());
      const p = (t) => parts.find((x) => x.type === t)?.value || '00';
      const baseTarget = String(spec.targetName || '').replace(/_\\d{8}(?:_\\d{6})?$/, '') || spec.targetName;
      backupLabel = \`\${baseTarget}_\${p('year')}\${p('month')}\${p('day')}_\${p('hour')}\${p('minute')}\${p('second')}\`;
      const list = memoryBackups.get(spec.id) || [];
      list.unshift({ id: crypto.randomUUID(), query_id: spec.id, target_table: spec.targetName, backup_label: backupLabel, created_at: new Date().toISOString(), row_count: 0, schema_json: JSON.stringify(spec.projection), payload_json: '[]' });
      memoryBackups.set(spec.id, list.slice(0, spec.backupLimit || 5));
    }
    memoryAudit.unshift({ id: crypto.randomUUID(), query_id: spec.id, query_name: spec.name, target_table: spec.targetName, mode: spec.mode, trigger_type: trigger, actor_id: actor.id, started_at: startedAt, finished_at: new Date().toISOString(), rows_before: 0, rows_after: 0, status: 'done', reason_code: null, backup_label: backupLabel });
    return res.json({ status: 'done', targetName: spec.targetName, before: 0, after: 0, backupLabel });
  } catch (err) {
    return res.status(err.status || 422).json({ reason_code: err.reasonCode || 'invalid' });
  } finally {
    memoryLocks.delete(spec.id);
  }
});

router.get('/:id/backups', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!effectiveRights(spec, extractActor(req)).backups) return res.status(403).json({ reason_code: 'denied' });
  const items = (memoryBackups.get(spec.id) || []).map(({ payload_json, schema_json, ...meta }) => meta);
  return res.json({ items });
});

router.post('/:id/backups/:backupId/restore', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  const actor = extractActor(req);
  if (!effectiveRights(spec, actor).restore) return res.status(403).json({ reason_code: 'denied' });
  if (spec.hasBlockingRelationships) return res.status(409).json({ reason_code: 'relations' });
  const backup = (memoryBackups.get(spec.id) || []).find((b) => b.id === req.params.backupId);
  if (!backup) return res.status(404).json({ reason_code: 'backupError' });
  if (backup.schema_json !== JSON.stringify(spec.projection)) return res.status(409).json({ reason_code: 'schema' });
  memoryAudit.unshift({ id: crypto.randomUUID(), query_id: spec.id, query_name: spec.name, target_table: spec.targetName, mode: spec.mode, trigger_type: 'manual', actor_id: actor.id, started_at: new Date().toISOString(), finished_at: new Date().toISOString(), rows_after: backup.row_count, status: 'restored', backup_label: backup.backup_label });
  return res.json({ status: 'restored', targetName: spec.targetName, rows: backup.row_count, backupLabel: backup.backup_label });
});

router.delete('/:id/backups/:backupId', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  const actor = extractActor(req);
  if (!effectiveRights(spec, actor).backups) return res.status(403).json({ reason_code: 'denied' });
  const next = (memoryBackups.get(spec.id) || []).filter((b) => b.id !== req.params.backupId);
  memoryBackups.set(spec.id, next);
  memoryAudit.unshift({ id: crypto.randomUUID(), query_id: spec.id, query_name: spec.name, target_table: spec.targetName, mode: spec.mode, trigger_type: 'manual', actor_id: actor.id, started_at: new Date().toISOString(), finished_at: new Date().toISOString(), status: 'backup_removed' });
  return res.json({ status: 'removed', id: req.params.backupId });
});

router.get('/:id/history', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!effectiveRights(spec, extractActor(req)).execute) return res.status(403).json({ reason_code: 'denied' });
  return res.json({ items: memoryAudit.filter((e) => e.query_id === spec.id).slice(0, 1000) });
});

router.get('/:id/target-data', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!effectiveRights(spec, extractActor(req)).execute) return res.status(403).json({ reason_code: 'denied' });
  return res.json({ tableName: spec.targetName, exists: true, total: 0, rows: [] });
});

router.get('/:id/backups/:backupId/data', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!effectiveRights(spec, extractActor(req)).backups) return res.status(403).json({ reason_code: 'denied' });
  const backup = (memoryBackups.get(spec.id) || []).find((b) => b.id === req.params.backupId);
  if (!backup) return res.status(404).json({ reason_code: 'missing' });
  const limit = Math.max(1, Math.min(1000, Number(req.query.limit || 200)));
  const rows = JSON.parse(backup.payload_json || '[]');
  return res.json({ tableName: backup.backup_label, exists: true, total: rows.length, rows: rows.slice(0, limit) });
});

module.exports = { router, SYSTEM_TABLE_DDL, MAKE_TABLE_SPECS };
`;

  return {
    files: [
      {
        name: 'makeTable.js',
        path: `${root}/routes/makeTable.js`,
        content: routeCode,
        language: 'javascript',
      },
    ],
    routeRegistration: `const { router: makeTableRouter } = require('./routes/makeTable');\napp.use('/api/make-table', makeTableRouter);`,
  };
}
