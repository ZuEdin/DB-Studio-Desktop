import type { ActionQuery, BackendConfig, Criterion, Query, Table, VirtualFile } from '../../../types/index';
import { toBase64Utf8 } from './sharedSpec';
import {
  DOTNET_JWT_ACTOR_METHODS,
  LARAVEL_JWT_ACTOR_METHODS,
  NODE_JWT_ACTOR_HELPER,
  PYTHON_JWT_ACTOR_HELPER,
} from './jwtAuthSnippets';

const ALLOWED_OPERATORS = new Set(['=', '!=', '<>', '<', '<=', '>', '>=', 'LIKE', 'IS NULL', 'IS NOT NULL']);
const VALID_IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface SerializedActionCriterion {
  column: string;
  operator: string;
  value: string | number | null;
}

export interface SerializedActionAssignment {
  column: string;
  value: string | number | null;
}

export interface SerializedInsertMapping {
  sourceColumn: string;
  targetColumn: string;
}

export interface SerializedActionQuerySpec {
  id: string;
  type: ActionQuery['type'];
  name: string;
  targetTableId: string;
  targetTableName: string;
  sourceTableName?: string;
  allowAllRows: boolean;
  criteriaCount: number;
  criteria: SerializedActionCriterion[];
  assignments: SerializedActionAssignment[];
  insertColumns: SerializedInsertMapping[];
  supported: boolean;
  unsupportedReason?: string;
  backupLimit: number;
}

function parseScalarValue(raw: unknown): string | number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return raw;
  const s = String(raw).trim();
  if (s === '') return '';
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return s;
}

function resolveFieldName(table: Table | undefined, fieldIdOrName: string): string | null {
  if (!table) return null;
  const field = table.fields.find((f) => f.id === fieldIdOrName || f.name === fieldIdOrName);
  const resolved = field?.name ?? fieldIdOrName;
  return VALID_IDENT_RE.test(resolved) ? resolved : null;
}

export function extractActionQuerySpecs(tables: readonly Table[], queries: readonly Query[]): SerializedActionQuerySpec[] {
  const actions = queries.filter(
    (q): q is ActionQuery => q.type === 'INSERT' || q.type === 'UPDATE' || q.type === 'DELETE'
  );
  return actions.map((q) => {
    const target = tables.find((t) => t.id === q.targetTableId);
    const source = q.type === 'INSERT' ? tables.find((t) => t.id === q.sourceTableId) : undefined;
    const rawCriteria: Criterion[] = 'criteria' in q && Array.isArray(q.criteria) ? q.criteria : [];
    const allowAllRows = 'allowAllRows' in q ? Boolean(q.allowAllRows) : false;
    const targetTableName = target?.name ?? q.targetTableId;
    const sourceTableName = source?.name;

    let supported = VALID_IDENT_RE.test(targetTableName);
    let unsupportedReason: string | undefined = supported
      ? undefined
      : `Invalid target table identifier '${targetTableName}'`;

    const criteriaTable = q.type === 'INSERT' ? source : target;
    const criteria: SerializedActionCriterion[] = [];
    for (const c of rawCriteria) {
      const col = resolveFieldName(criteriaTable, c.fieldId);
      const op = String(c.operator || '=').trim().toUpperCase();
      if (!col || !ALLOWED_OPERATORS.has(op)) {
        supported = false;
        unsupportedReason = !col
          ? `Unknown or invalid criteria column '${c.fieldId}'`
          : `Unsupported criteria operator '${c.operator}'`;
        break;
      }
      criteria.push({
        column: col,
        operator: op === '<>' ? '!=' : op,
        value: op === 'IS NULL' || op === 'IS NOT NULL' ? null : parseScalarValue(c.value),
      });
    }

    const assignments: SerializedActionAssignment[] = [];
    if (q.type === 'UPDATE') {
      if (q.joinSource) {
        supported = false;
        unsupportedReason = 'UPDATE with joinSource is not implemented in generated backends yet';
      } else {
        const entries = Object.entries(q.updateMap || {});
        if (entries.length === 0) {
          supported = false;
          unsupportedReason = 'UPDATE query defines no column assignments';
        }
        for (const [fieldKey, val] of entries) {
          const col = resolveFieldName(target, fieldKey);
          if (!col) {
            supported = false;
            unsupportedReason = `Unknown or invalid UPDATE target column '${fieldKey}'`;
            break;
          }
          assignments.push({ column: col, value: parseScalarValue(val) });
        }
      }
    }

    const insertColumns: SerializedInsertMapping[] = [];
    if (q.type === 'INSERT') {
      if (!sourceTableName || !VALID_IDENT_RE.test(sourceTableName)) {
        supported = false;
        unsupportedReason = 'INSERT query references an unknown or invalid source table';
      } else {
        const entries = Object.entries(q.fieldMapping || {});
        if (entries.length === 0) {
          supported = false;
          unsupportedReason = 'INSERT query defines no field mapping';
        }
        for (const [targetKey, sourceKey] of entries) {
          const tCol = resolveFieldName(target, targetKey);
          const sCol = resolveFieldName(source, sourceKey);
          if (!tCol || !sCol) {
            supported = false;
            unsupportedReason = `Invalid INSERT field mapping '${targetKey}' <- '${sourceKey}'`;
            break;
          }
          insertColumns.push({ targetColumn: tCol, sourceColumn: sCol });
        }
      }
    }

    return {
      id: q.id,
      type: q.type,
      name: q.name,
      targetTableId: q.targetTableId,
      targetTableName,
      sourceTableName,
      allowAllRows,
      criteriaCount: rawCriteria.length,
      criteria,
      assignments,
      insertColumns,
      supported,
      unsupportedReason,
      backupLimit: 5,
    };
  });
}

