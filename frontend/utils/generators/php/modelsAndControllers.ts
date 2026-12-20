import { Table, VirtualFile } from '../../../types/index';
import { toPascalCase } from '../common';

export function generatePhpBaseModel(root: string, isNoSql: boolean): VirtualFile {
  const baseModelContent = isNoSql
    ? `<?php
namespace App\\Models;

use MongoDB\\BSON\\ObjectId;

class BaseModel {
    protected $db;
    protected $collection_name;

    public function __construct($db) {
        $this->db = $db;
    }

    public function getAll() {
        $collection = $this->db->selectCollection($this->collection_name);
        $cursor = $collection->find();
        return iterator_to_array($cursor);
    }

    public function getById($id) {
        $collection = $this->db->selectCollection($this->collection_name);
        return $collection->findOne(['_id' => new ObjectId($id)]);
    }

    public function delete($id) {
        $collection = $this->db->selectCollection($this->collection_name);
        $result = $collection->deleteOne(['_id' => new ObjectId($id)]);
        return $result->getDeletedCount() > 0;
    }
}
?>`
    : `<?php
namespace App\\Models;

class BaseModel {
    protected $conn;
    protected $table_name;
    protected $primary_key = 'id';

    public function __construct($db) {
        $this->conn = $db;
    }

    public function getAll() {
        $query = "SELECT * FROM " . $this->table_name;
        $stmt = $this->conn->prepare($query);
        $stmt->execute();
        return $stmt->fetchAll(\\PDO::FETCH_ASSOC);
    }

    public function getById($id) {
        $query = "SELECT * FROM " . $this->table_name . " WHERE " . $this->primary_key . " = :id LIMIT 0,1";
        $stmt = $this->conn->prepare($query);
        $stmt->bindParam(":id", $id);
        $stmt->execute();
        return $stmt->fetch(\\PDO::FETCH_ASSOC);
    }

    public function delete($id) {
        $query = "DELETE FROM " . $this->table_name . " WHERE " . $this->primary_key . " = :id";
        $stmt = $this->conn->prepare($query);
        $stmt->bindParam(":id", $id);
        if($stmt->execute()) return true;
        return false;
    }
}
?>`;

  return { name: 'BaseModel.php', path: `${root}/models/BaseModel.php`, content: baseModelContent, language: 'php' };
}

