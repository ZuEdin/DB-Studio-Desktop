# Club demo with SQLite and FastAPI

[Deutsch](Vereinsdemo.md) · **English** · [Generate this demo from source](INSTALLATION.en.md#generate-the-club-demo)

The demo uses synthetic membership and payment records. The API runs independently of DB Studio. For a graphical view, open the restored `Club.dbsp` project in Studio. The source workbook is `Club.xlsx`.

## Run on Windows

Open PowerShell in the generated `standalone` directory or extract the demo archive into an empty folder. Use Python 3.12. A first installation needs access to the package sources. If you have already run the installation guide, start with the `DATABASE_URL` line.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt httpx
.\.venv\Scripts\python.exe verify_club.py
$env:DATABASE_URL = 'sqlite+aiosqlite:///./club-demo.db'
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 5050
```

Open [the interactive API documentation](http://127.0.0.1:5050/docs) to run queries. Press **Ctrl+C** in the terminal to stop the server. It stores changes in `club-demo.db` and seeds an empty database on first launch. The verification script uses a separate temporary database.

## Expected results

| Member | Payments in cents | Total in cents |
| --- | --- | ---: |
| Müller | 4,200 and 375 | 4,575 |
| O'Neil | 2,500 | 2,500 |
| Total | 3 payments | 7,075 |

1. Retrieve both members with `GET /api/members/`.
2. Check the three payments with `GET /api/dues/`. Each `member` value refers to a member’s `id`.
3. Compare `GET /api/queries/abfrageMembers` and `GET /api/queries/abfrageDues` with the corresponding records. Each response contains the rows in `data` and their count in `total`.

The example uses a sample schema for forms, reports and relationships. The test checks the links between records. The demo API does not enforce foreign keys on new payments and has no authentication. Use it locally with sample data.