export function generatePythonActionQueryFiles(
  root: string,
  tables: readonly Table[],
  queries: readonly Query[]
): { files: VirtualFile[]; routerImport: string; routerInclude: string } {
  const specs = extractActionQuerySpecs(tables, queries);
  if (specs.length === 0) return { files: [], routerImport: '', routerInclude: '' };

  const specsJson = JSON.stringify(specs, null, 2);
  const content = `import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from config.database import get_db

router = APIRouter(prefix="/api/action-queries", tags=["ActionQueries"])

ACTION_SPECS: List[Dict[str, Any]] = json.loads(r'''${specsJson}''')
SPEC_BY_ID: Dict[str, Dict[str, Any]] = {s["id"]: s for s in ACTION_SPECS}
IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ALLOWED_OPS = {"=", "!=", "<", "<=", ">", ">=", "LIKE", "IS NULL", "IS NOT NULL"}


class ActionRunRequest(BaseModel):
    parameters: Dict[str, Any] = {}
    dryRunVerified: bool = False
    createRowBackup: bool = True
    trigger: str = "manual"


def _quote_ident(name: str) -> str:
    if not IDENT_RE.match(name or ""):
        raise HTTPException(status_code=422, detail={"reason_code": "invalid_identifier"})
    return f'"{name}"'


${PYTHON_JWT_ACTOR_HELPER}


def _is_admin(request: Request) -> bool:
    return bool(_verify_jwt_actor(request).get("is_admin"))


def _backup_label(target_name: str) -> str:
    return f"{target_name}_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"


def _build_where(criteria: List[Dict[str, Any]], param_prefix: str = "w") -> Tuple[str, Dict[str, Any]]:
    if not criteria:
        return "", {}
    parts: List[str] = []
    params: Dict[str, Any] = {}
    for idx, c in enumerate(criteria):
        col = _quote_ident(c["column"])
        op = str(c["operator"]).upper()
        if op not in ALLOWED_OPS:
            raise HTTPException(status_code=501, detail={"reason_code": "not_implemented"})
        if op in ("IS NULL", "IS NOT NULL"):
            parts.append(f"{col} {op}")
        else:
            key = f"{param_prefix}{idx}"
            parts.append(f"{col} {op} :{key}")
            params[key] = c.get("value")
    return " WHERE " + " AND ".join(parts), params


@router.get("")
async def list_action_queries():
    return {"items": ACTION_SPECS}


@router.post("/{query_id}/preview")
async def preview_action_query(query_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    if not _is_admin(request):
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    if not spec.get("supported", False):
        raise HTTPException(status_code=501, detail={"reason_code": "not_implemented", "message": spec.get("unsupportedReason")})
    if spec["type"] in ("UPDATE", "DELETE") and spec["criteriaCount"] == 0 and not spec["allowAllRows"]:
        raise HTTPException(status_code=422, detail={"reason_code": "all"})

    count_table = spec["sourceTableName"] if spec["type"] == "INSERT" else spec["targetTableName"]
    where_sql, params = _build_where(spec.get("criteria") or [])
    res = await db.execute(text(f"SELECT COUNT(*) FROM {_quote_ident(count_table)}{where_sql}"), params)
    affected = int(res.scalar() or 0)
    return {
        "id": spec["id"],
        "type": spec["type"],
        "targetTable": spec["targetTableName"],
        "dryRunOk": True,
        "affectedRows": affected,
    }


@router.post("/{query_id}/execute")
async def execute_action_query_endpoint(query_id: str, body: ActionRunRequest, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    if not _is_admin(request):
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    if not spec.get("supported", False):
        raise HTTPException(status_code=501, detail={"reason_code": "not_implemented", "message": spec.get("unsupportedReason")})
    if not body.dryRunVerified:
        raise HTTPException(status_code=422, detail={"reason_code": "preview_required"})
    if spec["type"] in ("UPDATE", "DELETE") and spec["criteriaCount"] == 0 and not spec["allowAllRows"]:
        raise HTTPException(status_code=422, detail={"reason_code": "all"})

    target_ident = _quote_ident(spec["targetTableName"])
    where_sql, where_params = _build_where(spec.get("criteria") or [], "w")
    backup_label = _backup_label(spec["targetTableName"]) if (body.createRowBackup and spec["type"] in ("UPDATE", "DELETE")) else None
    now_iso = datetime.now(timezone.utc).isoformat()

    try:
        before_res = await db.execute(text(f"SELECT COUNT(*) FROM {target_ident}"))
        rows_before = int(before_res.scalar() or 0)

        if backup_label:
            backup_ident = _quote_ident(backup_label)
            await db.execute(text(f"CREATE TABLE {backup_ident} AS SELECT * FROM {target_ident}{where_sql}"), where_params)

        affected_rows = 0
        if spec["type"] == "DELETE":
            exec_res = await db.execute(text(f"DELETE FROM {target_ident}{where_sql}"), where_params)
            affected_rows = int(exec_res.rowcount or 0)
        elif spec["type"] == "UPDATE":
            assignments = spec.get("assignments") or []
            set_parts: List[str] = []
            exec_params: Dict[str, Any] = dict(where_params)
            for idx, item in enumerate(assignments):
                k = f"s{idx}"
                set_parts.append(f"{_quote_ident(item['column'])} = :{k}")
                exec_params[k] = item.get("value")
            exec_res = await db.execute(text(f"UPDATE {target_ident} SET {', '.join(set_parts)}{where_sql}"), exec_params)
            affected_rows = int(exec_res.rowcount or 0)
        elif spec["type"] == "INSERT":
            cols = spec.get("insertColumns") or []
            src_ident = _quote_ident(spec["sourceTableName"])
            t_cols = ", ".join(_quote_ident(c["targetColumn"]) for c in cols)
            s_cols = ", ".join(_quote_ident(c["sourceColumn"]) for c in cols)
            exec_res = await db.execute(
                text(f"INSERT INTO {target_ident} ({t_cols}) SELECT {s_cols} FROM {src_ident}{where_sql}"),
                where_params,
            )
            affected_rows = int(exec_res.rowcount or 0)
        else:
            raise HTTPException(status_code=501, detail={"reason_code": "not_implemented"})

        after_res = await db.execute(text(f"SELECT COUNT(*) FROM {target_ident}"))
        rows_after = int(after_res.scalar() or 0)

        await db.execute(text("""
            CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_audit" (
                "id" TEXT PRIMARY KEY, "query_id" TEXT NOT NULL, "query_name" TEXT NOT NULL,
                "target_table" TEXT NOT NULL, "mode" TEXT NOT NULL, "trigger_type" TEXT NOT NULL,
                "actor_id" TEXT NOT NULL, "started_at" TEXT NOT NULL, "finished_at" TEXT NOT NULL,
                "rows_before" INTEGER, "rows_after" INTEGER, "status" TEXT NOT NULL,
                "reason_code" TEXT, "backup_label" TEXT
            )
        """))
        await db.execute(text("""
            INSERT INTO "_dbstudio_make_table_audit"
            ("id", "query_id", "query_name", "target_table", "mode", "trigger_type", "actor_id",
             "started_at", "finished_at", "rows_before", "rows_after", "status", "reason_code", "backup_label")
            VALUES (:id, :qid, :qname, :target, :mode, :trigger, :actor, :started, :finished, :before, :after, 'done', NULL, :backup)
        """), {
            "id": str(uuid.uuid4()), "qid": spec["id"], "qname": spec["name"], "target": spec["targetTableName"],
            "mode": spec["type"].lower(), "trigger": body.trigger, "actor": request.headers.get("x-user-id") or "admin",
            "started": now_iso, "finished": datetime.now(timezone.utc).isoformat(),
            "before": rows_before, "after": rows_after, "backup": backup_label,
        })
        await db.commit()
    except HTTPException:
        await db.rollback()
        raise
    except Exception as exc:
        await db.rollback()
        raise HTTPException(status_code=500, detail={"reason_code": "execution_failed", "message": str(exc)})

    return {
        "status": "done",
        "id": spec["id"],
        "type": spec["type"],
        "affectedRows": affected_rows,
        "rowsBefore": rows_before,
        "rowsAfter": rows_after,
        "backupLabel": backup_label,
    }
`;

  return {
    files: [{ name: 'action_queries.py', path: `${root}/routers/action_queries.py`, content, language: 'python' }],
    routerImport: 'from routers.action_queries import router as actionQueriesRouter',
    routerInclude: 'app.include_router(actionQueriesRouter)',
  };
}

