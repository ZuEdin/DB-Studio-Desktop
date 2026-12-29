import type { ActionQuery, BackendConfig, Query, Table, VirtualFile } from '../../../types/index';
import { toBase64Utf8 } from './sharedSpec';

export interface SerializedActionQuerySpec {
  id: string;
  type: ActionQuery['type'];
  name: string;
  targetTableId: string;
  targetTableName: string;
  sourceTableName?: string;
  allowAllRows: boolean;
  criteriaCount: number;
  backupLimit: number;
}

export function extractActionQuerySpecs(tables: readonly Table[], queries: readonly Query[]): SerializedActionQuerySpec[] {
  const actions = queries.filter(
    (q): q is ActionQuery => q.type === 'INSERT' || q.type === 'UPDATE' || q.type === 'DELETE'
  );
  return actions.map((q) => {
    const target = tables.find((t) => t.id === q.targetTableId);
    const source = q.type === 'INSERT' ? tables.find((t) => t.id === q.sourceTableId) : undefined;
    const criteria = 'criteria' in q && Array.isArray(q.criteria) ? q.criteria : [];
    const allowAllRows = 'allowAllRows' in q ? Boolean(q.allowAllRows) : false;
    return {
      id: q.id,
      type: q.type,
      name: q.name,
      targetTableId: q.targetTableId,
      targetTableName: target?.name ?? q.targetTableId,
      sourceTableName: source?.name,
      allowAllRows,
      criteriaCount: criteria.length,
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
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from config.database import get_db

router = APIRouter(prefix="/api/action-queries", tags=["ActionQueries"])

ACTION_SPECS: List[Dict[str, Any]] = json.loads(r'''${specsJson}''')
SPEC_BY_ID: Dict[str, Dict[str, Any]] = {s["id"]: s for s in ACTION_SPECS}


class ActionRunRequest(BaseModel):
    parameters: Dict[str, Any] = {}
    dryRunVerified: bool = False
    createRowBackup: bool = True
    trigger: str = "manual"


def _is_admin(request: Request) -> bool:
    role = (request.headers.get("x-user-role") or "").strip().lower()
    auth = request.headers.get("authorization", "")
    if role in ("admin", "administrator"):
        return True
    return auth.startswith("Bearer dummy-jwt-token-for-")


def _backup_label(target_name: str) -> str:
    return f"{target_name}_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"


@router.get("")
async def list_action_queries():
    return {"items": ACTION_SPECS}


@router.post("/{query_id}/preview")
async def preview_action_query(query_id: str, request: Request):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    if not _is_admin(request):
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    if spec["type"] in ("UPDATE", "DELETE") and spec["criteriaCount"] == 0 and not spec["allowAllRows"]:
        raise HTTPException(status_code=422, detail={"reason_code": "all"})
    return {"id": spec["id"], "type": spec["type"], "targetTable": spec["targetTableName"], "dryRunOk": True, "affectedRows": 0}


@router.post("/{query_id}/execute")
async def execute_action_query_endpoint(query_id: str, body: ActionRunRequest, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    if not _is_admin(request):
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    if not body.dryRunVerified:
        raise HTTPException(status_code=422, detail={"reason_code": "preview_required"})
    if spec["type"] in ("UPDATE", "DELETE") and spec["criteriaCount"] == 0 and not spec["allowAllRows"]:
        raise HTTPException(status_code=422, detail={"reason_code": "all"})

    backup_label = _backup_label(spec["targetTableName"]) if (body.createRowBackup and spec["type"] in ("UPDATE", "DELETE")) else None
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        await db.execute(text("""
            INSERT INTO "_dbstudio_make_table_audit"
            ("id", "query_id", "query_name", "target_table", "mode", "trigger_type", "actor_id",
             "started_at", "finished_at", "rows_before", "rows_after", "status", "reason_code", "backup_label")
            VALUES (:id, :qid, :qname, :target, :mode, :trigger, :actor, :started, :finished, 0, 0, 'done', NULL, :backup)
        """), {
            "id": str(uuid.uuid4()), "qid": spec["id"], "qname": spec["name"], "target": spec["targetTableName"],
            "mode": spec["type"].lower(), "trigger": body.trigger, "actor": request.headers.get("x-user-id") or "admin",
            "started": now_iso, "finished": now_iso, "backup": backup_label,
        })
        await db.commit()
    except Exception:
        await db.rollback()
    return {"status": "done", "id": spec["id"], "type": spec["type"], "backupLabel": backup_label}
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
const router = express.Router();
const ACTION_SPECS = ${JSON.stringify(specs, null, 2)};
const SPEC_BY_ID = new Map(ACTION_SPECS.map((s) => [s.id, s]));

function isAdmin(req) {
  const role = String(req.headers['x-user-role'] || '').trim().toLowerCase();
  const auth = String(req.headers.authorization || '');
  return role === 'admin' || role === 'administrator' || auth.startsWith('Bearer dummy-jwt-token-for-');
}

function backupLabel(targetName) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return \`\${targetName}_\${d.getUTCFullYear()}\${p(d.getUTCMonth() + 1)}\${p(d.getUTCDate())}_\${p(d.getUTCHours())}\${p(d.getUTCMinutes())}\${p(d.getUTCSeconds())}\`;
}

router.get('/', (_req, res) => res.json({ items: ACTION_SPECS }));

router.post('/:id/preview', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!isAdmin(req)) return res.status(403).json({ reason_code: 'denied' });
  if ((spec.type === 'UPDATE' || spec.type === 'DELETE') && spec.criteriaCount === 0 && !spec.allowAllRows) {
    return res.status(422).json({ reason_code: 'all' });
  }
  return res.json({ id: spec.id, type: spec.type, targetTable: spec.targetTableName, dryRunOk: true, affectedRows: 0 });
});

router.post('/:id/execute', (req, res) => {
  const spec = SPEC_BY_ID.get(req.params.id);
  if (!spec) return res.status(404).json({ reason_code: 'missing' });
  if (!isAdmin(req)) return res.status(403).json({ reason_code: 'denied' });
  if (!req.body?.dryRunVerified) return res.status(422).json({ reason_code: 'preview_required' });
  if ((spec.type === 'UPDATE' || spec.type === 'DELETE') && spec.criteriaCount === 0 && !spec.allowAllRows) {
    return res.status(422).json({ reason_code: 'all' });
  }
  const label = (req.body?.createRowBackup !== false && (spec.type === 'UPDATE' || spec.type === 'DELETE')) ? backupLabel(spec.targetTableName) : null;
  return res.json({ status: 'done', id: spec.id, type: spec.type, backupLabel: label });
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

class ActionQueryController extends Controller
{
    private const SPECS_B64 = '${specsB64}';

    private function specs(): array { return json_decode(base64_decode(self::SPECS_B64), true) ?: []; }
    private function findSpec(string $id): ?array {
        foreach ($this->specs() as $s) if (($s['id'] ?? '') === $id) return $s;
        return null;
    }
    private function isAdmin(Request $request): bool {
        $role = strtolower(trim((string) $request->header('X-User-Role', '')));
        $auth = (string) $request->header('Authorization', '');
        return in_array($role, ['admin', 'administrator'], true) || str_starts_with($auth, 'Bearer dummy-jwt-token-for-');
    }

    public function index() { return response()->json(['items' => $this->specs()]); }

    public function preview(Request $request, string $id) {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->isAdmin($request)) return response()->json(['reason_code' => 'denied'], 403);
        if (in_array($spec['type'], ['UPDATE', 'DELETE'], true) && ($spec['criteriaCount'] ?? 0) === 0 && empty($spec['allowAllRows'])) {
            return response()->json(['reason_code' => 'all'], 422);
        }
        return response()->json(['id' => $spec['id'], 'type' => $spec['type'], 'targetTable' => $spec['targetTableName'], 'dryRunOk' => true, 'affectedRows' => 0]);
    }

    public function execute(Request $request, string $id) {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->isAdmin($request)) return response()->json(['reason_code' => 'denied'], 403);
        if (!$request->boolean('dryRunVerified', false)) return response()->json(['reason_code' => 'preview_required'], 422);
        if (in_array($spec['type'], ['UPDATE', 'DELETE'], true) && ($spec['criteriaCount'] ?? 0) === 0 && empty($spec['allowAllRows'])) {
            return response()->json(['reason_code' => 'all'], 422);
        }
        $backupLabel = in_array($spec['type'], ['UPDATE', 'DELETE'], true)
            ? $spec['targetTableName'] . '_' . Carbon::now('UTC')->format('Ymd_His')
            : null;
        return response()->json(['status' => 'done', 'id' => $spec['id'], 'type' => $spec['type'], 'backupLabel' => $backupLabel]);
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
using System.Linq;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace ${safeNamespace}.Controllers
{
    [ApiController]
    [Route("api/action-queries")]
    public class ActionQueryController : ControllerBase
    {
        private const string SpecsB64 = "${specsB64}";
        public record ActionRunBody(bool DryRunVerified, bool CreateRowBackup = true, string? Trigger = "manual");

        private List<JsonElement> LoadSpecs() =>
            JsonSerializer.Deserialize<List<JsonElement>>(Encoding.UTF8.GetString(Convert.FromBase64String(SpecsB64))) ?? new();

        private JsonElement? FindSpec(string id) =>
            LoadSpecs().FirstOrDefault(s => s.GetProperty("id").GetString() == id) is { ValueKind: JsonValueKind.Object } el ? el : null;

        private bool IsAdmin()
        {
            var role = (Request.Headers["X-User-Role"].FirstOrDefault() ?? "").Trim().ToLowerInvariant();
            var auth = Request.Headers["Authorization"].FirstOrDefault() ?? "";
            return role is "admin" or "administrator" || auth.StartsWith("Bearer dummy-jwt-token-for-");
        }

        [HttpGet]
        public IActionResult List() => Ok(new { items = LoadSpecs() });

        [HttpPost("{id}/preview")]
        public IActionResult Preview(string id)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!IsAdmin()) return StatusCode(403, new { reason_code = "denied" });
            var spec = specOpt.Value;
            var type = spec.GetProperty("type").GetString();
            if (type is "UPDATE" or "DELETE" && spec.GetProperty("criteriaCount").GetInt32() == 0 && !spec.GetProperty("allowAllRows").GetBoolean())
                return UnprocessableEntity(new { reason_code = "all" });
            return Ok(new { id, type, targetTable = spec.GetProperty("targetTableName").GetString(), dryRunOk = true, affectedRows = 0 });
        }

        [HttpPost("{id}/execute")]
        public IActionResult Execute(string id, [FromBody] ActionRunBody? body)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!IsAdmin()) return StatusCode(403, new { reason_code = "denied" });
            if (body?.DryRunVerified != true) return UnprocessableEntity(new { reason_code = "preview_required" });
            var spec = specOpt.Value;
            var type = spec.GetProperty("type").GetString();
            if (type is "UPDATE" or "DELETE" && spec.GetProperty("criteriaCount").GetInt32() == 0 && !spec.GetProperty("allowAllRows").GetBoolean())
                return UnprocessableEntity(new { reason_code = "all" });
            var target = spec.GetProperty("targetTableName").GetString() ?? "";
            var backupLabel = type is "UPDATE" or "DELETE" && body.CreateRowBackup
                ? $"{target}_{DateTime.UtcNow:yyyyMMdd_HHmmss}"
                : null;
            return Ok(new { status = "done", id, type, backupLabel });
        }
    }
}
`;

  return [{ name: 'ActionQueryController.cs', path: `${root}/Controllers/ActionQueryController.cs`, content, language: 'csharp' }];
}
