"""Run in the exported directory without DB Studio or its source tree."""
import os
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

with tempfile.TemporaryDirectory() as work:
    os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///" + (Path(work) / "club.db").as_posix()
    from main import app

    with TestClient(app) as client:
        assert client.get("/api/health").json()["status"] == "healthy"
        assert client.get("/api/members/1").json()["surname"] == "Müller"
        assert client.get("/api/dues/1").json()["cents"] == 4200
        for table, row in [
            ("members", {"id": 101, "surname": "Müller"}),
            ("dues", {"id": 102, "member": 101, "cents": 4200}),
        ]:
            url = f"/api/{table}/"
            response = client.post(url, json=row)
            assert response.status_code == 201, response.text
            assert client.get(url + str(row["id"])).json() == row
            assert row in client.get(url).json()
        changed = {"id": 1, "member": 1, "cents": 5500}
        assert client.put("/api/dues/1", json=changed).status_code == 200
    with TestClient(app) as client:
        assert client.get("/api/dues/1").json() == changed
    print("Club API OK")