export function generateNodeActionQueryFiles(
  root: string,
  tables: readonly Table[],
  queries: readonly Query[]
): { files: VirtualFile[]; routeRegistration: string } {
  const specs = extractActionQuerySpecs(tables, queries);
  if (specs.length === 0) return { files: [], routeRegistration: '' };

  const content = `const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const ACTION_SPECS = ${JSON.stringify(specs, null, 2)};
const SPEC_BY_ID = new Map(ACTION_SPECS.map((s) => [s.id, s]));
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ALLOWED_OPS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE', 'IS NULL', 'IS NOT NULL']);

function quoteIdent(name) {
  if (!IDENT_RE.test(String(name || ''))) {
    const err = new Error('invalid_identifier');
    err.status = 422;
    throw err;
  }
  return \`"\${name}"\`;
}

${NODE_JWT_ACTOR_HELPER}

function isAdmin(req) {
  return verifyJwtActor(req).isAdmin;
}

function backupLabel(targetName) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return \`\${targetName}_\${d.getUTCFullYear()}\${p(d.getUTCMonth() + 1)}\${p(d.getUTCDate())}_\${p(d.getUTCHours())}\${p(d.getUTCMinutes())}\${p(d.getUTCSeconds())}\`;
}

function buildWhere(criteria) {
  if (!Array.isArray(criteria) || criteria.length === 0) return { sql: '', values: [] };
  const parts = [];
  const values = [];
  for (const c of criteria) {
    const col = quoteIdent(c.column);
    const op = String(c.operator || '=').toUpperCase();
    if (!ALLOWED_OPS.has(op)) {
      const err = new Error('not_implemented');
      err.status = 501;
      throw err;
    }
    if (op === 'IS NULL' || op === 'IS NOT NULL') {
      parts.push(\`\${col} \${op}\`);
    } else {
      parts.push(\`\${col} \${op} ?\`);
      values.push(c.value);
    }
  }
  return { sql: ' WHERE ' + parts.join(' AND '), values };
}

router.get('/', (_req, res) => res.json({ items: ACTION_SPECS }));

router.post('/:id/preview', async (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!isAdmin(req)) return res.status(403).json({ reason_code: 'denied' });
  if (!spec.supported) return res.status(501).json({ reason_code: 'not_implemented', message: spec.unsupportedReason });
  if ((spec.type === 'UPDATE' || spec.type === 'DELETE') && spec.criteriaCount === 0 && !spec.allowAllRows) {
    return res.status(422).json({ reason_code: 'all' });
  }
  try {
    const { sequelize, Sequelize } = require('../models');
    const countTable = spec.type === 'INSERT' ? spec.sourceTableName : spec.targetTableName;
    const where = buildWhere(spec.criteria);
    const rows = await sequelize.query(
      \`SELECT COUNT(*) AS n FROM \${quoteIdent(countTable)}\${where.sql}\`,
      { replacements: where.values, type: Sequelize.QueryTypes.SELECT }
    );
    const affectedRows = Number(rows?.[0]?.n ?? 0);
    return res.json({ id: spec.id, type: spec.type, targetTable: spec.targetTableName, dryRunOk: true, affectedRows });
  } catch (err) {
    return res.status(err.status || 500).json({ reason_code: err.status === 501 ? 'not_implemented' : 'preview_failed', message: err.message });
  }
});

router.post('/:id/execute', async (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!isAdmin(req)) return res.status(403).json({ reason_code: 'denied' });
  if (!spec.supported) return res.status(501).json({ reason_code: 'not_implemented', message: spec.unsupportedReason });
  if (!req.body?.dryRunVerified) return res.status(422).json({ reason_code: 'preview_required' });
  if ((spec.type === 'UPDATE' || spec.type === 'DELETE') && spec.criteriaCount === 0 && !spec.allowAllRows) {
    return res.status(422).json({ reason_code: 'all' });
  }

  const label = (req.body?.createRowBackup !== false && (spec.type === 'UPDATE' || spec.type === 'DELETE'))
    ? backupLabel(spec.targetTableName)
    : null;
  const startedAt = new Date().toISOString();

  try {
    const { sequelize, Sequelize } = require('../models');
    const targetIdent = quoteIdent(spec.targetTableName);
    const where = buildWhere(spec.criteria);

    const outcome = await sequelize.transaction(async (transaction) => {
      const beforeRows = await sequelize.query(
        \`SELECT COUNT(*) AS n FROM \${targetIdent}\`,
        { type: Sequelize.QueryTypes.SELECT, transaction }
      );
      const rowsBefore = Number(beforeRows?.[0]?.n ?? 0);

      if (label) {
        await sequelize.query(
          \`CREATE TABLE \${quoteIdent(label)} AS SELECT * FROM \${targetIdent}\${where.sql}\`,
          { replacements: where.values, transaction }
        );
      }

      if (spec.type === 'DELETE') {
        await sequelize.query(\`DELETE FROM \${targetIdent}\${where.sql}\`, { replacements: where.values, transaction });
      } else if (spec.type === 'UPDATE') {
        const setParts = spec.assignments.map((a) => \`\${quoteIdent(a.column)} = ?\`);
        const setVals = spec.assignments.map((a) => a.value);
        await sequelize.query(
          \`UPDATE \${targetIdent} SET \${setParts.join(', ')}\${where.sql}\`,
          { replacements: [...setVals, ...where.values], transaction }
        );
      } else if (spec.type === 'INSERT') {
        const tCols = spec.insertColumns.map((c) => quoteIdent(c.targetColumn)).join(', ');
        const sCols = spec.insertColumns.map((c) => quoteIdent(c.sourceColumn)).join(', ');
        await sequelize.query(
          \`INSERT INTO \${targetIdent} (\${tCols}) SELECT \${sCols} FROM \${quoteIdent(spec.sourceTableName)}\${where.sql}\`,
          { replacements: where.values, transaction }
        );
      } else {
        const err = new Error('not_implemented');
        err.status = 501;
        throw err;
      }

      const afterRows = await sequelize.query(
        \`SELECT COUNT(*) AS n FROM \${targetIdent}\`,
        { type: Sequelize.QueryTypes.SELECT, transaction }
      );
      const rowsAfter = Number(afterRows?.[0]?.n ?? 0);

      await sequelize.query(
        \`CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_audit" ("id" TEXT PRIMARY KEY, "query_id" TEXT NOT NULL, "query_name" TEXT NOT NULL, "target_table" TEXT NOT NULL, "mode" TEXT NOT NULL, "trigger_type" TEXT NOT NULL, "actor_id" TEXT NOT NULL, "started_at" TEXT NOT NULL, "finished_at" TEXT NOT NULL, "rows_before" INTEGER, "rows_after" INTEGER, "status" TEXT NOT NULL, "reason_code" TEXT, "backup_label" TEXT)\`,
        { transaction }
      );
      await sequelize.query(
        \`INSERT INTO "_dbstudio_make_table_audit" ("id","query_id","query_name","target_table","mode","trigger_type","actor_id","started_at","finished_at","rows_before","rows_after","status","reason_code","backup_label") VALUES (?,?,?,?,?,?,?,?,?,?,?,'done',NULL,?)\`,
        {
          replacements: [
            crypto.randomUUID(), spec.id, spec.name, spec.targetTableName, spec.type.toLowerCase(),
            req.body?.trigger || 'manual', String(req.headers['x-user-id'] || 'admin'),
            startedAt, new Date().toISOString(), rowsBefore, rowsAfter, label,
          ],
          transaction,
        }
      );

      return { rowsBefore, rowsAfter, affectedRows: Math.abs(rowsBefore - rowsAfter) };
    });

    return res.json({ status: 'done', id: spec.id, type: spec.type, ...outcome, backupLabel: label });
  } catch (err) {
    return res.status(err.status || 500).json({ reason_code: err.status === 501 ? 'not_implemented' : 'execution_failed', message: err.message });
  }
});

module.exports = { router, ACTION_SPECS };
`;

  return {
    files: [{ name: 'actionQueries.js', path: `${root}/routes/actionQueries.js`, content, language: 'javascript' }],
    routeRegistration: `const { router: actionQueriesRouter } = require('./routes/actionQueries');\napp.use('/api/action-queries', actionQueriesRouter);`,
  };
}

