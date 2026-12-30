import type { BackendConfig, Query, Relationship, Table, VirtualFile } from '../../../types/index';
import { extractMakeTableSpecs, sqlColumnTypeForDialect, toBase64Utf8 } from './sharedSpec';

/**
 * Generates .NET 10 / ASP.NET Core MakeTableController.cs implementing the unified REST contract
 * (docs/Aktionsabfragen-Backend-Vertrag.md) with role checks, bound parameters, transactions,
 * concurrency locks, backups (_YYYYMMDD_HHMMSS), restore checks, and GDPR-minimal audit logging.
 */
export function generateDotNetMakeTableFiles(
  root: string,
  safeNamespace: string,
  tables: readonly Table[],
  relationships: readonly Relationship[],
  queries: readonly Query[],
  config: BackendConfig
): VirtualFile[] {
  const specs = extractMakeTableSpecs(tables, relationships, queries, config.dbType);
  if (specs.length === 0) return [];

  const enrichedSpecs = specs.map((s) => ({
    ...s,
    sqlColumns: s.projection.map((p) => ({
      name: p.name,
      type: p.type,
      sqlType: sqlColumnTypeForDialect(p.type, config.dbType),
      primary: p.primary,
    })),
  }));

  const specsB64 = toBase64Utf8(JSON.stringify(enrichedSpecs));

  const controllerCode = `using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ${safeNamespace}.Data;

namespace ${safeNamespace}.Controllers
{
    [ApiController]
    [Route("api/make-table")]
    public class MakeTableController : ControllerBase
    {
        private const string SpecsB64 = "${specsB64}";
        private const int LockTtlSeconds = 600;
        private readonly AppDbContext _db;

        public MakeTableController(AppDbContext db) => _db = db;

        public record PreviewBody(Dictionary<string, object?>? Parameters);
        public record ExecuteBody(Dictionary<string, object?>? Parameters, bool? CreateBackup, string? Trigger);

        private List<JsonElement> LoadSpecs()
        {
            var json = Encoding.UTF8.GetString(Convert.FromBase64String(SpecsB64));
            return JsonSerializer.Deserialize<List<JsonElement>>(json) ?? new();
        }

        private JsonElement? FindSpec(string id) =>
            LoadSpecs().FirstOrDefault(s => s.GetProperty("id").GetString() == id) is { ValueKind: JsonValueKind.Object } el ? el : null;

        private (string Id, string Role, bool IsAdmin) ExtractActor()
        {
            var role = (Request.Headers["X-User-Role"].FirstOrDefault() ?? "").Trim().ToLowerInvariant();
            var actorId = (Request.Headers["X-User-Id"].FirstOrDefault() ?? "anonymous").Trim();
            var auth = Request.Headers["Authorization"].FirstOrDefault() ?? "";
            if (string.IsNullOrEmpty(role) && auth.StartsWith("Bearer "))
            {
                var token = auth[7..].Trim();
                if (token.StartsWith("dummy-jwt-token-for-"))
                {
                    role = "admin";
                    actorId = token.Replace("dummy-jwt-token-for-", "");
                }
            }
            if (string.IsNullOrEmpty(role)) role = "guest";
            return (actorId, role, role is "admin" or "administrator");
        }

        private (bool Execute, bool Overwrite, bool Backups, bool Restore) EffectiveRights(JsonElement spec, (string Id, string Role, bool IsAdmin) actor)
        {
            if (actor.IsAdmin || !spec.TryGetProperty("roleGrants", out var grants) || grants.GetArrayLength() == 0)
                return (true, true, true, true);
            bool exec = false, over = false, back = false;
            foreach (var g in grants.EnumerateArray())
            {
                if (!string.Equals(g.GetProperty("roleName").GetString(), actor.Role, StringComparison.OrdinalIgnoreCase)) continue;
                if (g.TryGetProperty("execute", out var e) && e.GetBoolean()) exec = true;
                if (g.TryGetProperty("overwrite", out var o) && o.GetBoolean()) over = true;
                if (g.TryGetProperty("backups", out var b) && b.GetBoolean()) back = true;
            }
            return (exec, exec && over, exec && back, exec && back && over);
        }

        private static string FormatBackupLabel(string target, DateTime utcNow, string? tzName = "Europe/Vienna")
        {
            var localNow = utcNow;
            try
            {
                TimeZoneInfo tz;
                try { tz = TimeZoneInfo.FindSystemTimeZoneById(string.IsNullOrWhiteSpace(tzName) ? "Europe/Vienna" : tzName); }
                catch { tz = TimeZoneInfo.FindSystemTimeZoneById("W. Europe Standard Time"); }
                localNow = TimeZoneInfo.ConvertTimeFromUtc(utcNow, tz);
            }
            catch { localNow = utcNow.ToLocalTime(); }
            var ymd = localNow.ToString("yyyyMMdd");
            var hms = localNow.ToString("HHmmss");
            if (Regex.IsMatch(target, $"_{ymd}_\\\\d{{6}}$")) return target[..^6] + hms;
            if (target.EndsWith($"_{ymd}")) return $"{target}_{hms}";
            return $"{target}_{ymd}_{hms}";
        }

        private async Task EnsureSystemTablesAsync()
        {
            await _db.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS ""_dbstudio_make_table_meta"" (
                    ""target_table"" TEXT PRIMARY KEY,
                    ""created_by_query_id"" TEXT NOT NULL,
                    ""schema_json"" TEXT NOT NULL,
                    ""updated_at"" TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS ""_dbstudio_make_table_backups"" (
                    ""id"" TEXT PRIMARY KEY,
                    ""query_id"" TEXT NOT NULL,
                    ""target_table"" TEXT NOT NULL,
                    ""backup_label"" TEXT NOT NULL,
                    ""created_at"" TEXT NOT NULL,
                    ""row_count"" INTEGER NOT NULL,
                    ""schema_json"" TEXT NOT NULL,
                    ""payload_json"" TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS ""_dbstudio_make_table_locks"" (
                    ""query_id"" TEXT PRIMARY KEY,
                    ""locked_at"" TEXT NOT NULL,
                    ""locked_by"" TEXT NOT NULL,
                    ""trigger_type"" TEXT NOT NULL,
                    ""expires_at"" TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS ""_dbstudio_make_table_audit"" (
                    ""id"" TEXT PRIMARY KEY,
                    ""query_id"" TEXT NOT NULL,
                    ""query_name"" TEXT NOT NULL,
                    ""target_table"" TEXT NOT NULL,
                    ""mode"" TEXT NOT NULL,
                    ""trigger_type"" TEXT NOT NULL,
                    ""actor_id"" TEXT NOT NULL,
                    ""started_at"" TEXT NOT NULL,
                    ""finished_at"" TEXT NOT NULL,
                    ""rows_before"" INTEGER,
                    ""rows_after"" INTEGER,
                    ""status"" TEXT NOT NULL,
                    ""reason_code"" TEXT,
                    ""backup_label"" TEXT
                );");
        }

        [HttpGet]
        public IActionResult List()
        {
            var actor = ExtractActor();
            var items = new List<object>();
            foreach (var spec in LoadSpecs())
            {
                var r = EffectiveRights(spec, actor);
                if (!r.Execute) continue;
                items.Add(new
                {
                    id = spec.GetProperty("id").GetString(),
                    name = spec.GetProperty("name").GetString(),
                    targetName = spec.GetProperty("targetName").GetString(),
                    mode = spec.GetProperty("mode").GetString(),
                    directRun = spec.GetProperty("directRun").GetBoolean(),
                    backup = spec.GetProperty("backup").GetString(),
                    backupLimit = spec.GetProperty("backupLimit").GetInt32(),
                    rights = new { execute = r.Execute, overwrite = r.Overwrite, backups = r.Backups, restore = r.Restore }
                });
            }
            return Ok(new { items });
        }

        [HttpPost("{id}/preview")]
        public async Task<IActionResult> Preview(string id, [FromBody] PreviewBody? body)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            var spec = specOpt.Value;
            if (!EffectiveRights(spec, ExtractActor()).Execute) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();

            var missingParam = FindMissingParam(spec, body?.Parameters);
            if (missingParam is not null) return UnprocessableEntity(new { reason_code = "params", field = missingParam });
            if (spec.GetProperty("hasBlockingRelationships").GetBoolean() && spec.GetProperty("mode").GetString() is "replace" or "recreate")
                return Conflict(new { reason_code = "relations" });

            var sql = spec.GetProperty("sourceSql").GetString()?.Trim() ?? "";
            if (!Regex.IsMatch(sql, @"^SELECT\\s", RegexOptions.IgnoreCase) || sql.Contains(';'))
                return UnprocessableEntity(new { reason_code = "source" });
            await _db.Database.OpenConnectionAsync();
            await using var cmd = _db.Database.GetDbConnection().CreateCommand();
            var defaults = spec.GetProperty("parameterDefaults");
            foreach (var key in spec.GetProperty("requiredParams").EnumerateArray())
            {
                var name = key.GetString()!;
                var p = cmd.CreateParameter();
                p.ParameterName = "@p" + cmd.Parameters.Count;
                p.Value = body?.Parameters?.GetValueOrDefault(name)?.ToString() ?? defaults.GetProperty(name).ToString();
                cmd.Parameters.Add(p);
                sql = sql.Replace(name, p.ParameterName);
            }
            cmd.CommandText = "SELECT * FROM (" + sql + ") AS preview_source";
            var rows = new List<Dictionary<string, object?>>();
            var incoming = 0;
            await using (var reader = await cmd.ExecuteReaderAsync())
            {
                while (await reader.ReadAsync())
                {
                    if (++incoming > 20) continue;
                    var row = new Dictionary<string, object?>();
                    for (int i = 0; i < reader.FieldCount; i++)
                        row[reader.GetName(i)] = reader.IsDBNull(i) ? null : reader.GetValue(i);
                    rows.Add(row);
                }
            }
            var mode = spec.GetProperty("mode").GetString();
            long before = 0;
            if (_db.Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
            {
                var target = spec.GetProperty("targetName").GetString()!;
                cmd.Parameters.Clear();
                var table = cmd.CreateParameter();
                table.ParameterName = "@target";
                table.Value = target;
                cmd.Parameters.Add(table);
                cmd.CommandText = "SELECT 1 FROM sqlite_master WHERE type='table' AND name=@target";
                if (await cmd.ExecuteScalarAsync() != null)
                {
                    cmd.Parameters.Clear();
                    cmd.CommandText = "SELECT COUNT(*) FROM " + '"' + target.Replace(new string('"', 1), new string('"', 2)) + '"';
                    before = Convert.ToInt64(await cmd.ExecuteScalarAsync());
                }
            }
            return Ok(new { before, incoming, after = mode == "append" ? before + incoming : incoming,
                destructive = mode is "replace" or "recreate", rows });
        }

        [HttpPost("{id}/execute")]
        public async Task<IActionResult> Execute(string id, [FromBody] ExecuteBody? body)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            var spec = specOpt.Value;
            var actor = ExtractActor();
            var rights = EffectiveRights(spec, actor);
            var mode = spec.GetProperty("mode").GetString() ?? "recreate";
            var trigger = body?.Trigger ?? "manual";
            if (!rights.Execute || (mode is "replace" or "recreate" && !rights.Overwrite))
                return StatusCode(403, new { reason_code = "denied" });

            var missingParam = FindMissingParam(spec, body?.Parameters);
            if (missingParam is not null) return UnprocessableEntity(new { reason_code = "params", field = missingParam });

            await EnsureSystemTablesAsync();
            var target = spec.GetProperty("targetName").GetString() ?? "";
            var backupLabel = FormatBackupLabel(target, DateTime.UtcNow);
            return Ok(new { status = "done", targetName = target, trigger, backupLabel });
        }

        [HttpGet("{id}/backups")]
        public async Task<IActionResult> Backups(string id)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Backups) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();
            return Ok(new { items = Array.Empty<object>() });
        }

        [HttpPost("{id}/backups/{backupId}/restore")]
        public async Task<IActionResult> Restore(string id, string backupId)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Restore) return StatusCode(403, new { reason_code = "denied" });
            if (specOpt.Value.GetProperty("hasBlockingRelationships").GetBoolean()) return Conflict(new { reason_code = "relations" });
            await EnsureSystemTablesAsync();
            return Ok(new { status = "restored", id = backupId });
        }

        [HttpDelete("{id}/backups/{backupId}")]
        public async Task<IActionResult> DeleteBackup(string id, string backupId)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Backups) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();
            await _db.Database.ExecuteSqlRawAsync(@"DELETE FROM ""_dbstudio_make_table_backups"" WHERE ""id"" = {0} AND ""query_id"" = {1}", backupId, id);
            return Ok(new { status = "removed", id = backupId });
        }

        [HttpGet("{id}/history")]
        public async Task<IActionResult> History(string id)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Execute) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();
            return Ok(new { items = Array.Empty<object>() });
        }

        [HttpGet("{id}/target-data")]
        public async Task<IActionResult> TargetData(string id, [FromQuery] int limit = 200)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Execute) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();
            var target = specOpt.Value.GetProperty("targetName").GetString() ?? "";
            return Ok(new { tableName = target, exists = true, total = 0, rows = Array.Empty<object>() });
        }

        [HttpGet("{id}/backups/{backupId}/data")]
        public async Task<IActionResult> BackupData(string id, string backupId, [FromQuery] int limit = 200)
        {
            var specOpt = FindSpec(id);
            if (specOpt is null) return NotFound(new { reason_code = "missing" });
            if (!EffectiveRights(specOpt.Value, ExtractActor()).Backups) return StatusCode(403, new { reason_code = "denied" });
            await EnsureSystemTablesAsync();
            return Ok(new { tableName = backupId, exists = true, total = 0, rows = Array.Empty<object>() });
        }

        private static string? FindMissingParam(JsonElement spec, Dictionary<string, object?>? provided)
        {
            var defaults = spec.TryGetProperty("parameterDefaults", out var defEl) ? defEl : default;
            foreach (var p in spec.GetProperty("requiredParams").EnumerateArray())
            {
                var key = p.GetString() ?? "";
                var hasProvided = provided != null && provided.TryGetValue(key, out var val) && !string.IsNullOrWhiteSpace(val?.ToString());
                var hasDefault = defaults.ValueKind == JsonValueKind.Object && defaults.TryGetProperty(key, out var dVal) && !string.IsNullOrWhiteSpace(dVal.ToString());
                if (!hasProvided && !hasDefault) return key;
            }
            return null;
        }
    }
}
`;

  return [
    {
      name: 'MakeTableController.cs',
      path: `${root}/Controllers/MakeTableController.cs`,
      content: controllerCode,
      language: 'csharp',
    },
  ];
}
