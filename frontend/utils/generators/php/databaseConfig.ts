import { BackendConfig, VirtualFile, DbType } from '../../../types/index';

export function generatePhpComposerFile(root: string, config: BackendConfig): VirtualFile {
  const requires: Record<string, string> = {
    php: '>=7.4',
    'ext-json': '*'
  };

  if (config.dbType === DbType.NoSQL) {
    requires['mongodb/mongodb'] = '^1.15';
  } else {
    requires['ext-pdo'] = '*';
  }

  return {
    name: 'composer.json',
    path: `${root}/composer.json`,
    content: JSON.stringify(
      {
        name: config.projectName.toLowerCase() + '/api',
        description: 'Auto-generated PHP Backend',
        type: 'project',
        require: requires,
        autoload: {
          'psr-4': {
            'App\\': './'
          }
        }
      },
      null,
      2
    ),
    language: 'json'
  };
}

export function generatePhpDatabaseFile(root: string, config: BackendConfig): VirtualFile {
  let dbClassContent = '';

  if (config.dbType === DbType.NoSQL) {
    const uri = config.dbConnection || 'mongodb://localhost:27017';
    let dbName = 'my_db';
    const parts = uri.split('/');
    if (parts.length > 3 && parts[3]) dbName = parts[3].split('?')[0];

    dbClassContent = `<?php
namespace App\\Config;

use MongoDB\\Client;

class Database {
    private $uri = "${uri}";
    private $db_name = "${dbName}";
    public $conn;

    public function getConnection() {
        $this->conn = null;
        try {
            $client = new Client($this->uri);
            $this->conn = $client->selectDatabase($this->db_name);
        } catch(\\Exception $exception) {
            echo "Connection error: " . $exception->getMessage();
        }
        return $this->conn;
    }
}
?>`;
  } else {
    let host = 'localhost';
    let db_name = 'my_db';
    let username = 'root';
    let password = '';
    let port = '';

    if (config.dbConnection) {
      const parts = config.dbConnection.split(';');
      parts.forEach(p => {
        const [k, v] = p.split('=');
        if (!k || !v) return;
        const key = k.trim().toLowerCase();
        const val = v.trim();
        if (key === 'server' || key === 'data source' || key === 'host') host = val;
        if (key === 'database' || key === 'initial catalog') db_name = val;
        if (key === 'user id' || key === 'uid' || key === 'user') username = val;
        if (key === 'password' || key === 'pwd') password = val;
        if (key === 'port') port = val;
      });
    }

    dbClassContent = `<?php
namespace App\\Config;

use PDO;
use PDOException;

class Database {
    public $conn;

    public function loadEnv() {
        $activeEnv = getenv('APP_ENV') ?: 'development';
        $envFile = __DIR__ . '/../.env.' . $activeEnv;
        if (!file_exists($envFile)) {
            $envFile = __DIR__ . '/../.env';
        }
        if (file_exists($envFile)) {
            $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            foreach ($lines as $line) {
                if (strpos(trim($line), '#') === 0) continue;
                if (strpos($line, '=') === false) continue;
                list($name, $value) = explode('=', $line, 2);
                $name = trim($name);
                $value = trim($value);
                if (preg_match('/^"(.*)"$/', $value, $matches)) {
                    $value = $matches[1];
                }
                $_ENV[$name] = $value;
                putenv("{$name}={$value}");
            }
        }
    }

    public function getConnection() {
        $this->conn = null;
        $this->loadEnv();
        try {
            $dbType = getenv('DB_CONNECTION') ?: '${config.dbType === DbType.SQLite ? 'sqlite' : config.dbType === DbType.MySQL ? 'mysql' : 'sqlsrv'}';
            if ($dbType === 'sqlite') {
                $dbDir = __DIR__ . "/../database";
                if (!is_dir($dbDir)) {
                    @mkdir($dbDir, 0777, true);
                }
                $dbFile = getenv('DB_STORAGE') ?: '${config.dbConnection.includes('=') ? config.dbConnection.split('=')[1] : 'app.db'}';
                $dbPath = $dbDir . "/" . $dbFile;
                $isNew = !file_exists($dbPath) || filesize($dbPath) === 0;
                $this->conn = new PDO("sqlite:" . $dbPath);
                $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
                if ($isNew && file_exists($dbDir . "/seed.sql")) {
                    $sql = file_get_contents($dbDir . "/seed.sql");
                    if (!empty($sql)) {
                        $this->conn->exec($sql);
                    }
                }
            } else {
                $dbHost = getenv('DB_HOST') ?: '${host}';
                $dbName = getenv('DB_NAME') ?: '${db_name}';
                $dbUser = getenv('DB_USER') ?: '${username}';
                $dbPass = getenv('DB_PASSWORD') ?: '${password}';
                $dbPort = getenv('DB_PORT') ?: '${port}';
                
                if ($dbType === 'mysql') {
                    $portStr = $dbPort ? ";port=" . $dbPort : '';
                    $this->conn = new PDO("mysql:host=" . $dbHost . ";dbname=" . $dbName . $portStr, $dbUser, $dbPass);
                } else {
                    $this->conn = new PDO("sqlsrv:Server=" . $dbHost . ";Database=" . $dbName, $dbUser, $dbPass);
                }
                $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
                $this->conn->exec("set names utf8");
            }
        } catch(PDOException $exception) {
            echo "Connection error: " . $exception->getMessage();
        }
        return $this->conn;
    }
}
?>`;
  }

  return { name: 'Database.php', path: `${root}/config/Database.php`, content: dbClassContent, language: 'php' };
}

