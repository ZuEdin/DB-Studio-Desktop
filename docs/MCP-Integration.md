# DB Studio Pro – MCP-Integration & KI-Kontextgenerator

Mit dem **DB Studio MCP-Server** (`scripts/dbstudio-mcp-server.mjs`) und dem **KI-Kontextgenerator** (`--ai-context`) können externe Coding-Agenten (Antigravity, Codex, Claude Code, Cursor) direkt auf das deterministische Modell, Schema-Diffs, Migrationen und inkrementelle Codegenerierung zugreifen.

---

## 1. MCP-Server einbinden

Beispiel für `mcp_config.json` / Claude / Codex:

```json
{
  "mcpServers": {
    "db-studio-pro": {
      "command": "node",
      "args": ["scripts/dbstudio-mcp-server.mjs"],
      "env": {
        "DBSTUDIO_CLI_PATH": "C:/_DEV/.cargo-target/debug/dbstudio-cli.exe"
      }
    }
  }
}
```

### Verfügbare MCP-Tools
| Tool | Funktion |
| --- | --- |
| `dbstudio_validate` | Prüft `.dbsp`-Integrität, Formatversion & SHA-256-Prüfsumme |
| `dbstudio_diff` | ID-basierter semantischer Diff zwischen `v1.dbsp` und `v2.dbsp` |
| `dbstudio_migrate_dry_run` | Erzeugt dialektspezifisches Migrations- & Rollback-SQL (`sqlite`/`postgres`/`mysql`/`mssql`) |
| `dbstudio_generate_incremental` | Verlustfreie Regenerierung (`Generated/` vs. `Custom/`) inkl. `--dry-run`, `--ai-context`, `--quality-report` |
| `dbstudio_quality_check` | 15-Kriterien-Clean-Code-2.0-Quality-Gate |

---

## 2. KI-Kontextpaket beim Export (`--ai-context`)

```bash
dbstudio-cli generate projekt.dbsp --stack dotnet-react --out ./app --incremental --ai-context --quality-report
```

Erzeugt automatisch:
- `AGENTS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `BUSINESS_RULES.md`
- `API_CONTRACT.json`, `openapi.json`, `GENERATED_FILES.json`
- `CUSTOMIZATION_GUIDE.md`, `TESTING_GUIDE.md`
- `.dbstudio/{project-context.json, entity-map.json, dependency-graph.json, manifest.json, generation-history.json, schema-snapshot.json}`
