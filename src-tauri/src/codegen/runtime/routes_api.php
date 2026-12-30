<?php
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => ['status' => 'ok']);
Route::post('/auth/login', fn () => response()->json(['error' => 'Demo login disabled'], 503));

$plans = json_decode(file_get_contents(__DIR__ . '/../api.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($plans as $key => $plan) {
    [$method, $path] = explode(' ', $key, 2);
    $uri = str_replace('/:id', '/{id}', substr($path, 5));
    Route::match([$method], $uri, function (Request $request) use ($plan, $method) {
        $secret = trim((string) getenv('DBSTUDIO_API_TOKEN'));
        if ($secret === '') return response()->json(['error' => 'API token not configured'], 503);
        if (!hash_equals('Bearer '.$secret, (string) $request->header('Authorization')))
            return response()->json(['error' => 'Invalid bearer token'], 401);
        try {
            $data = json_decode($request->getContent() ?: '{}', false, 512, JSON_THROW_ON_ERROR);
            $payload = json_encode(['id' => $request->route('id'), 'data' => $data,
                'search' => $request->query('search', '')], JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            return response()->json(['error' => 'Invalid JSON'], 400);
        }
        $db = new PDO('sqlite:'.__DIR__.'/../database.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $db->exec('PRAGMA foreign_keys=ON');
        $db->exec($method === 'GET' ? 'BEGIN' : 'BEGIN IMMEDIATE');
        $run = function ($sql) use ($db, $payload) {
            $statement = $db->prepare($sql);
            $statement->execute(str_contains($sql, ':input') ? ['input' => $payload] : []);
            return $statement->fetchColumn();
        };
        try {
            if (isset($plan['guard']) && ($reason = $run($plan['guard'])) !== false) {
                $db->exec('ROLLBACK');
                return response()->json(['reason_code' => $reason], 422);
            }
            foreach ($plan['steps'] as $sql) $result = $run($sql);
            if ($result === false) {
                $db->exec('ROLLBACK');
                return response()->json(['error' => 'Record not found'], 404);
            }
            $db->exec('COMMIT');
            if ($plan['status'] === 204) return response()->noContent();
            return response($result, $plan['status'])->header('Content-Type', 'application/json');
        } catch (PDOException $e) {
            $db->exec('ROLLBACK');
            $status = ($e->errorInfo[1] & 255) === 19 ? ($method === 'DELETE' ? 409 : 400) : 500;
            return response()->json(['error' => 'Database operation failed'], $status);
        }
    });
}