export function generatePhpEnvFiles(root: string, config: BackendConfig): VirtualFile[] {
  const generatePhpEnvContent = (conn: string, vars?: Record<string, string>) => {
    let envHost = 'localhost';
    let envDbName = 'my_db';
    let envUser = 'root';
    let envPass = '';
    let envPort = '';

    if (conn) {
      const parts = conn.split(';');
      parts.forEach(p => {
        const [k, v] = p.split('=');
        if (!k || !v) return;
        const key = k.trim().toLowerCase();
        const val = v.trim();
        if (key === 'server' || key === 'data source' || key === 'host') envHost = val;
        if (key === 'database' || key === 'initial catalog') envDbName = val;
        if (key === 'user id' || key === 'uid' || key === 'user') envUser = val;
        if (key === 'password' || key === 'pwd') envPass = val;
        if (key === 'port') envPort = val;
      });
    }
    const dbConnType = config.dbType === DbType.SQLite ? 'sqlite' : config.dbType === DbType.MySQL ? 'mysql' : 'sqlsrv';
    let base = `DB_CONNECTION=${dbConnType}\nDB_HOST=${envHost}\nDB_NAME=${envDbName}\nDB_USER=${envUser}\nDB_PASSWORD=${envPass}\nDB_PORT=${envPort}`;
    if (config.dbType === DbType.SQLite) {
      const dbFile = conn.includes('=') ? conn.split('=')[1] : 'app.db';
      base = `DB_CONNECTION=sqlite\nDB_STORAGE=${dbFile}`;
    }
    if (vars) {
      Object.entries(vars).forEach(([k, v]) => {
        base += `\n${k}=${v}`;
      });
    }
    return base + '\n';
  };

  const envFiles: VirtualFile[] = [
    {
      name: '.env',
      path: `${root}/.env`,
      content: generatePhpEnvContent(config.dbConnection),
      language: 'text'
    }
  ];

  if (config.environments) {
    config.environments.forEach(env => {
      const suffix = env.name === 'Production' ? 'production' : env.name === 'Staging' ? 'staging' : 'development';
      envFiles.push({
        name: `.env.${suffix}`,
        path: `${root}/.env.${suffix}`,
        content: generatePhpEnvContent(env.dbConnection || config.dbConnection, env.vars),
        language: 'text'
      });
    });
  }

  return envFiles;
}
