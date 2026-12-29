import type { BackendConfig, Query, Relationship, Table, VirtualFile } from '../../../types/index';
import { extractMakeTableSpecs, sqlColumnTypeForDialect } from './sharedSpec';

/**
 * Generates FastAPI Make-Table router + transactional execution, locks, backups (_YYYYMMDD_HHMMSS),
 * restore verification, privacy-preserving audit log, and startup/schedule hooks.
 */
export function generatePythonMakeTableFiles(
  root: string,
  tables: readonly Table[],
  relationships: readonly Relationship[],
  queries: readonly Query[],
  config: BackendConfig
): { files: VirtualFile[]; routerImport: string; routerInclude: string; startupHook: string } {
  const specs = extractMakeTableSpecs(tables, relationships, queries, config.dbType);
  if (specs.length === 0) {
    return { files: [], routerImport: '', routerInclude: '', startupHook: '' };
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

  const specsJson = JSON.stringify(enrichedSpecs, null, 2);

  const routerContent = `import asyncio
import json
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from config.database import engine, get_db

router = APIRouter(prefix="/api/make-table", tags=["MakeTable"])

MAKE_TABLE_SPECS: List[Dict[str, Any]] = json.loads(r'''${specsJson}''')
SPEC_BY_ID: Dict[str, Dict[str, Any]] = {spec["id"]: spec for spec in MAKE_TABLE_SPECS}
LOCK_TTL_SECONDS = 600


class PreviewRequest(BaseModel):
    parameters: Dict[str, Any] = {}


class ExecuteRequest(BaseModel):
    parameters: Dict[str, Any] = {}
    createBackup: Optional[bool] = None
    trigger: str = "manual"


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _backup_label(target_name: str, when: datetime, tz_name: str = "Europe/Vienna") -> str:
    local_when = when
    try:
        from zoneinfo import ZoneInfo
        local_when = when.astimezone(ZoneInfo(tz_name or "Europe/Vienna"))
    except Exception:
        local_when = when.astimezone()
    stamp = local_when.strftime("%Y%m%d_%H%M%S")
    if re.search(rf"_{local_when.strftime('%Y%m%d')}_\\d{{6}}$", target_name):
        return target_name[:-6] + local_when.strftime("%H%M%S")
    if target_name.endswith(f"_{local_when.strftime('%Y%m%d')}"):
        return f"{target_name}_{local_when.strftime('%H%M%S')}"
    return f"{target_name}_{stamp}"


def _quote_ident(name: str) -> str:
    if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
        raise HTTPException(status_code=422, detail={"reason_code": "invalid", "field": name})
    return f'"{name}"'


def _extract_actor(request: Request, x_user_role: Optional[str] = None, x_user_id: Optional[str] = None) -> Dict[str, Any]:
    role = (x_user_role or request.headers.get("x-user-role") or "").strip().lower()
    actor_id = (x_user_id or request.headers.get("x-user-id") or "anonymous").strip()
    auth = request.headers.get("authorization", "")
    if not role and auth.startswith("Bearer "):
        token = auth[7:].strip()
        if token.startswith("dummy-jwt-token-for-"):
            role = "admin"
            actor_id = token.replace("dummy-jwt-token-for-", "") or "admin"
    return {"id": actor_id, "role": role or "guest", "is_admin": role in ("admin", "administrator")}


def _effective_rights(spec: Dict[str, Any], actor: Dict[str, Any]) -> Dict[str, bool]:
    grants = spec.get("roleGrants") or []
    if not grants or actor["is_admin"]:
        return {"execute": True, "overwrite": True, "backups": True, "restore": True}
    matched = [g for g in grants if str(g.get("roleName", "")).lower() == actor["role"]]
    if not matched:
        return {"execute": False, "overwrite": False, "backups": False, "restore": False}
    execute = any(bool(g.get("execute")) for g in matched)
    overwrite = execute and any(bool(g.get("overwrite")) for g in matched)
    backups = execute and any(bool(g.get("backups")) for g in matched)
    return {"execute": execute, "overwrite": overwrite, "backups": backups, "restore": backups and overwrite}


async def ensure_make_table_system_tables(conn) -> None:
    await conn.execute(text("""
        CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_meta" (
            "target_table" TEXT PRIMARY KEY,
            "created_by_query_id" TEXT NOT NULL,
            "schema_json" TEXT NOT NULL,
            "updated_at" TEXT NOT NULL
        )
    """))
    await conn.execute(text("""
        CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_backups" (
            "id" TEXT PRIMARY KEY,
            "query_id" TEXT NOT NULL,
            "target_table" TEXT NOT NULL,
            "backup_label" TEXT NOT NULL,
            "created_at" TEXT NOT NULL,
            "row_count" INTEGER NOT NULL,
            "schema_json" TEXT NOT NULL,
            "payload_json" TEXT NOT NULL
        )
    """))
    await conn.execute(text("""
        CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_locks" (
            "query_id" TEXT PRIMARY KEY,
            "locked_at" TEXT NOT NULL,
            "locked_by" TEXT NOT NULL,
            "trigger_type" TEXT NOT NULL,
            "expires_at" TEXT NOT NULL
        )
    """))
    await conn.execute(text("""
        CREATE TABLE IF NOT EXISTS "_dbstudio_make_table_audit" (
            "id" TEXT PRIMARY KEY,
            "query_id" TEXT NOT NULL,
            "query_name" TEXT NOT NULL,
            "target_table" TEXT NOT NULL,
            "mode" TEXT NOT NULL,
            "trigger_type" TEXT NOT NULL,
            "actor_id" TEXT NOT NULL,
            "started_at" TEXT NOT NULL,
            "finished_at" TEXT NOT NULL,
            "rows_before" INTEGER,
            "rows_after" INTEGER,
            "status" TEXT NOT NULL,
            "reason_code" TEXT,
            "backup_label" TEXT
        )
    """))


async def _write_audit(
    db: AsyncSession,
    spec: Dict[str, Any],
    trigger: str,
    actor_id: str,
    status: str,
    reason_code: Optional[str] = None,
    rows_before: Optional[int] = None,
    rows_after: Optional[int] = None,
    backup_label: Optional[str] = None,
    started_at: Optional[str] = None,
) -> None:
    # GDPR data minimization: never store row payloads or user-entered parameter values.
    now_iso = _utc_now().isoformat()
    await db.execute(text("""
        INSERT INTO "_dbstudio_make_table_audit"
        ("id", "query_id", "query_name", "target_table", "mode", "trigger_type", "actor_id",
         "started_at", "finished_at", "rows_before", "rows_after", "status", "reason_code", "backup_label")
        VALUES (:id, :qid, :qname, :target, :mode, :trigger, :actor, :started, :finished, :before, :after, :status, :reason, :backup)
    """), {
        "id": str(uuid.uuid4()),
        "qid": spec["id"],
        "qname": spec["name"],
        "target": spec["targetName"],
        "mode": spec["mode"],
        "trigger": trigger,
        "actor": actor_id,
        "started": started_at or now_iso,
        "finished": now_iso,
        "before": rows_before,
        "after": rows_after,
        "status": status,
        "reason": reason_code,
        "backup": backup_label,
    })


def _prepare_bound_source_sql(spec: Dict[str, Any], provided_params: Dict[str, Any]) -> tuple[str, Dict[str, Any]]:
    merged = {**(spec.get("parameterDefaults") or {}), **(provided_params or {})}
    required = spec.get("requiredParams") or []
    sql = spec.get("sourceSql") or ""
    bound: Dict[str, Any] = {}
    for idx, raw_key in enumerate(required):
        val = merged.get(raw_key)
        if val is None or str(val).strip() == "":
            raise HTTPException(status_code=422, detail={"reason_code": "params", "field": raw_key})
        bind_name = f"p_{idx}"
        sql = sql.replace(raw_key, f":{bind_name}")
        bound[bind_name] = val
    return sql, bound


async def _table_exists(db: AsyncSession, table_name: str) -> bool:
    try:
        await db.execute(text(f"SELECT 1 FROM {_quote_ident(table_name)} LIMIT 1"))
        return True
    except Exception:
        return False


async def _acquire_lock(db: AsyncSession, query_id: str, actor_id: str, trigger: str) -> bool:
    now = _utc_now()
    expires = now + timedelta(seconds=LOCK_TTL_SECONDS)
    await db.execute(
        text('DELETE FROM "_dbstudio_make_table_locks" WHERE "query_id" = :qid AND "expires_at" <= :now'),
        {"qid": query_id, "now": now.isoformat()},
    )
    existing = await db.execute(
        text('SELECT "query_id" FROM "_dbstudio_make_table_locks" WHERE "query_id" = :qid'),
        {"qid": query_id},
    )
    if existing.first() is not None:
        return False
    await db.execute(
        text('INSERT INTO "_dbstudio_make_table_locks" ("query_id", "locked_at", "locked_by", "trigger_type", "expires_at") VALUES (:qid, :at, :by, :trig, :exp)'),
        {"qid": query_id, "at": now.isoformat(), "by": actor_id, "trig": trigger, "exp": expires.isoformat()},
    )
    return True


async def _release_lock(db: AsyncSession, query_id: str) -> None:
    await db.execute(text('DELETE FROM "_dbstudio_make_table_locks" WHERE "query_id" = :qid'), {"qid": query_id})


@router.get("")
async def list_make_table_queries(
    request: Request,
    x_user_role: Optional[str] = Header(default=None),
    x_user_id: Optional[str] = Header(default=None),
):
    actor = _extract_actor(request, x_user_role, x_user_id)
    items = []
    for spec in MAKE_TABLE_SPECS:
        rights = _effective_rights(spec, actor)
        if not rights["execute"]:
            continue
        items.append({
            "id": spec["id"],
            "name": spec["name"],
            "targetName": spec["targetName"],
            "mode": spec["mode"],
            "directRun": spec["directRun"],
            "backup": spec["backup"],
            "backupLimit": spec["backupLimit"],
            "requiredParams": spec["requiredParams"],
            "parameterDefaults": spec["parameterDefaults"],
            "rights": rights,
        })
    return {"items": items}


@router.post("/{query_id}/preview")
async def preview_make_table(
    query_id: str,
    body: PreviewRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    rights = _effective_rights(spec, actor)
    if not rights["execute"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})

    sql, bound = _prepare_bound_source_sql(spec, body.parameters)
    res = await db.execute(text(sql), bound)
    incoming_rows = [dict(r._mapping) for r in res.fetchall()]

    exists = await _table_exists(db, spec["targetName"])
    before_count = 0
    if exists:
        cnt = await db.execute(text(f"SELECT COUNT(*) FROM {_quote_ident(spec['targetName'])}"))
        before_count = int(cnt.scalar() or 0)

    if exists and spec["mode"] == "create":
        raise HTTPException(status_code=409, detail={"reason_code": "exists"})
    if exists and spec["hasBlockingRelationships"] and spec["mode"] in ("replace", "recreate"):
        raise HTTPException(status_code=409, detail={"reason_code": "relations"})
    if not incoming_rows and exists and spec["mode"] in ("replace", "recreate") and not spec["allowEmpty"]:
        raise HTTPException(status_code=409, detail={"reason_code": "noRows"})

    after_count = (before_count + len(incoming_rows)) if spec["mode"] == "append" else len(incoming_rows)
    return {
        "before": before_count,
        "incoming": len(incoming_rows),
        "after": after_count,
        "destructive": exists and spec["mode"] in ("replace", "recreate"),
        "rows": incoming_rows[:20],
    }


@router.post("/{query_id}/execute")
async def execute_make_table(
    query_id: str,
    body: ExecuteRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    rights = _effective_rights(spec, actor)
    trigger = body.trigger or "manual"
    started_at = _utc_now().isoformat()

    if not rights["execute"]:
        await _write_audit(db, spec, trigger, actor["id"], "blocked", "denied", started_at=started_at)
        await db.commit()
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})

    if spec["mode"] in ("replace", "recreate") and not rights["overwrite"]:
        await _write_audit(db, spec, trigger, actor["id"], "blocked", "denied", started_at=started_at)
        await db.commit()
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})

    if not await _acquire_lock(db, query_id, actor["id"], trigger):
        await _write_audit(db, spec, trigger, actor["id"], "blocked", "already_running", started_at=started_at)
        await db.commit()
        raise HTTPException(status_code=409, detail={"reason_code": "already_running"})

    await db.commit()
    try:
        sql, bound = _prepare_bound_source_sql(spec, body.parameters)
        res = await db.execute(text(sql), bound)
        incoming_rows = [dict(r._mapping) for r in res.fetchall()]
        target = spec["targetName"]
        q_target = _quote_ident(target)
        exists = await _table_exists(db, target)
        before_count = 0
        existing_rows: List[Dict[str, Any]] = []

        if exists:
            existing_res = await db.execute(text(f"SELECT * FROM {q_target}"))
            existing_rows = [dict(r._mapping) for r in existing_res.fetchall()]
            before_count = len(existing_rows)

        if exists and spec["mode"] == "create":
            raise HTTPException(status_code=409, detail={"reason_code": "exists"})
        if exists and spec["hasBlockingRelationships"] and spec["mode"] in ("replace", "recreate"):
            raise HTTPException(status_code=409, detail={"reason_code": "relations"})
        if exists and spec["mode"] == "recreate":
            meta_res = await db.execute(
                text('SELECT "created_by_query_id" FROM "_dbstudio_make_table_meta" WHERE "target_table" = :t'),
                {"t": target},
            )
            meta_row = meta_res.first()
            if meta_row is None or meta_row[0] != spec["id"]:
                raise HTTPException(status_code=409, detail={"reason_code": "owner"})
        if not incoming_rows and exists and spec["mode"] in ("replace", "recreate") and not spec["allowEmpty"]:
            raise HTTPException(status_code=409, detail={"reason_code": "noRows"})

        is_unattended = trigger in ("startup", "schedule", "workflow")
        should_backup = False
        if exists:
            if body.createBackup is not None and not is_unattended:
                should_backup = bool(body.createBackup)
            elif is_unattended:
                should_backup = spec["backup"] != "never"
            else:
                should_backup = spec["backup"] != "never"

        backup_label: Optional[str] = None
        if should_backup and exists:
            now = _utc_now()
            tz_name = (spec.get("schedule") or {}).get("timezone") or "Europe/Vienna"
            backup_label = _backup_label(target, now, tz_name)
            backup_id = str(uuid.uuid4())
            await db.execute(text("""
                INSERT INTO "_dbstudio_make_table_backups"
                ("id", "query_id", "target_table", "backup_label", "created_at", "row_count", "schema_json", "payload_json")
                VALUES (:id, :qid, :target, :label, :at, :cnt, :schema, :payload)
            """), {
                "id": backup_id,
                "qid": spec["id"],
                "target": target,
                "label": backup_label,
                "at": now.isoformat(),
                "cnt": before_count,
                "schema": json.dumps(spec["projection"]),
                "payload": json.dumps(existing_rows, default=str),
            })
            limit = int(spec.get("backupLimit") or 5)
            old_res = await db.execute(text("""
                SELECT "id" FROM "_dbstudio_make_table_backups"
                WHERE "query_id" = :qid ORDER BY "created_at" DESC
            """), {"qid": spec["id"]})
            all_ids = [row[0] for row in old_res.fetchall()]
            for stale_id in all_ids[limit:]:
                await db.execute(text('DELETE FROM "_dbstudio_make_table_backups" WHERE "id" = :id'), {"id": stale_id})

        cols = spec["sqlColumns"]
        if not exists or spec["mode"] == "recreate":
            if exists:
                await db.execute(text(f"DROP TABLE IF EXISTS {q_target}"))
            col_defs = ", ".join(
                f"{_quote_ident(c['name'])} {c['sqlType']}" + (" PRIMARY KEY" if c["primary"] else "")
                for c in cols
            )
            await db.execute(text(f"CREATE TABLE {q_target} ({col_defs})"))
            await db.execute(text("""
                DELETE FROM "_dbstudio_make_table_meta" WHERE "target_table" = :t
            """), {"t": target})
            await db.execute(text("""
                INSERT INTO "_dbstudio_make_table_meta" ("target_table", "created_by_query_id", "schema_json", "updated_at")
                VALUES (:t, :qid, :schema, :at)
            """), {"t": target, "qid": spec["id"], "schema": json.dumps(spec["projection"]), "at": _utc_now().isoformat()})
        elif spec["mode"] == "replace":
            await db.execute(text(f"DELETE FROM {q_target}"))

        if incoming_rows:
            col_names = [c["name"] for c in cols]
            quoted_cols = ", ".join(_quote_ident(n) for n in col_names)
            placeholders = ", ".join(f":v_{i}" for i in range(len(col_names)))
            insert_stmt = text(f"INSERT INTO {q_target} ({quoted_cols}) VALUES ({placeholders})")
            for row in incoming_rows:
                params = {f"v_{i}": row.get(name) for i, name in enumerate(col_names)}
                await db.execute(insert_stmt, params)

        after_count = (before_count + len(incoming_rows)) if spec["mode"] == "append" else len(incoming_rows)
        await _write_audit(db, spec, trigger, actor["id"], "done", None, before_count, after_count, backup_label, started_at)
        await _release_lock(db, query_id)
        await db.commit()
        return {"status": "done", "targetName": target, "before": before_count, "after": after_count, "backupLabel": backup_label}
    except HTTPException as exc:
        await db.rollback()
        reason = exc.detail.get("reason_code") if isinstance(exc.detail, dict) else "invalid"
        await _write_audit(db, spec, trigger, actor["id"], "blocked", reason, started_at=started_at)
        await _release_lock(db, query_id)
        await db.commit()
        raise
    except Exception:
        await db.rollback()
        await _write_audit(db, spec, trigger, actor["id"], "failed", "invalid", started_at=started_at)
        await _release_lock(db, query_id)
        await db.commit()
        raise HTTPException(status_code=500, detail={"reason_code": "invalid"})


@router.get("/{query_id}/backups")
async def list_make_table_backups(query_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["backups"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    res = await db.execute(text("""
        SELECT "id", "target_table", "backup_label", "created_at", "row_count"
        FROM "_dbstudio_make_table_backups"
        WHERE "query_id" = :qid ORDER BY "created_at" DESC
    """), {"qid": query_id})
    return {"items": [dict(r._mapping) for r in res.fetchall()]}


@router.post("/{query_id}/backups/{backup_id}/restore")
async def restore_make_table_backup(query_id: str, backup_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["restore"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    if spec["hasBlockingRelationships"]:
        raise HTTPException(status_code=409, detail={"reason_code": "relations"})

    res = await db.execute(text("""
        SELECT "target_table", "backup_label", "schema_json", "payload_json"
        FROM "_dbstudio_make_table_backups"
        WHERE "id" = :bid AND "query_id" = :qid
    """), {"bid": backup_id, "qid": query_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail={"reason_code": "backupError"})

    target, backup_label, schema_json, payload_json = row
    if json.loads(schema_json) != spec["projection"]:
        raise HTTPException(status_code=409, detail={"reason_code": "schema"})

    payload = json.loads(payload_json)
    q_target = _quote_ident(target)
    await db.execute(text(f"DELETE FROM {q_target}"))
    col_names = [c["name"] for c in spec["projection"]]
    if payload:
        quoted_cols = ", ".join(_quote_ident(n) for n in col_names)
        placeholders = ", ".join(f":v_{i}" for i in range(len(col_names)))
        stmt = text(f"INSERT INTO {q_target} ({quoted_cols}) VALUES ({placeholders})")
        for item in payload:
            await db.execute(stmt, {f"v_{i}": item.get(n) for i, n in enumerate(col_names)})

    await _write_audit(db, spec, "manual", actor["id"], "restored", None, None, len(payload), backup_label)
    await db.commit()
    return {"status": "restored", "targetName": target, "rows": len(payload), "backupLabel": backup_label}


@router.delete("/{query_id}/backups/{backup_id}")
async def delete_make_table_backup(query_id: str, backup_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["backups"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    await db.execute(
        text('DELETE FROM "_dbstudio_make_table_backups" WHERE "id" = :bid AND "query_id" = :qid'),
        {"bid": backup_id, "qid": query_id},
    )
    await _write_audit(db, spec, "manual", actor["id"], "backup_removed")
    await db.commit()
    return {"status": "removed", "id": backup_id}


@router.get("/{query_id}/history")
async def get_make_table_history(query_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["execute"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    res = await db.execute(text("""
        SELECT "id", "query_name", "target_table", "mode", "trigger_type", "actor_id",
               "started_at", "finished_at", "rows_before", "rows_after", "status", "reason_code", "backup_label"
        FROM "_dbstudio_make_table_audit"
        WHERE "query_id" = :qid ORDER BY "started_at" DESC LIMIT 1000
    """), {"qid": query_id})
    return {"items": [dict(r._mapping) for r in res.fetchall()]}


@router.get("/{query_id}/target-data")
async def get_make_table_target_data(query_id: str, request: Request, limit: int = 200, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["execute"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    target = spec["targetName"]
    if not await _table_exists(db, target):
        return {"tableName": target, "exists": False, "total": 0, "rows": []}
    q_target = _quote_ident(target)
    safe_limit = max(1, min(1000, int(limit or 200)))
    cnt_res = await db.execute(text(f"SELECT COUNT(*) FROM {q_target}"))
    total = int(cnt_res.scalar() or 0)
    rows_res = await db.execute(text(f"SELECT * FROM {q_target} LIMIT :lim"), {"lim": safe_limit})
    return {"tableName": target, "exists": True, "total": total, "rows": [dict(r._mapping) for r in rows_res.fetchall()]}


@router.get("/{query_id}/backups/{backup_id}/data")
async def get_make_table_backup_data(query_id: str, backup_id: str, request: Request, limit: int = 200, db: AsyncSession = Depends(get_db)):
    spec = SPEC_BY_ID.get(query_id)
    if not spec:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    actor = _extract_actor(request)
    if not _effective_rights(spec, actor)["backups"]:
        raise HTTPException(status_code=403, detail={"reason_code": "denied"})
    res = await db.execute(text("""
        SELECT "backup_label", "payload_json"
        FROM "_dbstudio_make_table_backups" WHERE "id" = :bid AND "query_id" = :qid
    """), {"bid": backup_id, "qid": query_id})
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail={"reason_code": "missing"})
    safe_limit = max(1, min(1000, int(limit or 200)))
    all_rows = json.loads(row[1] or "[]")
    return {"tableName": row[0], "exists": True, "total": len(all_rows), "rows": all_rows[:safe_limit]}


async def run_startup_make_table_jobs() -> None:
    async with engine.begin() as conn:
        await ensure_make_table_system_tables(conn)
`;

  return {
    files: [
      {
        name: 'make_table.py',
        path: `${root}/routers/make_table.py`,
        content: routerContent,
        language: 'python',
      },
    ],
    routerImport: 'from routers.make_table import router as makeTableRouter, run_startup_make_table_jobs',
    routerInclude: 'app.include_router(makeTableRouter)',
    startupHook: '    await run_startup_make_table_jobs()',
  };
}
