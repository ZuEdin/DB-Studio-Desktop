import type { BackendConfig, Query, Relationship, Table, VirtualFile } from '../../../types/index';
import { extractMakeTableSpecs, sqlColumnTypeForDialect, toBase64Utf8 } from './sharedSpec';

/**
 * Generates Laravel 12 controller, system-table migration, API routes, and console scheduler
 * for saved Make-Table queries (docs/Aktionsabfragen-Backend-Vertrag.md).
 */
export function generateLaravelMakeTableFiles(
  root: string,
  tables: readonly Table[],
  relationships: readonly Relationship[],
  queries: readonly Query[],
  config: BackendConfig
): { files: VirtualFile[]; apiRouteSnippet: string } {
  const specs = extractMakeTableSpecs(tables, relationships, queries, config.dbType);
  if (specs.length === 0) {
    return { files: [], apiRouteSnippet: '' };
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

  const specsB64 = toBase64Utf8(JSON.stringify(enrichedSpecs));

  const migrationContent = `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('_dbstudio_make_table_meta')) {
            Schema::create('_dbstudio_make_table_meta', function (Blueprint $table) {
                $table->string('target_table')->primary();
                $table->string('created_by_query_id');
                $table->longText('schema_json');
                $table->string('updated_at');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_backups')) {
            Schema::create('_dbstudio_make_table_backups', function (Blueprint $table) {
                $table->string('id')->primary();
                $table->string('query_id')->index();
                $table->string('target_table');
                $table->string('backup_label');
                $table->string('created_at');
                $table->integer('row_count');
                $table->longText('schema_json');
                $table->longText('payload_json');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_locks')) {
            Schema::create('_dbstudio_make_table_locks', function (Blueprint $table) {
                $table->string('query_id')->primary();
                $table->string('locked_at');
                $table->string('locked_by');
                $table->string('trigger_type');
                $table->string('expires_at');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_audit')) {
            Schema::create('_dbstudio_make_table_audit', function (Blueprint $table) {
                $table->string('id')->primary();
                $table->string('query_id')->index();
                $table->string('query_name');
                $table->string('target_table');
                $table->string('mode');
                $table->string('trigger_type');
                $table->string('actor_id');
                $table->string('started_at');
                $table->string('finished_at');
                $table->integer('rows_before')->nullable();
                $table->integer('rows_after')->nullable();
                $table->string('status');
                $table->string('reason_code')->nullable();
                $table->string('backup_label')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('_dbstudio_make_table_audit');
        Schema::dropIfExists('_dbstudio_make_table_locks');
        Schema::dropIfExists('_dbstudio_make_table_backups');
        Schema::dropIfExists('_dbstudio_make_table_meta');
    }
};
`;

  const controllerContent = `<?php

namespace App\\Http\\Controllers;

use Carbon\\Carbon;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Schema;
use Illuminate\\Support\\Str;

class MakeTableController extends Controller
{
    private const SPECS_B64 = '${specsB64}';
    private const LOCK_TTL_SECONDS = 600;

    private function specs(): array
    {
        return json_decode(base64_decode(self::SPECS_B64), true) ?: [];
    }

    private function findSpec(string $id): ?array
    {
        foreach ($this->specs() as $spec) {
            if (($spec['id'] ?? '') === $id) return $spec;
        }
        return null;
    }

    private function actor(Request $request): array
    {
        $role = strtolower(trim((string) $request->header('X-User-Role', '')));
        $id = trim((string) $request->header('X-User-Id', 'anonymous'));
        $auth = (string) $request->header('Authorization', '');
        if ($role === '' && str_starts_with($auth, 'Bearer ')) {
            $token = trim(substr($auth, 7));
            if (str_starts_with($token, 'dummy-jwt-token-for-')) {
                $role = 'admin';
                $id = str_replace('dummy-jwt-token-for-', '', $token) ?: 'admin';
            }
        }
        return ['id' => $id, 'role' => $role ?: 'guest', 'is_admin' => in_array($role ?: 'guest', ['admin', 'administrator'], true)];
    }

    private function rights(array $spec, array $actor): array
    {
        $grants = $spec['roleGrants'] ?? [];
        if (count($grants) === 0 || $actor['is_admin']) {
            return ['execute' => true, 'overwrite' => true, 'backups' => true, 'restore' => true];
        }
        $matched = array_values(array_filter($grants, fn($g) => strtolower((string)($g['roleName'] ?? '')) === $actor['role']));
        if (count($matched) === 0) {
            return ['execute' => false, 'overwrite' => false, 'backups' => false, 'restore' => false];
        }
        $exec = (bool) array_filter($matched, fn($g) => !empty($g['execute']));
        $over = $exec && (bool) array_filter($matched, fn($g) => !empty($g['overwrite']));
        $back = $exec && (bool) array_filter($matched, fn($g) => !empty($g['backups']));
        return ['execute' => $exec, 'overwrite' => $over, 'backups' => $back, 'restore' => $back && $over];
    }

    private function backupLabel(string $target, Carbon $now): string
    {
        $ymd = $now->format('Ymd');
        $hms = $now->format('His');
        if (preg_match('/_' . $ymd . '_\\d{6}$/', $target)) {
            return substr($target, 0, -6) . $hms;
        }
        if (str_ends_with($target, '_' . $ymd)) {
            return $target . '_' . $hms;
        }
        return $target . '_' . $ymd . '_' . $hms;
    }

    private function bindSourceSql(array $spec, array $provided): array
    {
        $merged = array_merge($spec['parameterDefaults'] ?? [], $provided);
        $sql = (string) ($spec['sourceSql'] ?? '');
        $bindings = [];
        foreach ($spec['requiredParams'] ?? [] as $paramKey) {
            $val = $merged[$paramKey] ?? null;
            if ($val === null || trim((string) $val) === '') {
                return [null, null, $paramKey];
            }
            $sql = str_replace($paramKey, '?', $sql);
            $bindings[] = $val;
        }
        return [$sql, $bindings, null];
    }

    private function ensureSystemTables(): void
    {
        if (!Schema::hasTable('_dbstudio_make_table_meta')) {
            Schema::create('_dbstudio_make_table_meta', function ($table) {
                $table->string('target_table')->primary();
                $table->string('created_by_query_id');
                $table->longText('schema_json');
                $table->string('updated_at');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_backups')) {
            Schema::create('_dbstudio_make_table_backups', function ($table) {
                $table->string('id')->primary();
                $table->string('query_id')->index();
                $table->string('target_table');
                $table->string('backup_label');
                $table->string('created_at');
                $table->integer('row_count');
                $table->longText('schema_json');
                $table->longText('payload_json');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_locks')) {
            Schema::create('_dbstudio_make_table_locks', function ($table) {
                $table->string('query_id')->primary();
                $table->string('locked_at');
                $table->string('locked_by');
                $table->string('trigger_type');
                $table->string('expires_at');
            });
        }
        if (!Schema::hasTable('_dbstudio_make_table_audit')) {
            Schema::create('_dbstudio_make_table_audit', function ($table) {
                $table->string('id')->primary();
                $table->string('query_id')->index();
                $table->string('query_name');
                $table->string('target_table');
                $table->string('mode');
                $table->string('trigger_type');
                $table->string('actor_id');
                $table->string('started_at');
                $table->string('finished_at');
                $table->integer('rows_before')->nullable();
                $table->integer('rows_after')->nullable();
                $table->string('status');
                $table->string('reason_code')->nullable();
                $table->string('backup_label')->nullable();
            });
        }
    }

    private function writeAudit(array $spec, string $trigger, string $actorId, string $status, ?string $reason = null, ?int $before = null, ?int $after = null, ?string $backupLabel = null, ?string $startedAt = null): void
    {
        $this->ensureSystemTables();
        // GDPR data minimization: no row payloads or parameter values stored in audit log
        $now = Carbon::now('UTC')->toIso8601String();
        DB::table('_dbstudio_make_table_audit')->insert([
            'id' => (string) Str::uuid(),
            'query_id' => $spec['id'],
            'query_name' => $spec['name'],
            'target_table' => $spec['targetName'],
            'mode' => $spec['mode'],
            'trigger_type' => $trigger,
            'actor_id' => $actorId,
            'started_at' => $startedAt ?? $now,
            'finished_at' => $now,
            'rows_before' => $before,
            'rows_after' => $after,
            'status' => $status,
            'reason_code' => $reason,
            'backup_label' => $backupLabel,
        ]);
    }

    public function index(Request $request)
    {
        $actor = $this->actor($request);
        $items = [];
        foreach ($this->specs() as $spec) {
            $r = $this->rights($spec, $actor);
            if (!$r['execute']) continue;
            $items[] = [
                'id' => $spec['id'],
                'name' => $spec['name'],
                'targetName' => $spec['targetName'],
                'mode' => $spec['mode'],
                'directRun' => $spec['directRun'],
                'backup' => $spec['backup'],
                'backupLimit' => $spec['backupLimit'],
                'requiredParams' => $spec['requiredParams'],
                'parameterDefaults' => $spec['parameterDefaults'],
                'rights' => $r,
            ];
        }
        return response()->json(['items' => $items]);
    }

    public function preview(Request $request, string $id)
    {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        $actor = $this->actor($request);
        if (!$this->rights($spec, $actor)['execute']) return response()->json(['reason_code' => 'denied'], 403);

        [$sql, $bindings, $missing] = $this->bindSourceSql($spec, (array) $request->input('parameters', []));
        if ($missing !== null) return response()->json(['reason_code' => 'params', 'field' => $missing], 422);

        $rows = array_map(fn($r) => (array) $r, DB::select($sql, $bindings));
        $target = $spec['targetName'];
        $exists = Schema::hasTable($target);
        $before = $exists ? DB::table($target)->count() : 0;

        if ($exists && $spec['mode'] === 'create') return response()->json(['reason_code' => 'exists'], 409);
        if ($exists && !empty($spec['hasBlockingRelationships']) && in_array($spec['mode'], ['replace', 'recreate'], true)) {
            return response()->json(['reason_code' => 'relations'], 409);
        }
        if (count($rows) === 0 && $exists && in_array($spec['mode'], ['replace', 'recreate'], true) && empty($spec['allowEmpty'])) {
            return response()->json(['reason_code' => 'noRows'], 409);
        }

        $after = $spec['mode'] === 'append' ? ($before + count($rows)) : count($rows);
        return response()->json([
            'before' => $before,
            'incoming' => count($rows),
            'after' => $after,
            'destructive' => $exists && in_array($spec['mode'], ['replace', 'recreate'], true),
            'rows' => array_slice($rows, 0, 20),
        ]);
    }

    public function execute(Request $request, string $id)
    {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        $actor = $this->actor($request);
        $r = $this->rights($spec, $actor);
        $trigger = (string) $request->input('trigger', 'manual');
        $startedAt = Carbon::now('UTC')->toIso8601String();

        if (!$r['execute'] || (in_array($spec['mode'], ['replace', 'recreate'], true) && !$r['overwrite'])) {
            $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'denied', null, null, null, $startedAt);
            return response()->json(['reason_code' => 'denied'], 403);
        }

        // Acquire DB concurrency lock (TTL 10 min)
        $now = Carbon::now('UTC');
        DB::table('_dbstudio_make_table_locks')->where('query_id', $id)->where('expires_at', '<=', $now->toIso8601String())->delete();
        if (DB::table('_dbstudio_make_table_locks')->where('query_id', $id)->exists()) {
            $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'already_running', null, null, null, $startedAt);
            return response()->json(['reason_code' => 'already_running'], 409);
        }
        DB::table('_dbstudio_make_table_locks')->insert([
            'query_id' => $id,
            'locked_at' => $now->toIso8601String(),
            'locked_by' => $actor['id'],
            'trigger_type' => $trigger,
            'expires_at' => $now->copy()->addSeconds(self::LOCK_TTL_SECONDS)->toIso8601String(),
        ]);

        try {
            [$sql, $bindings, $missing] = $this->bindSourceSql($spec, (array) $request->input('parameters', []));
            if ($missing !== null) {
                $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'params', null, null, null, $startedAt);
                return response()->json(['reason_code' => 'params', 'field' => $missing], 422);
            }

            $incoming = array_map(fn($row) => (array) $row, DB::select($sql, $bindings));
            $target = $spec['targetName'];
            $exists = Schema::hasTable($target);
            $existingRows = $exists ? array_map(fn($row) => (array) $row, DB::table($target)->get()->all()) : [];
            $before = count($existingRows);

            if ($exists && $spec['mode'] === 'create') {
                $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'exists', $before, null, null, $startedAt);
                return response()->json(['reason_code' => 'exists'], 409);
            }
            if ($exists && !empty($spec['hasBlockingRelationships']) && in_array($spec['mode'], ['replace', 'recreate'], true)) {
                $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'relations', $before, null, null, $startedAt);
                return response()->json(['reason_code' => 'relations'], 409);
            }
            if ($exists && $spec['mode'] === 'recreate') {
                $meta = DB::table('_dbstudio_make_table_meta')->where('target_table', $target)->first();
                if (!$meta || $meta->created_by_query_id !== $spec['id']) {
                    $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'owner', $before, null, null, $startedAt);
                    return response()->json(['reason_code' => 'owner'], 409);
                }
            }
            if (count($incoming) === 0 && $exists && in_array($spec['mode'], ['replace', 'recreate'], true) && empty($spec['allowEmpty'])) {
                $this->writeAudit($spec, $trigger, $actor['id'], 'blocked', 'noRows', $before, null, null, $startedAt);
                return response()->json(['reason_code' => 'noRows'], 409);
            }

            $isUnattended = in_array($trigger, ['startup', 'schedule', 'workflow'], true);
            $shouldBackup = $exists && ($isUnattended ? ($spec['backup'] !== 'never') : ($request->has('createBackup') ? (bool)$request->input('createBackup') : $spec['backup'] !== 'never'));
            $backupLabel = null;

            DB::transaction(function () use ($spec, $target, $exists, $existingRows, $before, $incoming, $shouldBackup, &$backupLabel) {
                if ($shouldBackup) {
                    $nowTs = Carbon::now('UTC');
                    $tz = $spec['schedule']['timezone'] ?? 'Europe/Vienna';
                    try {
                        $labelTs = $nowTs->copy()->setTimezone($tz);
                    } catch (\Throwable $e) {
                        $labelTs = $nowTs->copy();
                    }
                    $backupLabel = $this->backupLabel($target, $labelTs);
                    DB::table('_dbstudio_make_table_backups')->insert([
                        'id' => (string) Str::uuid(),
                        'query_id' => $spec['id'],
                        'target_table' => $target,
                        'backup_label' => $backupLabel,
                        'created_at' => $nowTs->toIso8601String(),
                        'row_count' => $before,
                        'schema_json' => json_encode($spec['projection']),
                        'payload_json' => json_encode($existingRows),
                    ]);
                    $limit = (int) ($spec['backupLimit'] ?? 5);
                    $staleIds = DB::table('_dbstudio_make_table_backups')
                        ->where('query_id', $spec['id'])
                        ->orderByDesc('created_at')
                        ->skip($limit)
                        ->take(1000)
                        ->pluck('id');
                    if ($staleIds->count() > 0) {
                        DB::table('_dbstudio_make_table_backups')->whereIn('id', $staleIds)->delete();
                    }
                }

                if (!$exists || $spec['mode'] === 'recreate') {
                    Schema::dropIfExists($target);
                    Schema::create($target, function ($table) use ($spec) {
                        foreach ($spec['sqlColumns'] as $col) {
                            $c = $table->text($col['name'])->nullable();
                            if (!empty($col['primary'])) $c->nullable(false)->primary();
                        }
                    });
                    DB::table('_dbstudio_make_table_meta')->updateOrInsert(
                        ['target_table' => $target],
                        ['created_by_query_id' => $spec['id'], 'schema_json' => json_encode($spec['projection']), 'updated_at' => Carbon::now('UTC')->toIso8601String()]
                    );
                } elseif ($spec['mode'] === 'replace') {
                    DB::table($target)->delete();
                }

                if (count($incoming) > 0) {
                    $colNames = array_map(fn($c) => $c['name'], $spec['projection']);
                    $batch = array_map(function ($row) use ($colNames) {
                        $out = [];
                        foreach ($colNames as $n) $out[$n] = $row[$n] ?? null;
                        return $out;
                    }, $incoming);
                    foreach (array_chunk($batch, 250) as $chunk) {
                        DB::table($target)->insert($chunk);
                    }
                }
            });

            $after = $spec['mode'] === 'append' ? ($before + count($incoming)) : count($incoming);
            $this->writeAudit($spec, $trigger, $actor['id'], 'done', null, $before, $after, $backupLabel, $startedAt);
            return response()->json(['status' => 'done', 'targetName' => $target, 'before' => $before, 'after' => $after, 'backupLabel' => $backupLabel]);
        } finally {
            DB::table('_dbstudio_make_table_locks')->where('query_id', $id)->delete();
        }
    }

    public function backups(Request $request, string $id)
    {
        $this->ensureSystemTables();
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->rights($spec, $this->actor($request))['backups']) return response()->json(['reason_code' => 'denied'], 403);
        $items = DB::table('_dbstudio_make_table_backups')
            ->select('id', 'target_table', 'backup_label', 'created_at', 'row_count')
            ->where('query_id', $id)
            ->orderByDesc('created_at')
            ->get();
        return response()->json(['items' => $items]);
    }

    public function restore(Request $request, string $id, string $backupId)
    {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        $actor = $this->actor($request);
        if (!$this->rights($spec, $actor)['restore']) return response()->json(['reason_code' => 'denied'], 403);
        if (!empty($spec['hasBlockingRelationships'])) return response()->json(['reason_code' => 'relations'], 409);

        $backup = DB::table('_dbstudio_make_table_backups')->where('id', $backupId)->where('query_id', $id)->first();
        if (!$backup) return response()->json(['reason_code' => 'backupError'], 404);
        if (json_decode($backup->schema_json, true) !== $spec['projection']) {
            return response()->json(['reason_code' => 'schema'], 409);
        }

        $payload = json_decode($backup->payload_json, true) ?: [];
        DB::transaction(function () use ($backup, $payload) {
            DB::table($backup->target_table)->delete();
            foreach (array_chunk($payload, 250) as $chunk) {
                DB::table($backup->target_table)->insert($chunk);
            }
        });
        $this->writeAudit($spec, 'manual', $actor['id'], 'restored', null, null, count($payload), $backup->backup_label);
        return response()->json(['status' => 'restored', 'targetName' => $backup->target_table, 'rows' => count($payload), 'backupLabel' => $backup->backup_label]);
    }

    public function deleteBackup(Request $request, string $id, string $backupId)
    {
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        $actor = $this->actor($request);
        if (!$this->rights($spec, $actor)['backups']) return response()->json(['reason_code' => 'denied'], 403);
        DB::table('_dbstudio_make_table_backups')->where('id', $backupId)->where('query_id', $id)->delete();
        $this->writeAudit($spec, 'manual', $actor['id'], 'backup_removed');
        return response()->json(['status' => 'removed', 'id' => $backupId]);
    }

    public function history(Request $request, string $id)
    {
        $this->ensureSystemTables();
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->rights($spec, $this->actor($request))['execute']) return response()->json(['reason_code' => 'denied'], 403);
        $items = DB::table('_dbstudio_make_table_audit')
            ->where('query_id', $id)
            ->orderByDesc('started_at')
            ->limit(1000)
            ->get();
        return response()->json(['items' => $items]);
    }

    public function targetData(Request $request, string $id)
    {
        $this->ensureSystemTables();
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->rights($spec, $this->actor($request))['execute']) return response()->json(['reason_code' => 'denied'], 403);
        $target = $spec['targetName'];
        if (!Schema::hasTable($target)) {
            return response()->json(['tableName' => $target, 'exists' => false, 'total' => 0, 'rows' => []]);
        }
        $limit = max(1, min(1000, (int) $request->query('limit', 200)));
        $total = DB::table($target)->count();
        $rows = array_map(fn($r) => (array) $r, DB::table($target)->limit($limit)->get()->all());
        return response()->json(['tableName' => $target, 'exists' => true, 'total' => $total, 'rows' => $rows]);
    }

    public function backupData(Request $request, string $id, string $backupId)
    {
        $this->ensureSystemTables();
        $spec = $this->findSpec($id);
        if (!$spec) return response()->json(['reason_code' => 'missing'], 404);
        if (!$this->rights($spec, $this->actor($request))['backups']) return response()->json(['reason_code' => 'denied'], 403);
        $backup = DB::table('_dbstudio_make_table_backups')->where('id', $backupId)->where('query_id', $id)->first();
        if (!$backup) return response()->json(['reason_code' => 'missing'], 404);
        $limit = max(1, min(1000, (int) $request->query('limit', 200)));
        $allRows = json_decode((string) $backup->payload_json, true) ?: [];
        return response()->json([
            'tableName' => $backup->backup_label,
            'exists' => true,
            'total' => count($allRows),
            'rows' => array_slice($allRows, 0, $limit),
        ]);
    }
}
`;

  const scheduledEntries = specs
    .filter((s) => s.schedule.enabled && s.schedule.cron)
    .map(
      (s) =>
        `Schedule::call(fn() => app(\\App\\Http\\Controllers\\MakeTableController::class)->execute(new \\Illuminate\\Http\\Request(['trigger' => 'schedule']), '${s.id}'))->cron('${s.schedule.cron}');`
    )
    .join('\n');

  const consoleRoutes = `<?php

use Illuminate\\Support\\Facades\\Schedule;

// Scheduled Make-Table queries (run via: php artisan schedule:run)
${scheduledEntries || '// No scheduled Make-Table cron expressions configured.'}
`;

  const apiRouteSnippet = `
// Saved Make-Table Queries (REST contract)
Route::prefix('make-table')->group(function () {
    Route::get('/', [\\App\\Http\\Controllers\\MakeTableController::class, 'index']);
    Route::post('/{id}/preview', [\\App\\Http\\Controllers\\MakeTableController::class, 'preview']);
    Route::post('/{id}/execute', [\\App\\Http\\Controllers\\MakeTableController::class, 'execute']);
    Route::get('/{id}/backups', [\\App\\Http\\Controllers\\MakeTableController::class, 'backups']);
    Route::get('/{id}/backups/{backupId}/data', [\\App\\Http\\Controllers\\MakeTableController::class, 'backupData']);
    Route::post('/{id}/backups/{backupId}/restore', [\\App\\Http\\Controllers\\MakeTableController::class, 'restore']);
    Route::delete('/{id}/backups/{backupId}', [\\App\\Http\\Controllers\\MakeTableController::class, 'deleteBackup']);
    Route::get('/{id}/history', [\\App\\Http\\Controllers\\MakeTableController::class, 'history']);
    Route::get('/{id}/target-data', [\\App\\Http\\Controllers\\MakeTableController::class, 'targetData']);
});
`;

  return {
    files: [
      {
        name: '2026_12_29_999999_create_dbstudio_make_table_system_tables.php',
        path: `${root}/database/migrations/2026_12_29_999999_create_dbstudio_make_table_system_tables.php`,
        content: migrationContent,
        language: 'php',
      },
      {
        name: 'MakeTableController.php',
        path: `${root}/app/Http/Controllers/MakeTableController.php`,
        content: controllerContent,
        language: 'php',
      },
      {
        name: 'console.php',
        path: `${root}/routes/console.php`,
        content: consoleRoutes,
        language: 'php',
      },
    ],
    apiRouteSnippet,
  };
}