export function generateLaravelActionQueryFiles(
  root: string,
  tables: readonly Table[],
  queries: readonly Query[]
): { files: VirtualFile[]; apiRouteSnippet: string } {
  const specs = extractActionQuerySpecs(tables, queries);
  if (specs.length === 0) return { files: [], apiRouteSnippet: '' };

  const specsB64 = toBase64Utf8(JSON.stringify(specs));
  const content = `<?php

namespace App\\Http\\Controllers;

use Carbon\\Carbon;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Str;

class ActionQueryController extends Controller
{
    private const SPECS_B64 = '${specsB64}';
    private const ALLOWED_OPS = ['=', '!=', '<', '<=', '>', '>=', 'LIKE', 'IS NULL', 'IS NOT NULL'];

    private function specs(): array { return json_decode(base64_decode(self::SPECS_B64), true) ?: []; }
    private function findSpec(string $id): ?array {
        foreach ($this->specs() as $s) if (($s['id'] ?? '') === $id) return $s;
        return null;
    }
    private function quoteIdent(string $name): string {
        if (!preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $name)) {
            abort(422, 'invalid_identifier');
        }
        return '"' . $name . '"';
    }
${LARAVEL_JWT_ACTOR_METHODS}

    private function isAdmin(Request $request): bool {
        return !empty($this->verifyJwtActor($request)['is_admin']);
    }
    private function buildWhere(array $criteria): array {
        if (count($criteria) === 0) return ['', []];
        $parts = [];
        $bindings = [];
        foreach ($criteria as $c) {
            $col = $this->quoteIdent((string) ($c['column'] ?? ''));
            $op = strtoupper((string) ($c['operator'] ?? '='));
            if (!in_array($op, self::ALLOWED_OPS, true)) {
                abort(501, 'not_implemented');
            }
            if ($op === 'IS NULL' || $op === 'IS NOT NULL') {
                $parts[] = $col . ' ' . $op;
            } else {
                $parts[] = $col . ' ' . $op . ' ?';
                $bindings[] = $c['value'] ?? null;
            }
        }
        return [' WHERE ' . implode(' AND ', $parts), $bindings];
    }

    public function index() { return response()->json(['items' => $this->specs()]); }

    public function preview(Request $request, string $id) {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->isAdmin($request)) return response()->json(['reason_code' => 'denied'], 403);
        if (empty($spec['supported'])) return response()->json(['reason_code' => 'not_implemented', 'message' => $spec['unsupportedReason'] ?? null], 501);
        if (in_array($spec['type'], ['UPDATE', 'DELETE'], true) && ($spec['criteriaCount'] ?? 0) === 0 && empty($spec['allowAllRows'])) {
            return response()->json(['reason_code' => 'all'], 422);
        }
        $countTable = $spec['type'] === 'INSERT' ? $spec['sourceTableName'] : $spec['targetTableName'];
        [$whereSql, $bindings] = $this->buildWhere($spec['criteria'] ?? []);
        $row = DB::selectOne('SELECT COUNT(*) AS n FROM ' . $this->quoteIdent($countTable) . $whereSql, $bindings);
        $affected = (int) ($row->n ?? 0);
        return response()->json(['id' => $spec['id'], 'type' => $spec['type'], 'targetTable' => $spec['targetTableName'], 'dryRunOk' => true, 'affectedRows' => $affected]);
    }

    public function execute(Request $request, string $id) {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->isAdmin($request)) return response()->json(['reason_code' => 'denied'], 403);
        if (empty($spec['supported'])) return response()->json(['reason_code' => 'not_implemented', 'message' => $spec['unsupportedReason'] ?? null], 501);
        if (!$request->boolean('dryRunVerified', false)) return response()->json(['reason_code' => 'preview_required'], 422);
        if (in_array($spec['type'], ['UPDATE', 'DELETE'], true) && ($spec['criteriaCount'] ?? 0) === 0 && empty($spec['allowAllRows'])) {
            return response()->json(['reason_code' => 'all'], 422);
        }
        $createBackup = $request->boolean('createRowBackup', true);
        $backupLabel = ($createBackup && in_array($spec['type'], ['UPDATE', 'DELETE'], true))
            ? $spec['targetTableName'] . '_' . Carbon::now('UTC')->format('Ymd_His')
            : null;
        $startedAt = Carbon::now('UTC')->toIso8601String();
        $targetIdent = $this->quoteIdent($spec['targetTableName']);
        [$whereSql, $whereBindings] = $this->buildWhere($spec['criteria'] ?? []);

        try {
            $outcome = DB::transaction(function () use ($spec, $targetIdent, $whereSql, $whereBindings, $backupLabel, $startedAt, $request) {
                $rowsBefore = (int) (DB::selectOne('SELECT COUNT(*) AS n FROM ' . $targetIdent)->n ?? 0);

                if ($backupLabel !== null) {
                    $backupIdent = $this->quoteIdent($backupLabel);
                    DB::statement('CREATE TABLE ' . $backupIdent . ' AS SELECT * FROM ' . $targetIdent . $whereSql, $whereBindings);
                }

                $affectedRows = 0;
                if ($spec['type'] === 'DELETE') {
                    $affectedRows = DB::delete('DELETE FROM ' . $targetIdent . $whereSql, $whereBindings);
                } elseif ($spec['type'] === 'UPDATE') {
                    $setParts = [];
                    $setBindings = [];
                    foreach (($spec['assignments'] ?? []) as $a) {
                        $setParts[] = $this->quoteIdent((string) $a['column']) . ' = ?';
                        $setBindings[] = $a['value'] ?? null;
                    }
                    $affectedRows = DB::update(
                        'UPDATE ' . $targetIdent . ' SET ' . implode(', ', $setParts) . $whereSql,
                        array_merge($setBindings, $whereBindings)
                    );
                } elseif ($spec['type'] === 'INSERT') {
                    $srcIdent = $this->quoteIdent((string) $spec['sourceTableName']);
                    $tCols = implode(', ', array_map(fn($c) => $this->quoteIdent((string) $c['targetColumn']), $spec['insertColumns'] ?? []));
                    $sCols = implode(', ', array_map(fn($c) => $this->quoteIdent((string) $c['sourceColumn']), $spec['insertColumns'] ?? []));
                    DB::statement('INSERT INTO ' . $targetIdent . ' (' . $tCols . ') SELECT ' . $sCols . ' FROM ' . $srcIdent . $whereSql, $whereBindings);
                }

                $rowsAfter = (int) (DB::selectOne('SELECT COUNT(*) AS n FROM ' . $targetIdent)->n ?? 0);
                if ($spec['type'] === 'INSERT') {
                    $affectedRows = max(0, $rowsAfter - $rowsBefore);
                }

                DB::statement('CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_audit" ("id" TEXT PRIMARY KEY, "query_id" TEXT NOT NULL, "query_name" TEXT NOT NULL, "target_table" TEXT NOT NULL, "mode" TEXT NOT NULL, "trigger_type" TEXT NOT NULL, "actor_id" TEXT NOT NULL, "started_at" TEXT NOT NULL, "finished_at" TEXT NOT NULL, "rows_before" INTEGER, "rows_after" INTEGER, "status" TEXT NOT NULL, "reason_code" TEXT, "backup_label" TEXT)');
                DB::insert(
                    'INSERT INTO "_dbstudio_make_table_audit" ("id","query_id","query_name","target_table","mode","trigger_type","actor_id","started_at","finished_at","rows_before","rows_after","status","reason_code","backup_label") VALUES (?,?,?,?,?,?,?,?,?,?,?,\'done\',NULL,?)',
                    [(string) Str::uuid(), $spec['id'], $spec['name'], $spec['targetTableName'], strtolower($spec['type']), (string) $request->input('trigger', 'manual'), (string) ($request->header('X-User-Id') ?: 'admin'), $startedAt, Carbon::now('UTC')->toIso8601String(), $rowsBefore, $rowsAfter, $backupLabel]
                );

                return ['rowsBefore' => $rowsBefore, 'rowsAfter' => $rowsAfter, 'affectedRows' => $affectedRows];
            });

            return response()->json(array_merge(['status' => 'done', 'id' => $spec['id'], 'type' => $spec['type'], 'backupLabel' => $backupLabel], $outcome));
        } catch (\\Throwable $e) {
            return response()->json(['reason_code' => 'execution_failed', 'message' => $e->getMessage()], 500);
        }
    }
}
`;

  const apiRouteSnippet = `
// Saved Action Queries (INSERT / UPDATE / DELETE with mandatory dry-run & row backup)
Route::prefix('action-queries')->group(function () {
    Route::get('/', [\\App\\Http\\Controllers\\ActionQueryController::class, 'index']);
    Route::post('/{id}/preview', [\\App\\Http\\Controllers\\ActionQueryController::class, 'preview']);
    Route::post('/{id}/execute', [\\App\\Http\\Controllers\\ActionQueryController::class, 'execute']);
});
`;

  return {
    files: [{ name: 'ActionQueryController.php', path: `${root}/app/Http/Controllers/ActionQueryController.php`, content, language: 'php' }],
    apiRouteSnippet,
  };
}