export function generatePhpTableModelsAndControllers(root: string, tables: Table[], isNoSql: boolean): VirtualFile[] {
  const files: VirtualFile[] = [];

  tables.forEach(table => {
    const modelName = toPascalCase(table.name);
    const tableName = toPascalCase(table.name);

    const createdByField = table.fields.find(f =>
      ['createdby', 'created_by', 'erstellt_von', 'erstelltvon', 'created_user', 'createduser'].includes(f.name.toLowerCase())
    );
    const modifiedByField = table.fields.find(f =>
      ['modifiedby', 'modified_by', 'updatedby', 'updated_by', 'geaendert_von', 'bearbeitetvon', 'bearbeitet_von'].includes(
        f.name.toLowerCase()
      )
    );
    const createdDateField = table.fields.find(f =>
      ['createddate', 'created_date', 'createdat', 'created_at', 'erstellt_am', 'erstelltam'].includes(f.name.toLowerCase())
    );
    const modifiedDateField = table.fields.find(f =>
      ['modifieddate', 'modified_date', 'updatedat', 'updated_at', 'geaendert_am', 'bearbeitet_am'].includes(
        f.name.toLowerCase()
      )
    );

    const nowDefaultFields = table.fields.filter(f => {
      const isDateType = ['DATETIME', 'TIMESTAMP', 'DATE', 'TIME'].includes(f.type);
      const defStr = f.defaultValue !== undefined && f.defaultValue !== null ? String(f.defaultValue) : '';
      const hasNowDefault =
        defStr &&
        (defStr.toLowerCase().includes('now') ||
          defStr.toLowerCase().includes('current_timestamp') ||
          defStr.toLowerCase().includes('getdate'));
      return isDateType && hasNowDefault;
    });

    let onCreateAuditNoSql = '';
    if (createdByField) onCreateAuditNoSql += `        $doc['${createdByField.name}'] = \\getLoggedInUser();\n`;
    if (modifiedByField) onCreateAuditNoSql += `        $doc['${modifiedByField.name}'] = \\getLoggedInUser();\n`;
    if (createdDateField) onCreateAuditNoSql += `        $doc['${createdDateField.name}'] = date('Y-m-d H:i:s');\n`;
    if (modifiedDateField) onCreateAuditNoSql += `        $doc['${modifiedDateField.name}'] = date('Y-m-d H:i:s');\n`;
    nowDefaultFields.forEach(df => {
      onCreateAuditNoSql += `        if (empty($doc['${df.name}'])) $doc['${df.name}'] = date('Y-m-d H:i:s');\n`;
    });

    let onUpdateAuditNoSql = '';
    onUpdateAuditNoSql += `        $existing = $this->getById($id);\n`;
    if (createdByField) {
      onUpdateAuditNoSql += `        if ($existing) { $existingArr = (array)$existing; if (isset($existingArr['${createdByField.name}'])) $doc['${createdByField.name}'] = $existingArr['${createdByField.name}']; }\n`;
    }
    if (createdDateField) {
      onUpdateAuditNoSql += `        if ($existing) { $existingArr = (array)$existing; if (isset($existingArr['${createdDateField.name}'])) $doc['${createdDateField.name}'] = $existingArr['${createdDateField.name}']; }\n`;
    }
    if (modifiedByField) onUpdateAuditNoSql += `        $doc['${modifiedByField.name}'] = \\getLoggedInUser();\n`;
    if (modifiedDateField) onUpdateAuditNoSql += `        $doc['${modifiedDateField.name}'] = date('Y-m-d H:i:s');\n`;

    let onCreateAuditSql = '';
    if (createdByField) onCreateAuditSql += `        $data->${createdByField.name} = \\getLoggedInUser();\n`;
    if (modifiedByField) onCreateAuditSql += `        $data->${modifiedByField.name} = \\getLoggedInUser();\n`;
    if (createdDateField) {
      const fmt = createdDateField.type === 'DATE' ? 'Y-m-d' : createdDateField.type === 'TIME' ? 'H:i:s' : 'Y-m-d H:i:s';
      onCreateAuditSql += `        $data->${createdDateField.name} = date('${fmt}');\n`;
    }
    if (modifiedDateField) {
      const fmt = modifiedDateField.type === 'DATE' ? 'Y-m-d' : modifiedDateField.type === 'TIME' ? 'H:i:s' : 'Y-m-d H:i:s';
      onCreateAuditSql += `        $data->${modifiedDateField.name} = date('${fmt}');\n`;
    }
    nowDefaultFields.forEach(df => {
      const fmt = df.type === 'DATE' ? 'Y-m-d' : df.type === 'TIME' ? 'H:i:s' : 'Y-m-d H:i:s';
      onCreateAuditSql += `        if (empty($data->${df.name})) $data->${df.name} = date('${fmt}');\n`;
    });

    let onUpdateAuditSql = '';
    onUpdateAuditSql += `        $existing = $this->getById($id);\n`;
    if (createdByField) {
      onUpdateAuditSql += `        if ($existing && isset($existing['${createdByField.name}'])) $data->${createdByField.name} = $existing['${createdByField.name}'];\n`;
    }
    if (createdDateField) {
      onUpdateAuditSql += `        if ($existing && isset($existing['${createdDateField.name}'])) $data->${createdDateField.name} = $existing['${createdDateField.name}'];\n`;
    }
    if (modifiedByField) onUpdateAuditSql += `        $data->${modifiedByField.name} = \\getLoggedInUser();\n`;
    if (modifiedDateField) {
      const fmt = modifiedDateField.type === 'DATE' ? 'Y-m-d' : modifiedDateField.type === 'TIME' ? 'H:i:s' : 'Y-m-d H:i:s';
      onUpdateAuditSql += `        $data->${modifiedDateField.name} = date('${fmt}');\n`;
    }

    let modelContent = '';
    if (isNoSql) {
      modelContent = `<?php
namespace App\\Models;

class ${modelName} extends BaseModel {
    protected $collection_name = "${tableName}";

    private function applyHashes(&$doc) {
        foreach($doc as $k => $v) {
            if(stripos($k, 'password') !== false && strlen($v) > 0) {
                // Check if already hashed
                $info = password_get_info($v);
                if($info['algo'] == 0) {
                    $doc[$k] = password_hash($v, PASSWORD_DEFAULT);
                }
            }
        }
    }

    public function create($data) {
        $collection = $this->db->selectCollection($this->collection_name);
        // Cast object to array for MongoDB driver
        $doc = (array) $data;
${onCreateAuditNoSql}        $this->applyHashes($doc);
        $result = $collection->insertOne($doc);
        return $result->getInsertedCount() > 0;
    }

    public function update($id, $data) {
        $collection = $this->db->selectCollection($this->collection_name);
        $doc = (array) $data;
${onUpdateAuditNoSql}        $this->applyHashes($doc);
        $result = $collection->updateOne(
            ['_id' => new \\MongoDB\\BSON\\ObjectId($id)],
            ['$set' => $doc]
        );
        return $result->getModifiedCount() > 0;
    }
}
?>`;
    } else {
      const pkField = table.fields.find(f => f.isPrimaryKey);
      const pkName = pkField ? pkField.name : 'id';
      const fieldsList = table.fields.map(f => f.name).filter(n => n !== pkName);
      const updateStr = fieldsList.map(f => `${f} = :${f}`).join(', ');
      const bindParams = fieldsList
        .map(f => {
          if (f.toLowerCase().includes('password')) {
            return `if(isset($data->${f}) && strlen($data->${f}) > 0) { 
            $info = password_get_info($data->${f});
            if($info['algo'] == 0) { $data->${f} = password_hash($data->${f}, PASSWORD_DEFAULT); }
        }\n        $stmt->bindParam(":${f}", $data->${f});`;
          }
          return `$stmt->bindParam(":${f}", $data->${f});`;
        })
        .join('\n        ');

      modelContent = `<?php
namespace App\\Models;

class ${modelName} extends BaseModel {
    protected $table_name = "${tableName}";
    protected $primary_key = "${pkName}";

    public function create($data) {
${onCreateAuditSql}        $query = "INSERT INTO " . $this->table_name . " SET ${fieldsList.map(f => `${f}=:${f}`).join(', ')}";
        $stmt = $this->conn->prepare($query);

        // Sanitize & Bind
        ${bindParams}

        if($stmt->execute()) return true;
        return false;
    }

    public function update($id, $data) {
${onUpdateAuditSql}        $query = "UPDATE " . $this->table_name . " SET ${updateStr} WHERE " . $this->primary_key . " = :id";
        $stmt = $this->conn->prepare($query);

        $stmt->bindParam(":id", $id);
        ${bindParams}

        if($stmt->execute()) return true;
        return false;
    }
}
?>`;
    }

    files.push({ name: `${modelName}.php`, path: `${root}/models/${modelName}.php`, content: modelContent, language: 'php' });

    const controllerContent = `<?php
namespace App\\Controllers;

use App\\Models\\${modelName};

class ${modelName}Controller {
    private $model;

    public function __construct($db) {
        $this->model = new ${modelName}($db);
    }

    public function processRequest($method, $id = null) {
        switch ($method) {
            case 'GET':
                if ($id) {
                    $result = $this->model->getById($id);
                    echo json_encode($result ?: ["message" => "Not found"]);
                } else {
                    $result = $this->model->getAll();
                    echo json_encode($result);
                }
                break;
            case 'POST':
                $data = json_decode(file_get_contents("php://input"));
                if($this->model->create($data)) {
                    http_response_code(201);
                    echo json_encode(["message" => "Created"]);
                } else {
                    http_response_code(503);
                    echo json_encode(["message" => "Unable to create"]);
                }
                break;
            case 'PUT':
                $data = json_decode(file_get_contents("php://input"));
                if($this->model->update($id, $data)) {
                    echo json_encode(["message" => "Updated"]);
                } else {
                    echo json_encode(["message" => "Unable to update"]);
                }
                break;
            case 'DELETE':
                if($this->model->delete($id)) {
                    echo json_encode(["message" => "Deleted"]);
                } else {
                    echo json_encode(["message" => "Unable to delete"]);
                }
                break;
        }
    }
}
?>`;
    files.push({
      name: `${modelName}Controller.php`,
      path: `${root}/controllers/${modelName}Controller.php`,
      content: controllerContent,
      language: 'php'
    });
  });

  return files;
}
