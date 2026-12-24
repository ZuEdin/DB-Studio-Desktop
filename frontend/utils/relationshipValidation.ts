import { FieldType } from '../types/index';

type TypeCategory = 'integer' | 'decimal' | 'string' | 'guid' | 'datetime' | 'boolean' | 'binary' | 'other';

const INTEGER_TYPES = new Set([
  'INTEGER',
  'INT',
  'ID',
  'BIGINT',
  'SMALLINT',
  'TINYINT',
  'MEDIUMINT',
  'AUTOINCREMENT',
  'COUNTER',
  'LONG',
]);

const DECIMAL_TYPES = new Set([
  'DECIMAL',
  'NUMERIC',
  'MONEY',
  'CURRENCY',
  'DOUBLE',
  'FLOAT',
  'REAL',
  'NUMBER',
  'SINGLE',
]);

const STRING_TYPES = new Set([
  'VARCHAR',
  'NVARCHAR',
  'CHAR',
  'NCHAR',
  'TEXT',
  'MEMO',
  'LONGTEXT',
  'MEDIUMTEXT',
  'SHORT_TEXT',
  'LONG_TEXT',
  'EMAIL',
  'URL',
  'PHONE',
  'ENUM',
]);

const GUID_TYPES = new Set(['UUID', 'GUID', 'UNIQUEIDENTIFIER']);
const DATETIME_TYPES = new Set(['DATE', 'DATETIME', 'DATETIME2', 'TIMESTAMP', 'TIME']);
const BOOLEAN_TYPES = new Set(['BOOLEAN', 'BOOL', 'BIT', 'YESNO']);
const BINARY_TYPES = new Set(['BLOB', 'BINARY', 'VARBINARY', 'OLE', 'ATTACHMENT']);

export function getFieldTypeCategory(type?: FieldType | string): TypeCategory {
  const norm = String(type || '').trim().toUpperCase();
  if (INTEGER_TYPES.has(norm)) return 'integer';
  if (DECIMAL_TYPES.has(norm)) return 'decimal';
  if (GUID_TYPES.has(norm)) return 'guid';
  if (STRING_TYPES.has(norm)) return 'string';
  if (DATETIME_TYPES.has(norm)) return 'datetime';
  if (BOOLEAN_TYPES.has(norm)) return 'boolean';
  if (BINARY_TYPES.has(norm)) return 'binary';
  return 'other';
}

/**
 * Prüft, ob zwei Feldtypen für eine Fremdschlüssel-Beziehung (Foreign Key / Join) kompatibel sind.
 * Verhindert z. B. ungültige Beziehungen zwischen INTEGER und VARCHAR.
 */
export function areFieldTypesCompatibleForRelationship(
  typeA?: FieldType | string,
  typeB?: FieldType | string
): boolean {
  if (!typeA || !typeB) return false;
  const normA = String(typeA).trim().toUpperCase();
  const normB = String(typeB).trim().toUpperCase();
  if (normA === normB) return true;

  const catA = getFieldTypeCategory(normA);
  const catB = getFieldTypeCategory(normB);

  if (catA === 'binary' || catB === 'binary') return false;
  if (catA === 'other' || catB === 'other') return normA === normB;

  // GUID/UUID ist mit String-Spalten (z. B. CHAR(36)/VARCHAR(36)) kompatibel, aber niemals mit Integer
  if ((catA === 'guid' && catB === 'string') || (catA === 'string' && catB === 'guid')) {
    return true;
  }

  return catA === catB;
}
