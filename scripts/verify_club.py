"""Run in the exported directory without DB Studio or its source tree."""
import os
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

from fastapi.testclient import TestClient

def verify_rows(client, table, expected):
    rows = client.get(f"/api/{table}/").raise_for_status().json()
    view = client.get(f"/api/queries/abfrage{table.capitalize()}").raise_for_status().json()
    assert view["total"] == len(expected), view
    for data in [rows, view["data"]]:
        assert sorted(data, key=lambda row: row["id"]) == expected, data


members = [{"id": 1, "surname": "Müller"}, {"id": 2, "surname": "O'Neil"}]
dues = [
    {"id": 1, "member": 1, "cents": 4200},
    {"id": 2, "member": 2, "cents": 2500},
    {"id": 3, "member": 1, "cents": 375},
]

with tempfile.TemporaryDirectory() as work:
    db_path = Path(work) / "club.db"
    os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///" + db_path.as_posix()
    from main import app

    with TestClient(app) as client:
        assert client.get("/api/health").json()["status"] == "healthy"
        verify_rows(client, "members", members)
        verify_rows(client, "dues", dues)
        with closing(sqlite3.connect(db_path)) as db:
            totals = db.execute("""
                SELECT m.surname, COUNT(*), SUM(d.cents)
                FROM Members m JOIN Dues d ON m.id = d.member
                GROUP BY m.id ORDER BY m.id
            """).fetchall()
            assert totals == [("Müller", 2, 4575), ("O'Neil", 1, 2500)], totals
            assert sum(row[2] for row in totals) == 7075
        assert client.get("/api/members/1").json()["surname"] == "Müller"
        assert client.get("/api/dues/1").json()["cents"] == 4200

        # D4: Reject unknown member IDs on POST and PUT
        bad_post = client.post("/api/dues/", json={"id": 999, "member": 9999, "cents": 100})
        assert bad_post.status_code == 400, bad_post.text
        assert client.get("/api/dues/999").status_code == 404

        bad_put = client.put("/api/dues/1", json={"id": 1, "member": 9999, "cents": 9999})
        assert bad_put.status_code == 400, bad_put.text
        assert client.get("/api/dues/1").json() == {"id": 1, "member": 1, "cents": 4200}

        # D4: Reject deleting a member who still has dues (409 Conflict)
        blocked_del = client.delete("/api/members/1")
        assert blocked_del.status_code == 409, blocked_del.text
        assert client.get("/api/members/1").json()["surname"] == "Müller"

        # D4: Allow deleting a member without dues (204 No Content)
        temp_member = {"id": 103, "surname": "Temp"}
        assert client.post("/api/members/", json=temp_member).status_code == 201
        assert client.delete("/api/members/103").status_code == 204
        assert client.get("/api/members/103").status_code == 404

        for table, row in [
            ("members", {"id": 101, "surname": "Müller"}),
            ("dues", {"id": 102, "member": 101, "cents": 4200}),
        ]:
            url = f"/api/{table}/"
            response = client.post(url, json=row)
            assert response.status_code == 201, response.text
            assert client.get(url + str(row["id"])).json() == row
            assert row in client.get(url).json()
            (members if table == "members" else dues).append(row)
        changed = {"id": 1, "member": 1, "cents": 5500}
        assert client.put("/api/dues/1", json=changed).status_code == 200
    with TestClient(app) as client:
        assert client.get("/api/dues/1").json() == changed
        dues[0] = changed
        verify_rows(client, "members", members)
        verify_rows(client, "dues", dues)
    print("Club API OK: 2 members, 3 dues, 7075 cents. FK checks, delete protection, views and restart verified.")
