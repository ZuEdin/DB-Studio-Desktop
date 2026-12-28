import { BackendConfig, VirtualFile } from '../../../types/index';

export function generatePhpRouterFile(root: string, config: BackendConfig): VirtualFile {
  const routerContent = `<?php
use App\\Config\\Database;

// Autoloader (composer optional)
if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}
spl_autoload_register(function ($class_name) {
    $relative = str_replace(['App\\\\', '\\\\'], ['', '/'], $class_name);
    $candidates = [
        __DIR__ . '/' . $relative . '.php',
        __DIR__ . '/' . preg_replace_callback('/^([^\\/]+)\\//', function ($m) {
            return strtolower($m[1]) . '/';
        }, $relative) . '.php',
    ];
    foreach ($candidates as $file) {
        if (file_exists($file)) {
            require_once $file;
            return;
        }
    }
});

// When running via PHP built-in server (php -S 127.0.0.1:5000 index.php), serve real static files directly
if (php_sapi_name() === 'cli-server') {
    $staticPath = __DIR__ . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if (is_file($staticPath) && realpath($staticPath) !== __FILE__) {
        return false;
    }
}

function isDemoAuthAllowed() {
    $env = strtolower((string) getenv('APP_ENV'));
    $allow = strtolower((string) getenv('ALLOW_DEMO_AUTH'));
    return $env !== 'production' && in_array($allow, ['1', 'true', 'yes'], true);
}

function getLoggedInUser() {
    $authHeader = '';
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } else {
        $headers = array_change_key_case(function_exists('getallheaders') ? getallheaders() : [], CASE_LOWER);
        if (isset($headers['authorization'])) {
            $authHeader = $headers['authorization'];
        }
    }
    if (!empty($authHeader) && preg_match('/Bearer\\s+(.*)$/i', $authHeader, $matches)) {
        $token = $matches[1];
        if (isDemoAuthAllowed()) {
            if (strpos($token, 'dummy-jwt-token-for-') === 0) {
                return str_replace('dummy-jwt-token-for-', '', $token);
            }
            if (strpos($token, 'dummy-jwt-token-sso-') === 0) {
                return str_replace('dummy-jwt-token-sso-', '', $token) . ' User';
            }
        }
        return 'Authenticated';
    }
    return 'System';
}

// CORS Config (Allow Credentials and Reflect Origin)
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header("Access-Control-Allow-Origin: {$_SERVER['HTTP_ORIGIN']}");
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
}

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    if (isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_METHOD']))
        header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
    if (isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS']))
        header("Access-Control-Allow-Headers: {$_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS']}");
    exit(0);
}

header("Content-Type: application/json; charset=UTF-8");

// Router Logic
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uriSegments = explode('/', trim($uri, '/'));

$resource = null;
$id = null;

if (isset($uriSegments[0]) && $uriSegments[0] === 'api' && isset($uriSegments[1])) {
    $resource = $uriSegments[1];
    $id = isset($uriSegments[2]) ? $uriSegments[2] : null;
} elseif (isset($uriSegments[0])) {
    $resource = $uriSegments[0];
    $id = isset($uriSegments[1]) ? $uriSegments[1] : null;
}

if (!$resource) {
    echo json_encode(["message" => "Welcome to ${config.projectName} API"]);
    exit();
}

$controllerName = 'App\\\\Controllers\\\\' . ucfirst($resource) . 'Controller';
if (!class_exists($controllerName)) {
    $cleanResource = str_replace(['_', '-'], ' ', $resource);
    $pascalResource = str_replace(' ', '', ucwords($cleanResource));
    $candidateName = 'App\\\\Controllers\\\\' . $pascalResource . 'Controller';
    if (class_exists($candidateName)) {
        $controllerName = $candidateName;
    }
}

if (class_exists($controllerName)) {
    $database = new Database();
    $db = $database->getConnection();
    
    $controller = new $controllerName($db);
    $controller->processRequest($_SERVER["REQUEST_METHOD"], $id);
} else {
    http_response_code(404);
    echo json_encode(["message" => "Resource '$resource' not found."]);
}
?>`;

  return { name: 'index.php', path: `${root}/index.php`, content: routerContent, language: 'php' };
}

