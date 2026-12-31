import { exact, isBinary } from '../../config/sqlTypes';

import { Table, Relationship, Query, BackendConfig, VirtualFile, DbType } from '../../types/index';
import { toPascalCase, toCamelCase, toSnakeCase, sortTablesByDependencies } from './common';
import { generateDatabaseScripts } from './databaseGenerator';
import { generateLaravelMakeTableFiles } from './makeTableBackend/laravelMakeTableGenerator';
import { generateLaravelActionQueryFiles } from './makeTableBackend/actionQueriesBackendGenerator';

const toBase64Utf8 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

export const generateLaravel = (tables: Table[], relationships: Relationship[], queries: Query[], config: BackendConfig): VirtualFile[] => {
  const files: VirtualFile[] = [];
  const root = `Backend/${config.projectName}`;
  const sortedTables = sortTablesByDependencies(tables, relationships);

  // 1. Environment Template (.env.example)
  let dbConnection = 'mysql';
  let dbHost = '127.0.0.1';
  let dbPort = '3306';
  let dbDatabase = toSnakeCase(config.projectName || 'laravel');
  let dbUsername = 'root';
  let dbPassword = '';

  if (config.dbType === DbType.SQLite) {
    dbConnection = 'sqlite';
    dbDatabase = '';
  } else if (config.dbType === DbType.SQL) {
    dbConnection = 'sqlsrv';
    dbPort = '1433';
  }

  if (config.dbConnection) {
    const parts = config.dbConnection.split(';');
    parts.forEach(p => {
      const [k, v] = p.split('=');
      if (!k || !v) return;
      const key = k.trim().toLowerCase();
      const val = v.trim();
      if (key === 'server' || key === 'host' || key === 'data source') dbHost = val;
      if (key === 'database' || key === 'initial catalog') dbDatabase = val;
      if (key === 'user' || key === 'uid' || key === 'user id') dbUsername = val;
      if (key === 'password' || key === 'pwd') dbPassword = val;
      if (key === 'port') dbPort = val;
    });
  }

  const dbEnvBlock = dbConnection === 'sqlite'
    ? `DB_CONNECTION=sqlite
DB_FOREIGN_KEYS=true
# DB_DATABASE=/absolute/path/to/database.sqlite`
    : `DB_CONNECTION=${dbConnection}
DB_HOST=${dbHost}
DB_PORT=${dbPort}
DB_DATABASE=${dbDatabase}
DB_USERNAME=${dbUsername}
DB_PASSWORD="${dbPassword}"
DB_FOREIGN_KEYS=true`;

  const envExampleContent = `APP_NAME="${config.projectName}"
APP_ENV=local
APP_KEY=
APP_DEBUG=true
APP_URL=http://127.0.0.1:${config.port || 8000}

LOG_CHANNEL=stack
LOG_STACK=single
LOG_LEVEL=debug

${dbEnvBlock}

SESSION_DRIVER=file
SESSION_LIFETIME=120
FILESYSTEM_DISK=local
QUEUE_CONNECTION=sync
CACHE_STORE=file
`;
  files.push({ name: '.env.example', path: `${root}/.env.example`, content: envExampleContent, language: 'text' });

  const corsConfigContent = `<?php

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => ['*'],
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
`;
  files.push({ name: 'cors.php', path: `${root}/config/cors.php`, content: corsConfigContent, language: 'php' });

  if (config.environments) {
    config.environments.forEach(env => {
      const suffix = env.name === 'Production' ? 'production' : env.name === 'Staging' ? 'staging' : 'development';
      let envFileContent = `APP_NAME="${config.projectName}"
APP_ENV=${suffix}
APP_KEY=
APP_DEBUG=${suffix === 'production' ? 'false' : 'true'}
APP_URL=${env.apiUrl || `http://127.0.0.1:${config.port || 8000}`}

LOG_CHANNEL=stack
LOG_LEVEL=${suffix === 'production' ? 'info' : 'debug'}

${dbEnvBlock}

SESSION_DRIVER=file
CACHE_STORE=file
`;
      if (env.vars) {
        Object.entries(env.vars).forEach(([k, v]) => {
          envFileContent += `\n${k}=${v}`;
        });
      }
      files.push({
        name: `.env.${suffix}`,
        path: `${root}/.env.${suffix}`,
        content: envFileContent,
        language: 'text'
      });
    });
  }

  // 2. Composer JSON (Laravel 11)
  const slug = toSnakeCase(config.projectName || 'app').replace(/_/g, '-');
  files.push({
    name: 'composer.json',
    path: `${root}/composer.json`,
    content: JSON.stringify({
      name: `${slug}/laravel-api`,
      type: 'project',
      description: `${config.projectName} — Generated with DB Studio Pro`,
      keywords: ['framework', 'laravel', 'api'],
      license: 'MIT',
      require: {
        php: '^8.2',
        'laravel/framework': '^12.0',
      },
      autoload: {
        'psr-4': {
          'App\\': 'app/',
          'Database\\Factories\\': 'database/factories/',
          'Database\\Seeders\\': 'database/seeders/',
        },
      },
      scripts: {
        'post-autoload-dump': [
          'Illuminate\\Foundation\\ComposerScripts::postAutoloadDump',
          '@php artisan package:discover --ansi',
        ],
      },
      config: {
        'optimize-autoloader': true,
        'preferred-install': 'dist',
        'sort-packages': true,
      },
      'minimum-stability': 'stable',
      'prefer-stable': true,
    }, null, 2) + '\n',
    language: 'json',
  });

  // 3. Laravel 11 Core Bootstrap Files (artisan, bootstrap/app.php, public/index.php, Base Controller, storage dirs)
  files.push({
    name: 'artisan',
    path: `${root}/artisan`,
    content: `#!/usr/bin/env php
<?php

use Symfony\\Component\\Console\\Input\\ArgvInput;

define('LARAVEL_START', microtime(true));

require __DIR__.'/vendor/autoload.php';

$status = (require_once __DIR__.'/bootstrap/app.php')
    ->handleCommand(new ArgvInput);

exit($status);
`,
    language: 'php',
  });

  files.push({
    name: 'app.php',
    path: `${root}/bootstrap/app.php`,
    content: `<?php

use Illuminate\\Foundation\\Application;
use Illuminate\\Foundation\\Configuration\\Exceptions;
use Illuminate\\Foundation\\Configuration\\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        ${config.authConfig?.useUserLogin ? `$middleware->api(prepend: [\\App\\Http\\Middleware\\JwtAuthMiddleware::class]);` : '//'}
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
`,
    language: 'php',
  });

  files.push({
    name: 'providers.php',
    path: `${root}/bootstrap/providers.php`,
    content: `<?php

return [
];
`,
    language: 'php',
  });

  files.push({
    name: 'index.php',
    path: `${root}/public/index.php`,
    content: `<?php

use Illuminate\\Http\\Request;

define('LARAVEL_START', microtime(true));

if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

require __DIR__.'/../vendor/autoload.php';

(require_once __DIR__.'/../bootstrap/app.php')
    ->handleRequest(Request::capture());
`,
    language: 'php',
  });

  files.push({
    name: 'Controller.php',
    path: `${root}/app/Http/Controllers/Controller.php`,
    content: `<?php

namespace App\\Http\\Controllers;

abstract class Controller
{
    //
}
`,
    language: 'php',
  });

  const keepDirs = [
    'bootstrap/cache/.gitignore',
    'storage/app/.gitignore',
    'storage/framework/cache/data/.gitignore',
    'storage/framework/sessions/.gitignore',
    'storage/framework/testing/.gitignore',
    'storage/framework/views/.gitignore',
    'storage/logs/.gitignore',
    'database/factories/.gitignore',
  ];
  keepDirs.forEach(rel => {
    files.push({
      name: '.gitignore',
      path: `${root}/${rel}`,
      content: '*\n!.gitignore\n',
      language: 'text',
    });
  });

  // 4. Deterministic Migrations (sorted by FK dependencies: parent tables first)
  sortedTables.forEach((table, index) => {
    const seq = String(index + 1).padStart(6, '0');
    const ts = `2026_01_01_${seq}`;
    const tableName = toSnakeCase(table.name);

    const schemaFields = table.fields.map(f => {
      const methods: Record<string, string> = {
        INTEGER: 'integer', INT: 'integer', TINYINT: 'tinyInteger', SMALLINT: 'smallInteger',
        MEDIUMINT: 'mediumInteger', BIGINT: 'bigInteger', DATE: 'date', DATETIME: 'dateTime',
        DATETIME2: 'dateTime', DATETIMEOFFSET: 'dateTimeTz', TIME: 'time', TIMESTAMP: 'timestamp',
        BOOLEAN: 'boolean', BIT: 'boolean', YEAR: 'year', CHAR: 'char', TEXT: 'text', LONGTEXT: 'longText',
        MEDIUMTEXT: 'mediumText', TINYTEXT: 'tinyText', JSON: 'json', JSON_NATIVE: 'json', UUID: 'uuid',
        UNIQUEIDENTIFIER: 'uuid', FLOAT: 'float', DOUBLE: 'double', REAL: 'double', ENUM: 'enum', SET: 'set',
      };
      const laravelType = exact(f.type) || f.type.endsWith('MONEY') ? 'decimal'
        : isBinary(f.type) ? 'binary' : methods[f.type.toUpperCase()] ?? 'string';
      let args = '';
      if (laravelType === 'decimal') args = `, ${f.precision ?? (f.type === 'PERCENTAGE' ? 5 : 18)}, ${f.scale ?? (f.type.endsWith('MONEY') ? 4 : 2)}`;
      if (['enum', 'set'].includes(laravelType)) args = ', [' + (f.enumValues ?? []).map(v => "'" + v.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'").join(', ') + ']';
      if (['string', 'char'].includes(laravelType) && f.length) args = ', ' + f.length;

      let modifiers = f.unsigned ? '->unsigned()' : '';
      if (f.isAutoIncrement) {
        modifiers += '->autoIncrement()';
      } else if (f.isPrimaryKey) {
        modifiers += '->primary()';
      }
      if (f.allowNull && !f.isPrimaryKey) modifiers += '->nullable()';
      if (f.defaultValue !== undefined && f.defaultValue !== '') modifiers += `->default('${String(f.defaultValue).replaceAll("'", "\\'")}')`;

      return `            $table->${laravelType}('${f.name}'${args})${modifiers};`;
    }).join('\n');

    const tableRels = relationships.filter(r => r.toTableId === table.id);
    const fkConstraints = tableRels.map(rel => {
      const parentTable = tables.find(t => t.id === rel.fromTableId);
      const fkField = table.fields.find(f => f.id === rel.toFieldId);
      const parentField = parentTable?.fields.find(f => f.id === rel.fromFieldId);
      if (!parentTable || !fkField) return '';
      const refCol = parentField?.name || 'id';
      const onDelete = rel.onDelete === 'CASCADE' ? 'cascade' : 'restrict';
      let constraint = `            $table->foreign('${fkField.name}')->references('${refCol}')->on('${toSnakeCase(parentTable.name)}')->onDelete('${onDelete}')`;
      if (rel.onUpdate && rel.onUpdate !== 'NO ACTION') constraint += `->onUpdate('${rel.onUpdate.toLowerCase()}')`;
      return constraint + ';';
    }).filter(Boolean).join('\n');

    const migrationContent = `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('${tableName}', function (Blueprint $table) {
${schemaFields}${fkConstraints ? `\n${fkConstraints}` : ''}
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('${tableName}');
    }
};
`;
    files.push({
      name: `${ts}_create_${tableName}_table.php`,
      path: `${root}/database/migrations/${ts}_create_${tableName}_table.php`,
      content: migrationContent,
      language: 'php',
    });
  });

  // 5. Models & Controllers with FK validation & delete protection
  let apiRoutes = "<?php\n\nuse Illuminate\\Support\\Facades\\Route;\n";

  tables.forEach(table => {
    const modelName = toPascalCase(table.name);
    const controllerName = `${modelName}Controller`;
    const tableName = toSnakeCase(table.name);
    const pkField = table.fields.find(f => f.isPrimaryKey) || table.fields[0];
    const pkName = pkField?.name || 'id';
    const isAutoInc = Boolean(pkField?.isAutoIncrement);

    const fillable = table.fields
      .filter(f => !(f.isPrimaryKey && f.isAutoIncrement))
      .map(f => `'${f.name}'`)
      .join(', ');

    let relationMethods = '';
    const childRels = relationships.filter(r => r.fromTableId === table.id);
    childRels.forEach(rel => {
      const childTable = tables.find(t => t.id === rel.toTableId);
      const childField = childTable?.fields.find(f => f.id === rel.toFieldId);
      const parentField = table.fields.find(f => f.id === rel.fromFieldId);
      if (childTable && childField) {
        const methodName = toCamelCase(childTable.name) + 's';
        relationMethods += `
    public function ${methodName}()
    {
        return $this->hasMany(${toPascalCase(childTable.name)}::class, '${childField.name}', '${parentField?.name || pkName}');
    }
`;
      }
    });

    const parentRels = relationships.filter(r => r.toTableId === table.id);
    parentRels.forEach(rel => {
      const parentTable = tables.find(t => t.id === rel.fromTableId);
      const myField = table.fields.find(f => f.id === rel.toFieldId);
      const parentField = parentTable?.fields.find(f => f.id === rel.fromFieldId);
      if (parentTable && myField) {
        const methodName = toCamelCase(parentTable.name);
        relationMethods += `
    public function ${methodName}()
    {
        return $this->belongsTo(${toPascalCase(parentTable.name)}::class, '${myField.name}', '${parentField?.name || 'id'}');
    }
`;
      }
    });

    const modelContent = `<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Factories\\HasFactory;
use Illuminate\\Database\\Eloquent\\Model;

class ${modelName} extends Model
{
    use HasFactory;

    protected $table = '${tableName}';
    protected $primaryKey = '${pkName}';
    public $incrementing = ${isAutoInc ? 'true' : 'false'};
    protected $fillable = [${fillable}];
${relationMethods}}
`;
    files.push({ name: `${modelName}.php`, path: `${root}/app/Models/${modelName}.php`, content: modelContent, language: 'php' });

    const fkChecks = parentRels.map(rel => {
      const parentTable = tables.find(t => t.id === rel.fromTableId);
      const myField = table.fields.find(f => f.id === rel.toFieldId);
      const parentField = parentTable?.fields.find(f => f.id === rel.fromFieldId);
      if (!parentTable || !myField) return '';
      const parentSnake = toSnakeCase(parentTable.name);
      const refCol = parentField?.name || 'id';
      return `        if ($request->filled('${myField.name}') && !DB::table('${parentSnake}')->where('${refCol}', $request->input('${myField.name}'))->exists()) {
            return response()->json(['detail' => 'Referenced ${parentTable.name}.${refCol} not found'], 400);
        }`;
    }).filter(Boolean).join('\n');

    const deleteChecks = childRels.map(rel => {
      const childTable = tables.find(t => t.id === rel.toTableId);
      const childField = childTable?.fields.find(f => f.id === rel.toFieldId);
      const parentField = table.fields.find(f => f.id === rel.fromFieldId);
      if (!childTable || !childField) return '';
      const childSnake = toSnakeCase(childTable.name);
      const parentCol = parentField?.name || pkName;
      if (rel.onDelete === 'CASCADE') {
        return `        DB::table('${childSnake}')->where('${childField.name}', $item->${parentCol})->delete();`;
      }
      return `        if (DB::table('${childSnake}')->where('${childField.name}', $item->${parentCol})->exists()) {
            return response()->json(['detail' => 'Cannot delete ${modelName} while referenced by ${toPascalCase(childTable.name)}'], 409);
        }`;
    }).filter(Boolean).join('\n');

    const controllerContent = `<?php

namespace App\\Http\\Controllers;

use App\\Models\\${modelName};
use Illuminate\\Database\\QueryException;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;

class ${controllerName} extends Controller
{
    public function index()
    {
        return response()->json(${modelName}::all());
    }

    public function store(Request $request)
    {
${fkChecks ? fkChecks + '\n' : ''}        try {
            $item = ${modelName}::create($request->only((new ${modelName}())->getFillable()));
            return response()->json($item, 201);
        } catch (QueryException $e) {
            return response()->json(['detail' => 'Integrity constraint violated'], 409);
        }
    }

    public function show($id)
    {
        return response()->json(${modelName}::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $item = ${modelName}::findOrFail($id);
${fkChecks ? fkChecks + '\n' : ''}        try {
            $item->update($request->only($item->getFillable()));
            return response()->json($item->fresh(), 200);
        } catch (QueryException $e) {
            return response()->json(['detail' => 'Integrity constraint violated'], 409);
        }
    }

    public function destroy($id)
    {
        $item = ${modelName}::findOrFail($id);
${deleteChecks ? deleteChecks + '\n' : ''}        try {
            $item->delete();
            return response()->json(null, 204);
        } catch (QueryException $e) {
            return response()->json(['detail' => 'Cannot delete record due to active references'], 409);
        }
    }
}
`;
    files.push({ name: `${controllerName}.php`, path: `${root}/app/Http/Controllers/${controllerName}.php`, content: controllerContent, language: 'php' });
    apiRoutes += `use App\\Http\\Controllers\\${controllerName};\n`;
  });

  apiRoutes += `\nRoute::get('health', fn () => response()->json(['status' => 'ok', 'service' => '${config.projectName}']));\n`;
  apiRoutes += `\n// Auto-generated Resources\n`;
  tables.forEach(table => {
    const modelName = toPascalCase(table.name);
    apiRoutes += `Route::apiResource('${toCamelCase(table.name)}', ${modelName}Controller::class);\n`;
  });

  if (config.authConfig?.useUserLogin) {
    const authControllerContent = `<?php

namespace App\\Http\\Controllers;

use Illuminate\\Http\\Request;

// DEMO AUTH STUB — NOT FOR PRODUCTION USE.
// Blocked automatically when APP_ENV=production or unless ALLOW_DEMO_AUTH=true.
// Replace with Laravel Sanctum / Passport before deploying to production.
class AuthController extends Controller
{
    private function demoAuthGuard()
    {
        $isProd = strtolower((string) env('APP_ENV', 'production')) === 'production';
        $allowed = filter_var(env('ALLOW_DEMO_AUTH', false), FILTER_VALIDATE_BOOLEAN);
        if ($isProd || !$allowed) {
            return response()->json([
                'detail' => 'Demo authentication is disabled. Set ALLOW_DEMO_AUTH=true only in local development or replace with production auth.',
            ], 503);
        }
        return null;
    }

    public function login(Request $request) {
        if ($blocked = $this->demoAuthGuard()) return $blocked;
        $username = $request->input('username', 'user');
        return response()->json(['token' => 'dummy-jwt-token-for-'.$username, 'user' => ['username' => $username, 'role' => 'Admin'], 'demo' => true]);
    }
    public function register(Request $request) {
        if ($blocked = $this->demoAuthGuard()) return $blocked;
        return response()->json(['message' => 'User registered successfully (demo mode)', 'demo' => true], 201);
    }
    public function loginSso(Request $request) {
        if ($blocked = $this->demoAuthGuard()) return $blocked;
        $provider = $request->input('provider', 'unknown');
        return response()->json(['token' => 'dummy-jwt-token-sso-'.$provider, 'user' => ['username' => $provider.' User', 'role' => 'User'], 'demo' => true]);
    }
}
`;
    files.push({ name: `AuthController.php`, path: `${root}/app/Http/Controllers/AuthController.php`, content: authControllerContent, language: 'php' });
    files.push({
      name: 'JwtAuthMiddleware.php',
      path: `${root}/app/Http/Middleware/JwtAuthMiddleware.php`,
      language: 'php',
      content: `<?php

namespace App\\Http\\Middleware;

use Closure;
use Illuminate\\Http\\Request;

class JwtAuthMiddleware
{
    private function b64UrlDecode(string $segment): string
    {
        $rem = strlen($segment) % 4;
        if ($rem > 0) $segment .= str_repeat('=', 4 - $rem);
        return (string) base64_decode(strtr($segment, '-_', '+/'), true);
    }

    public function handle(Request $request, Closure $next)
    {
        if ($request->isMethod('OPTIONS') || $request->is('api/health') || $request->is('api/auth/*')) {
            return $next($request);
        }
        $secret = trim((string) env('JWT_SECRET', ''));
        $auth = (string) $request->header('Authorization', '');
        if (strlen($secret) < 16 || !str_starts_with($auth, 'Bearer ')) {
            return response()->json(['detail' => 'Unauthorized'], 401);
        }
        $parts = explode('.', trim(substr($auth, 7)));
        if (count($parts) !== 3) {
            return response()->json(['detail' => 'Unauthorized'], 401);
        }
        $hdr = json_decode($this->b64UrlDecode($parts[0]), true);
        if (!is_array($hdr) || ($hdr['alg'] ?? '') !== 'HS256') {
            return response()->json(['detail' => 'Unauthorized'], 401);
        }
        $expected = hash_hmac('sha256', $parts[0] . '.' . $parts[1], $secret, true);
        $actual = $this->b64UrlDecode($parts[2]);
        if (!hash_equals($expected, $actual)) {
            return response()->json(['detail' => 'Unauthorized'], 401);
        }
        $payload = json_decode($this->b64UrlDecode($parts[1]), true);
        if (!is_array($payload) || (isset($payload['exp']) && (int) $payload['exp'] < time())) {
            return response()->json(['detail' => 'Unauthorized'], 401);
        }
        return $next($request);
    }
}
`,
    });
    apiRoutes += `use App\\Http\\Controllers\\AuthController;\nRoute::post('auth/login', [AuthController::class, 'login']);\nRoute::post('auth/register', [AuthController::class, 'register']);\nRoute::post('auth/login-sso', [AuthController::class, 'loginSso']);\n`;
  }

  const selectQueries = queries.filter(q => q.type === 'SELECT');
  if (selectQueries.length > 0) {
    let queryMethods = '';
    apiRoutes += `\n// Queries\nuse App\\Http\\Controllers\\QueriesController;\n`;
    selectQueries.forEach(q => {
      const camelName = toCamelCase(q.name);
      const safeName = toPascalCase(q.name);

      apiRoutes += `Route::get('queries/${camelName}', [QueriesController::class, 'get${safeName}']);\n`;

      queryMethods += `
    public function get${safeName}(Request $request) {
        $page = max(1, (int) $request->input('page', 1));
        $pageSize = max(1, (int) $request->input('pageSize', 20));
        $offset = ($page - 1) * $pageSize;

        $sql = 'SELECT * FROM "${safeName}" WHERE 1=1';
        $bindings = [];

        $countResult = DB::select('SELECT COUNT(*) as count FROM "${safeName}"');
        $total = $countResult[0]->count ?? 0;

        $sql .= ' LIMIT ? OFFSET ?';
        $bindings[] = $pageSize;
        $bindings[] = $offset;

        $results = DB::select($sql, $bindings);

        return response()->json([
            'data' => $results,
            'total' => (int) $total,
            'page' => $page,
            'pageSize' => $pageSize,
            'totalPages' => (int) ceil($total / $pageSize),
        ]);
    }
`;
    });

    const queriesControllerContent = `<?php

namespace App\\Http\\Controllers;

use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\DB;

class QueriesController extends Controller
{${queryMethods}
}
`;
    files.push({ name: `QueriesController.php`, path: `${root}/app/Http/Controllers/QueriesController.php`, content: queriesControllerContent, language: 'php' });
  }

  // Phase D: Saved Make-Table Queries (controller, system migration, routes, scheduler)
  const makeTableLaravel = generateLaravelMakeTableFiles(root, tables, relationships, queries, config);
  if (makeTableLaravel.files.length > 0) {
    files.push(...makeTableLaravel.files);
    apiRoutes += makeTableLaravel.apiRouteSnippet;
  }
  const actionLaravel = generateLaravelActionQueryFiles(root, tables, queries);
  if (actionLaravel.files.length > 0) {
    files.push(...actionLaravel.files);
    apiRoutes += actionLaravel.apiRouteSnippet;
  }

  files.push({ name: 'api.php', path: `${root}/routes/api.php`, content: apiRoutes, language: 'php' });

  const endpointList = sortedTables.map(t => `'/api/${toSnakeCase(t.name)}'`).join(', ');
  const webRoutes = `<?php

use Illuminate\\Support\\Facades\\Route;

Route::get('/', fn () => response()->json([
    'service' => '${config.projectName}',
    'status' => 'running',
    'health' => '/api/health',
    'endpoints' => [${endpointList}],
]));
`;
  files.push({ name: 'web.php', path: `${root}/routes/web.php`, content: webRoutes, language: 'php' });

  // 6. Database Seeder (Base64 JSON payload prevents quote/backslash escaping bugs for e.g. O'Neil / Müller)
  let seederInserts = '';
  sortedTables.forEach(table => {
    const tableName = toSnakeCase(table.name);
    if (table.data && table.data.length > 0) {
      const b64 = toBase64Utf8(JSON.stringify(table.data));
      seederInserts += `
            $${tableName}Data = json_decode(base64_decode('${b64}'), true);
            if (is_array($${tableName}Data) && count($${tableName}Data) > 0) {
                DB::transaction(function () use ($${tableName}Data) {
                    foreach (array_chunk($${tableName}Data, 100) as $chunk) {
                        DB::table('${tableName}')->insertOrIgnore($chunk);
                    }
                });
            }
`;
    }
  });

  const seederContent = `<?php

namespace Database\\Seeders;

use Illuminate\\Database\\Seeder;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Schema;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        Schema::disableForeignKeyConstraints();
        try {${seederInserts || '\n            // No initial seed rows'}
        } finally {
            Schema::enableForeignKeyConstraints();
        }
    }
}
`;
  files.push({ name: 'DatabaseSeeder.php', path: `${root}/database/seeders/DatabaseSeeder.php`, content: seederContent, language: 'php' });

  const dbScripts = generateDatabaseScripts(tables, relationships, config, queries);
  const sqlFile = dbScripts.find(f => f.name === 'schema.sql');
  if (sqlFile) {
    files.push({
      name: 'schema.sql',
      path: `${root}/database/schema.sql`,
      content: sqlFile.content,
      language: 'sql',
    });
  }

  const readmeContent = `# ${config.projectName} (Laravel 12 API)

## Voraussetzungen
1. **PHP 8.2+** (mit Erweiterungen \`pdo_sqlite\` bzw. \`pdo_mysql\`, \`mbstring\`, \`openssl\`, \`fileinfo\`)
2. **Composer 2**

## Einrichtung (leerer Ordner)
\`\`\`bash
composer install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite   # bei SQLite (unter Windows PowerShell: New-Item database/database.sqlite)
php artisan migrate --seed
\`\`\`

## Starten
\`\`\`bash
php artisan serve --host=127.0.0.1 --port=${config.port || 8000}
\`\`\`

Die API ist unter \`http://127.0.0.1:${config.port || 8000}/api/health\` erreichbar.
`;
  files.push({ name: 'README.md', path: `${root}/README.md`, content: readmeContent, language: 'markdown' });

  return files;
};