export function generateDotNetActionQueryFiles(
  root: string,
  safeNamespace: string,
  tables: readonly Table[],
  queries: readonly Query[],
  _config: BackendConfig
): VirtualFile[] {
  const specs = extractActionQuerySpecs(tables, queries);
  if (specs.length === 0) return [];

  const specsB64 = toBase64Utf8(JSON.stringify(specs));
  const content = `using System;
using System.Collections.Generic;
using System.Data.Common;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using ${safeNamespace}.Data;

namespace ${safeNamespace}.Controllers
{
    [ApiController]
    [Route("api/action-queries")]
    public class ActionQueryController : ControllerBase
    {
        private const string SpecsB64 = "${specsB64}";
        private static readonly Regex IdentRegex = new(@"^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.Compiled);
        private static readonly HashSet<string> AllowedOps = new(StringComparer.OrdinalIgnoreCase)
            { "=", "!=", "<", "<=", ">", ">=", "LIKE", "IS NULL", "IS NOT NULL" };

        private readonly AppDbContext _db;
        public ActionQueryController(AppDbContext db) => _db = db;

        public record ActionRunBody(bool DryRunVerified, bool CreateRowBackup = true, string? Trigger = "manual");

        private List<JsonElement> LoadSpecs() =>
            JsonSerializer.Deserialize<List<JsonElement>>(Encoding.UTF8.GetString(Convert.FromBase64String(SpecsB64))) ?? new();

        private JsonElement? FindSpec(string id) =>
            LoadSpecs().FirstOrDefault(s => s.GetProperty("id").GetString() == id) is { ValueKind: JsonValueKind.Object } el ? el : null;

        private static string QuoteIdent(string name)
        {
            if (!IdentRegex.IsMatch(name ?? "")) throw new InvalidOperationException("invalid_identifier");
            return $"\\"{name}\\"";
        }

        private static object? ExtractScalar(JsonElement el) => el.ValueKind switch
        {
            JsonValueKind.Null or JsonValueKind.Undefined => DBNull.Value,
            JsonValueKind.Number => el.TryGetInt64(out var l) ? l : el.GetDouble(),
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            _ => el.GetString() ?? ""
        };

        private static (string WhereSql, List<(string Name, object? Value)> Params) BuildWhere(JsonElement spec, string prefix = "w")
        {
            var parts = new List<string>();
            var parameters = new List<(string, object?)>();
            if (!spec.TryGetProperty("criteria", out var arr) || arr.ValueKind != JsonValueKind.Array)
                return ("", parameters);

            int idx = 0;
            foreach (var c in arr.EnumerateArray())
            {
                var col = QuoteIdent(c.GetProperty("column").GetString() ?? "");
                var op = (c.GetProperty("operator").GetString() ?? "=").ToUpperInvariant();
                if (!AllowedOps.Contains(op)) throw new NotSupportedException("not_implemented");
                if (op is "IS NULL" or "IS NOT NULL")
                {
                    parts.Add($"{col} {op}");
                }
                else
                {
                    var pName = $"@{prefix}{idx++}";
                    parts.Add($"{col} {op} {pName}");
                    parameters.Add((pName, c.TryGetProperty("value", out var v) ? ExtractScalar(v) : DBNull.Value));
                }
            }
            return parts.Count == 0 ? ("", parameters) : (" WHERE " + string.Join(" AND ", parts), parameters);
        }

        private static DbCommand CreateCommand(DbConnection conn, DbTransaction? tx, string sql, IEnumerable<(string Name, object? Value)> parameters)
        {
            var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = sql;
            foreach (var (name, val) in parameters)
            {
                var p = cmd.CreateParameter();
                p.ParameterName = name;
                p.Value = val ?? DBNull.Value;
                cmd.Parameters.Add(p);
            }
            return cmd;
        }

${DOTNET_JWT_ACTOR_METHODS}

        private bool IsAdmin() => VerifyJwtActor().IsAdmin;

        [HttpGet]
        public IActionResult List() => Ok(new { items = LoadSpecs() });

        [HttpPost("{id}/preview")]
        public async Task<IActionResult> Preview(string id)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!IsAdmin()) return StatusCode(403, new { reason_code = "denied" });
            var spec = specOpt.Value;
            if (!spec.TryGetProperty("supported", out var sup) || !sup.GetBoolean())
                return StatusCode(501, new { reason_code = "not_implemented" });
            var type = spec.GetProperty("type").GetString();
            if (type is "UPDATE" or "DELETE" && spec.GetProperty("criteriaCount").GetInt32() == 0 && !spec.GetProperty("allowAllRows").GetBoolean())
                return UnprocessableEntity(new { reason_code = "all" });

            var countTable = type == "INSERT"
                ? spec.GetProperty("sourceTableName").GetString() ?? ""
                : spec.GetProperty("targetTableName").GetString() ?? "";
            var (whereSql, whereParams) = BuildWhere(spec);

            await _db.Database.OpenConnectionAsync();
            await using var cmd = CreateCommand(_db.Database.GetDbConnection(), null, $"SELECT COUNT(*) FROM {QuoteIdent(countTable)}{whereSql}", whereParams);
            var affected = Convert.ToInt64(await cmd.ExecuteScalarAsync() ?? 0L);

            return Ok(new { id, type, targetTable = spec.GetProperty("targetTableName").GetString(), dryRunOk = true, affectedRows = affected });
        }

        [HttpPost("{id}/execute")]
        public async Task<IActionResult> Execute(string id, [FromBody] ActionRunBody? body)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!IsAdmin()) return StatusCode(403, new { reason_code = "denied" });
            var spec = specOpt.Value;
            if (!spec.TryGetProperty("supported", out var sup) || !sup.GetBoolean())
                return StatusCode(501, new { reason_code = "not_implemented" });
            if (body?.DryRunVerified != true) return UnprocessableEntity(new { reason_code = "preview_required" });
            var type = spec.GetProperty("type").GetString();
            if (type is "UPDATE" or "DELETE" && spec.GetProperty("criteriaCount").GetInt32() == 0 && !spec.GetProperty("allowAllRows").GetBoolean())
                return UnprocessableEntity(new { reason_code = "all" });

            var target = spec.GetProperty("targetTableName").GetString() ?? "";
            var targetIdent = QuoteIdent(target);
            var (whereSql, whereParams) = BuildWhere(spec);
            var backupLabel = type is "UPDATE" or "DELETE" && body.CreateRowBackup
                ? $"{target}_{DateTime.UtcNow:yyyyMMdd_HHmmss}"
                : null;
            var startedAt = DateTime.UtcNow.ToString("O");

            await _db.Database.OpenConnectionAsync();
            await using var efTx = await _db.Database.BeginTransactionAsync();
            var conn = _db.Database.GetDbConnection();
            var dbTx = efTx.GetDbTransaction();

            try
            {
                long rowsBefore;
                await using (var beforeCmd = CreateCommand(conn, dbTx, $"SELECT COUNT(*) FROM {targetIdent}", Array.Empty<(string, object?)>()))
                    rowsBefore = Convert.ToInt64(await beforeCmd.ExecuteScalarAsync() ?? 0L);

                if (backupLabel is not null)
                {
                    await using var bkCmd = CreateCommand(conn, dbTx, $"CREATE TABLE {QuoteIdent(backupLabel)} AS SELECT * FROM {targetIdent}{whereSql}", whereParams);
                    await bkCmd.ExecuteNonQueryAsync();
                }

                int affectedRows;
                if (type == "DELETE")
                {
                    await using var delCmd = CreateCommand(conn, dbTx, $"DELETE FROM {targetIdent}{whereSql}", whereParams);
                    affectedRows = await delCmd.ExecuteNonQueryAsync();
                }
                else if (type == "UPDATE")
                {
                    var setParts = new List<string>();
                    var allParams = new List<(string, object?)>();
                    int sIdx = 0;
                    foreach (var a in spec.GetProperty("assignments").EnumerateArray())
                    {
                        var pName = $"@s{sIdx++}";
                        setParts.Add($"{QuoteIdent(a.GetProperty("column").GetString() ?? "")} = {pName}");
                        allParams.Add((pName, a.TryGetProperty("value", out var v) ? ExtractScalar(v) : DBNull.Value));
                    }
                    allParams.AddRange(whereParams);
                    await using var updCmd = CreateCommand(conn, dbTx, $"UPDATE {targetIdent} SET {string.Join(", ", setParts)}{whereSql}", allParams);
                    affectedRows = await updCmd.ExecuteNonQueryAsync();
                }
                else if (type == "INSERT")
                {
                    var srcIdent = QuoteIdent(spec.GetProperty("sourceTableName").GetString() ?? "");
                    var tCols = new List<string>();
                    var sCols = new List<string>();
                    foreach (var c in spec.GetProperty("insertColumns").EnumerateArray())
                    {
                        tCols.Add(QuoteIdent(c.GetProperty("targetColumn").GetString() ?? ""));
                        sCols.Add(QuoteIdent(c.GetProperty("sourceColumn").GetString() ?? ""));
                    }
                    await using var insCmd = CreateCommand(conn, dbTx, $"INSERT INTO {targetIdent} ({string.Join(", ", tCols)}) SELECT {string.Join(", ", sCols)} FROM {srcIdent}{whereSql}", whereParams);
                    affectedRows = await insCmd.ExecuteNonQueryAsync();
                }
                else
                {
                    await efTx.RollbackAsync();
                    return StatusCode(501, new { reason_code = "not_implemented" });
                }

                long rowsAfter;
                await using (var afterCmd = CreateCommand(conn, dbTx, $"SELECT COUNT(*) FROM {targetIdent}", Array.Empty<(string, object?)>()))
                    rowsAfter = Convert.ToInt64(await afterCmd.ExecuteScalarAsync() ?? 0L);

                await using (var ddlCmd = CreateCommand(conn, dbTx,
                    "CREATE TABLE IF NOT EXISTS \\"_dbstudio_make_table_audit\\" (\\"id\\" TEXT PRIMARY KEY, \\"query_id\\" TEXT NOT NULL, \\"query_name\\" TEXT NOT NULL, \\"target_table\\" TEXT NOT NULL, \\"mode\\" TEXT NOT NULL, \\"trigger_type\\" TEXT NOT NULL, \\"actor_id\\" TEXT NOT NULL, \\"started_at\\" TEXT NOT NULL, \\"finished_at\\" TEXT NOT NULL, \\"rows_before\\" INTEGER, \\"rows_after\\" INTEGER, \\"status\\" TEXT NOT NULL, \\"reason_code\\" TEXT, \\"backup_label\\" TEXT)",
                    Array.Empty<(string, object?)>()))
                    await ddlCmd.ExecuteNonQueryAsync();

                await using (var audCmd = CreateCommand(conn, dbTx,
                    "INSERT INTO \\"_dbstudio_make_table_audit\\" (\\"id\\",\\"query_id\\",\\"query_name\\",\\"target_table\\",\\"mode\\",\\"trigger_type\\",\\"actor_id\\",\\"started_at\\",\\"finished_at\\",\\"rows_before\\",\\"rows_after\\",\\"status\\",\\"reason_code\\",\\"backup_label\\") VALUES (@a0,@a1,@a2,@a3,@a4,@a5,@a6,@a7,@a8,@a9,@a10,'done',NULL,@a11)",
                    new (string, object?)[] {
                        ("@a0", Guid.NewGuid().ToString()), ("@a1", id), ("@a2", spec.GetProperty("name").GetString() ?? ""),
                        ("@a3", target), ("@a4", (type ?? "").ToLowerInvariant()), ("@a5", body.Trigger ?? "manual"),
                        ("@a6", Request.Headers["X-User-Id"].FirstOrDefault() ?? "admin"), ("@a7", startedAt),
                        ("@a8", DateTime.UtcNow.ToString("O")), ("@a9", rowsBefore), ("@a10", rowsAfter), ("@a11", backupLabel)
                    }))
                    await audCmd.ExecuteNonQueryAsync();

                await efTx.CommitAsync();
                return Ok(new { status = "done", id, type, affectedRows, rowsBefore, rowsAfter, backupLabel });
            }
            catch (Exception ex)
            {
                await efTx.RollbackAsync();
                return StatusCode(500, new { reason_code = "execution_failed", message = ex.Message });
            }
        }
    }
}
`;

  return [{ name: 'ActionQueryController.cs', path: `${root}/Controllers/ActionQueryController.cs`, content, language: 'csharp' }];
}