export function generatePhpAuthControllerFile(root: string): VirtualFile {
  const authControllerContent = `<?php
namespace App\\Controllers;

// DEMO AUTH STUB — NOT FOR PRODUCTION USE.
// Blocked automatically when APP_ENV=production or unless ALLOW_DEMO_AUTH=true.
class AuthController {
    private $db;

    public function __construct($db) {
        $this->db = $db;
    }

    private function demoAuthAllowed(): bool {
        $env = strtolower((string) getenv('APP_ENV'));
        $allow = strtolower((string) getenv('ALLOW_DEMO_AUTH'));
        return $env !== 'production' && in_array($allow, ['1', 'true', 'yes'], true);
    }

    public function processRequest($method, $action = null) {
        if ($method !== 'POST') {
            http_response_code(405);
            echo json_encode(["message" => "Method not allowed"]);
            return;
        }

        if (!$this->demoAuthAllowed()) {
            http_response_code(503);
            echo json_encode(["message" => "Demo authentication is disabled in production. Set ALLOW_DEMO_AUTH=true locally or replace with production auth."]);
            return;
        }

        $data = json_decode(file_get_contents("php://input"));

        if ($action === 'login') {
            echo json_encode([
                "token" => "dummy-jwt-token-for-" . ($data->username ?? 'user'),
                "user" => ["username" => $data->username ?? 'user', "role" => "Admin"],
                "demo" => true
            ]);
        } elseif ($action === 'login-sso') {
            echo json_encode([
                "token" => "dummy-jwt-token-for-sso-" . ($data->provider ?? 'unknown'),
                "user" => ["username" => "SSO User", "role" => "User"],
                "demo" => true
            ]);
        } elseif ($action === 'register') {
            http_response_code(201);
            echo json_encode(["message" => "User registered successfully (demo mode)", "demo" => true]);
        } else {
            http_response_code(400);
            echo json_encode(["message" => "Bad request auth action"]);
        }
    }
}
?>`;

  return { name: 'AuthController.php', path: `${root}/controllers/AuthController.php`, content: authControllerContent, language: 'php' };
}

export function generatePhpHtaccessAndReadme(root: string, config: BackendConfig): VirtualFile[] {
  const readmeContent = `# ${config.projectName} (PHP Native)

## Voraussetzungen
1. Installieren Sie **PHP** (Version 7.4 oder höher).
2. Installieren Sie **Composer** (für Autoloading, optional aber empfohlen).
3. Stellen Sie sicher, dass Ihre Datenbank (${config.dbType}) läuft.

## Einrichtung
1. Öffnen Sie \`config/Database.php\` und passen Sie die Verbindungseinstellungen an (Host, User, Password).
2. Führen Sie im Terminal \`composer install\` aus (oder nutzen Sie den eingebauten Fallback-Autoloader im \`index.php\`, falls keine externen Libs genutzt werden).

## Starten
Sie können den eingebauten PHP-Server verwenden. Öffnen Sie ein Terminal in diesem Ordner:

\`\`\`bash
# Server starten
php -S localhost:${config.port}
\`\`\`

Die API ist dann unter \`http://localhost:${config.port}/api\` erreichbar.
`;

  return [
    {
      name: '.htaccess',
      path: `${root}/.htaccess`,
      content: `RewriteEngine On\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteCond %{REQUEST_FILENAME} !-d\nRewriteRule ^(.*)$ index.php [QSA,L]`,
      language: 'text'
    },
    { name: 'README.md', path: `${root}/README.md`, content: readmeContent, language: 'markdown' }
  ];
}
