import type { Field, FieldType } from '../types/database';
import { catalogKeys, isInteger, isServer } from './sqlTypes';

const aliases: Record<string, FieldType> = {
  SERIAL:'INTEGER', BIGSERIAL:'BIGINT', SMALLSERIAL:'SMALLINT', BOOL:'BOOLEAN', JSONB:'JSON',
  CLOB:'TEXT', STRING:'VARCHAR', 'DOUBLE PRECISION':'DOUBLE', DEC:'DECIMAL', FIXED:'DECIMAL',
  INT1:'TINYINT', INT2:'SMALLINT', INT3:'MEDIUMINT', INT4:'INT', INT8:'BIGINT',
  FLOAT4:'FLOAT', FLOAT8:'DOUBLE', GEOMCOLLECTION:'GEOMETRYCOLLECTION', SYSNAME:'NVARCHAR',
  'CHARACTER VARYING':'VARCHAR', CHARACTER:'CHAR',
};

export function readSqlType(input: string, db = ''): Pick<Field,'type'> & Partial<Field> {
  const match = input.trim().match(/^(double\s+precision|character\s+varying|[\w]+)\s*(?:\(((?:'(?:(?:'')|[^'])*'|[^()'])*)\))?\s*(unsigned\b)?/i);
  if (!match) throw new Error('Spaltentyp fehlt.');
  const raw = match[1].toUpperCase().replace(/\s+/g,' ');
  const args = match[2]?.trim();
  const key = Object.hasOwn(aliases,raw) ? aliases[raw] : raw as FieldType;
  const type = isServer(db) && key === 'TIMESTAMP' ? 'ROWVERSION'
    : isServer(db) && key === 'JSON' ? 'JSON_NATIVE' : key;
  // SQLite accepts arbitrary declarations. Apply its ordered affinity rules for custom names.
  if (db === 'SQLite' && !catalogKeys.some(k => k === type)) {
    const name = input.toUpperCase();
    return { type: name.includes('INT') ? 'INTEGER' : /CHAR|CLOB|TEXT/.test(name) ? 'TEXT'
      : name.includes('BLOB') ? 'BLOB' : /REAL|FLOA|DOUB/.test(name) ? 'REAL' : 'NUMERIC' };
  }
  if (!catalogKeys.some(k => k === type)) throw new Error('Unbekannter SQL-Datentyp ' + raw);
  const field: Pick<Field,'type'> & Partial<Field> = {type};
  if (match[3] && isInteger(type)) field.unsigned = true;
  if (raw === 'SYSNAME') field.length = 128;
  if (!args) return field;
  if (type === 'ENUM' || type === 'SET') {
    field.enumValues = Array.from(args.matchAll(/'((?:''|[^'])*)'/g), m => m[1].replaceAll("''","'").replaceAll('\\\\','\\'));
  } else if (args.toUpperCase() === 'MAX') field.maxLength = true;
  else if (/^\d+(?:\s*,\s*\d+)?$/.test(args)) {
    const [n,scale] = args.split(',').map(Number);
    if (type === 'DECIMAL' || type === 'NUMERIC') {
      field.precision = n;
      field.scale = scale ?? 0;
    } else if (type === 'FLOAT') field.precision = n;
    else if (['TIME','DATETIME','DATETIME2','DATETIMEOFFSET','TIMESTAMP'].includes(type)) field.timePrecision = n;
    else if (!isInteger(type)) field.length = n;
  } else throw new Error('Nicht unterstützte Parameter für ' + type);
  return field;
}
