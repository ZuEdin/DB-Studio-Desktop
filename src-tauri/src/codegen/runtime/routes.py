from contextlib import closing
from pathlib import Path
import hmac
import json
import os
import sqlite3

from fastapi import APIRouter, HTTPException, Request, Response

router = APIRouter()
ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "database.sqlite"
PLANS = json.loads((ROOT / "api.json").read_text(encoding="utf-8"))


@router.get("/api/health")
def health():
    return {"status": "ok"}


@router.post("/api/auth/login")
def login():
    raise HTTPException(503, "Demo login disabled")


def handler(plan):
    def execute(request: Request, data: dict | None = None):
        secret = os.environ.get("DBSTUDIO_API_TOKEN", "").strip()
        if not secret:
            raise HTTPException(503, "API token not configured")
        auth = request.headers.get("authorization", "")
        if not hmac.compare_digest(auth.encode(), ("Bearer " + secret).encode()):
            raise HTTPException(401, "Invalid bearer token")
        args = {"input": json.dumps({"id": request.path_params.get("id"), "data": data or {},
                                     "search": request.query_params.get("search", "")}, allow_nan=False)}
        try:
            with closing(sqlite3.connect(DB_PATH)) as db, db:
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("BEGIN" if request.method == "GET" else "BEGIN IMMEDIATE")
                if "guard" in plan:
                    reason = db.execute(plan["guard"], args).fetchone()
                    if reason:
                        return Response(json.dumps({"reason_code": reason[0]}), 422, media_type="application/json")
                for sql in plan["steps"]:
                    result = db.execute(sql, args).fetchone()
                if not result:
                    raise HTTPException(404, "Record not found")
                if plan["status"] == 204:
                    return Response(status_code=204)
                return Response(result[0], plan["status"], media_type="application/json")
        except sqlite3.IntegrityError as e:
            raise HTTPException(409 if request.method == "DELETE" else 400, "Constraint violation") from e
    return execute


for key, plan in PLANS.items():
    method, path = key.split(" ", 1)
    router.add_api_route(path.replace("/:id", "/{id}"), handler(plan), methods=[method], name=key)
