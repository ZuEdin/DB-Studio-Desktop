import type { Field, Table } from '../types/database';

export const integerTypes = ['TINYINT','SMALLINT','MEDIUMINT','INT','INTEGER','BIGINT'] as const;
const spatial = ['GEOMETRY','POINT','LINESTRING','POLYGON','MULTIPOINT','MULTILINESTRING','MULTIPOLYGON','GEOMETRYCOLLECTION'] as const;
const groups = {
  'Ganzzahlen': integerTypes,
  'Zahlen und Geld': ['DECIMAL','NUMERIC','FLOAT','DOUBLE','REAL','MONEY','SMALLMONEY','BIT','BOOLEAN'],
  'Text und Auswahl': ['CHAR','VARCHAR','NCHAR','NVARCHAR','TINYTEXT','TEXT','NTEXT','MEDIUMTEXT','LONGTEXT','ENUM','SET'],
  'Datum und Uhrzeit': ['DATE','TIME','DATETIME','DATETIME2','SMALLDATETIME','DATETIMEOFFSET','TIMESTAMP','YEAR'],
  'Binärdaten': ['BINARY','VARBINARY','TINYBLOB','BLOB','MEDIUMBLOB','LONGBLOB','IMAGE','ROWVERSION'],
  'Spezialtypen': ['JSON','JSON_NATIVE','XML','UNIQUEIDENTIFIER','SQL_VARIANT','HIERARCHYID','VECTOR','ANY'],
  'Geodaten': [...spatial,'GEOGRAPHY'],
  'Fachtypen': ['UUID','EMAIL','PHONE','URL','CURRENCY','PERCENTAGE','UNIT_MEASURE','ORDNUNGSZAHL','IBAN','BIC','COLOR_HEX'],
} as const;
export type CatalogType = typeof groups[keyof typeof groups][number];
export const catalogKeys = Object.values(groups).flat() as CatalogType[];
const mysql = new Set<string>([
  ...integerTypes,'DECIMAL','NUMERIC','FLOAT','DOUBLE','REAL','BIT','BOOLEAN',
  'CHAR','VARCHAR','TINYTEXT','TEXT','MEDIUMTEXT','LONGTEXT','ENUM','SET',
  'DATE','TIME','DATETIME','TIMESTAMP','YEAR','BINARY','VARBINARY','TINYBLOB','BLOB',
  'MEDIUMBLOB','LONGBLOB','JSON',...spatial,
]);
const server = new Set<string>([
  'BIGINT','INT','INTEGER','SMALLINT','TINYINT','DECIMAL','NUMERIC','MONEY','SMALLMONEY','FLOAT','REAL','BIT',
  'CHAR','VARCHAR','NCHAR','NVARCHAR','TEXT','NTEXT','DATE','TIME','DATETIME','DATETIME2','SMALLDATETIME','DATETIMEOFFSET',
  'BINARY','VARBINARY','IMAGE','ROWVERSION','UNIQUEIDENTIFIER','XML','SQL_VARIANT','HIERARCHYID','GEOMETRY','GEOGRAPHY','VECTOR','JSON_NATIVE',
]);
const sqlite = new Set(['INT','INTEGER','REAL','TEXT','BLOB','ANY','NUMERIC']);
const portable = new Set(['INTEGER','INT','BIGINT','SMALLINT','BOOLEAN','VARCHAR','CHAR','TEXT','DECIMAL','NUMERIC','DOUBLE','REAL','FLOAT','DATE','DATETIME','TIME','TIMESTAMP','JSON','ENUM','UUID']);
export const isServer = (db: string) => db === 'SQL' || db === 'SQL Server' || db === 'MSSQL';
export const isInteger = (key: string) => integerTypes.some(t => t === key);
export const isBinary = (key: string) => /^(?:VAR)?BINARY$|BLOB$|^(IMAGE|ROWVERSION)$/.test(key);
export const exact = (key: string) => ['DECIMAL','NUMERIC','CURRENCY','PERCENTAGE'].includes(key);
export const canUseMax = (key: string, db: string) => isServer(db) && ['VARCHAR','NVARCHAR','VARBINARY'].includes(key);
export const canIncrement = (key: string, db: string) => db === 'SQLite' ? key === 'INTEGER' :
  isInteger(key) && (key !== 'MEDIUMINT' || db === 'MySQL');
export const timePrecision = (key: string, db: string) => db === 'MySQL' ? ['TIME','DATETIME','TIMESTAMP'].includes(key) :
  isServer(db) && ['TIME','DATETIME2','DATETIMEOFFSET'].includes(key);

export function typeGroups(db: string, strict = false) {
  const native = db === 'MySQL' ? mysql : isServer(db) ? server : db === 'SQLite' ? sqlite : portable;
  const result: Record<string, CatalogType[]> = {};
  for (const [label, types] of Object.entries(groups)) {
    const values = types.filter(k => label === 'Fachtypen' ? !(db === 'SQLite' && strict)
      : native.has(k) && !(db === 'SQLite' && (strict ? k === 'NUMERIC' : k === 'ANY')));
    if (values.length) result[label] = values;
  }
  if (db === 'SQLite' && !strict) result['Logische Typen · SQLite-Affinität'] =
    ['BOOLEAN','VARCHAR','CHAR','DATE','TIME','DATETIME','TIMESTAMP','DECIMAL','DOUBLE','JSON','ENUM'];
  if (isServer(db)) result['Logische Typen'] = ['BOOLEAN','DOUBLE','ENUM','JSON'];
  return result;
}

export function typeLabel(key: string) {
  if (key === 'VECTOR') return 'VECTOR · SQL Server 2025+';
  if (key === 'JSON_NATIVE') return 'JSON · SQL Server 2025+';
  if (key === 'ROWVERSION') return 'ROWVERSION (TIMESTAMP)';
  if (['IMAGE','NTEXT'].includes(key)) return key + ' · veraltet';
  return key;
}

export function typeHint(type: string, db: string) {
  if (type === 'BIGINT') return '8 Byte. Große IDs als Text übertragen, damit JavaScript keine Stellen rundet.';
  if (type === 'ROWVERSION') return '8 Byte. SQL Server setzt den Wert bei jeder Änderung automatisch.';
  if (type === 'TIMESTAMP' && db === 'MySQL') return 'MySQL konvertiert zwischen Sitzungszeitzone und UTC.';
  if (type === 'JSON_NATIVE' || type === 'VECTOR') return 'Vor dem Export die Unterstützung auf dem Zielserver prüfen.';
  if (db === 'SQLite' && type === 'INTEGER') return 'SQLite speichert ganze Zahlen mit variabler Größe bis 64 Bit.';
  if (isInteger(type)) return ({TINYINT:1, SMALLINT:2, MEDIUMINT:3, INT:4, INTEGER:4} as Record<string,number>)[type] + ' Byte. Kleine Schlüssel reduzieren den Platzbedarf von Indizes.';
  if (exact(type)) return db === 'SQLite' ? 'NUMERIC kann auf Gleitkomma runden. Für exakte Geldbeträge ganze Cent verwenden.' : 'Präzision zählt alle Stellen, Skala die Nachkommastellen.';
  if (['FLOAT','REAL','DOUBLE'].includes(type)) return 'Näherungswert. Für Geldbeträge exakte Dezimalzahlen verwenden.';
  if (/TEXT|BLOB|BINARY|IMAGE/.test(type)) return 'Bei großen Werten Indexgrenzen und Speicherbedarf prüfen.';
  if (type === 'ANY') return 'Nur in STRICT-Tabellen bleibt der ursprüngliche SQLite-Speichertyp unverändert.';
  return '';
}

export function typeWarnings(tables: Table[], db: string): string[] {
  const choices = new Set<string>(Object.values(typeGroups(db)).flat());
  const warnings: string[] = [];
  for (const table of tables) {
    const strict = db === 'SQLite' && table.sqliteStrict;
    const available = strict ? new Set<string>(Object.values(typeGroups(db,true)).flat()) : choices;
    for (const f of table.fields) {
      const prefix = table.name + '.' + f.name + ' · ';
      if (!available.has(f.type)) warnings.push(prefix + f.type + ' ist für dieses Ziel nicht direkt verfügbar.');
      if (f.unsigned && db !== 'MySQL') warnings.push(prefix + 'UNSIGNED kann beim Wechsel Werte verlieren.');
      if (f.isAutoIncrement && !canIncrement(f.type,db)) warnings.push(prefix + 'Automatische Nummerierung nicht unterstützt.');
      if (f.type === 'TIMESTAMP' && isServer(db)) warnings.push(prefix + 'Zeitstempel wird DATETIME2. Für Versionsnummern ROWVERSION wählen.');
      if (db === 'SQLite' && exact(f.type)) warnings.push(prefix + 'SQLite erzwingt keine feste Dezimalpräzision.');
      if (isServer(db) && f.type === 'JSON') warnings.push(prefix + 'JSON wird als NVARCHAR(MAX) gespeichert.');
      if (f.type === 'VECTOR' || f.type === 'JSON_NATIVE') warnings.push(prefix + 'SQL Server 2025 oder neuer erforderlich.');
      if (f.type === 'TINYINT' && (isServer(db) || db === 'MySQL')) warnings.push(prefix + 'Wertebereich prüfen. SQL Server verwendet 0–255, MySQL standardmäßig −128–127.');
    }
  }
  return warnings;
}

export type SqlField = Partial<Field> & { type: Field['type'] };
export function sqlType(f: SqlField, db: string, strict = false): string {
  const k = f.type;
  const fail = (why: string): never => { throw new Error((f.name || k) + ' · ' + why); };
  const range = (n: number, min: number, max: number) => {
    if (!Number.isInteger(n) || n < min || n > max) fail(k + ' erwartet ' + min + ' bis ' + max + '.');
    return n;
  };
  if (k === 'ID') return db === 'SQLite' ? 'INTEGER' : 'INT';
  if (!catalogKeys.includes(k)) return fail('Unbekannter Datentyp ' + k);
  const ms = isServer(db), my = db === 'MySQL';
  if (f.unsigned && !my) fail('UNSIGNED wird nur für MySQL unterstützt.');
  if (f.maxLength && !canUseMax(k,db)) fail('MAX ist für dieses Ziel nicht zulässig.');
  if (db === 'SQLite') {
    if (strict && (!sqlite.has(k) || k === 'NUMERIC')) fail(k + ' ist in STRICT nicht zulässig.');
    if (k === 'ANY' && !strict) fail('ANY erfordert STRICT.');
    if (sqlite.has(k)) return k;
    if (isInteger(k) || k === 'BOOLEAN' || k === 'BIT') return 'INTEGER';
    if (isBinary(k)) return 'BLOB';
    if (exact(k) || k === 'MONEY' || k === 'SMALLMONEY') return 'NUMERIC';
    if (k === 'DOUBLE' || k === 'FLOAT') return 'REAL';
    if (portable.has(k) || ['TIMESTAMP','NCHAR','NVARCHAR','ENUM','TINYTEXT','NTEXT','LONGTEXT','MEDIUMTEXT','UNIQUEIDENTIFIER'].includes(k)
        || groups.Fachtypen.some(t => t === k)) return 'TEXT';
    return fail(k + ' kann nicht automatisch nach SQLite konvertiert werden.');
  }
  const sizes: Record<string,number> = {EMAIL:255,PHONE:50,URL:2048,UNIT_MEASURE:15,ORDNUNGSZAHL:30,IBAN:34,BIC:11,COLOR_HEX:9};
  if (sizes[k]) return 'VARCHAR(' + sizes[k] + ')';
  if (k === 'UUID') return ms ? 'UNIQUEIDENTIFIER' : my ? 'CHAR(36)' : 'UUID';
  if (k === 'JSON') return ms ? 'NVARCHAR(MAX)' : my ? 'JSON' : 'JSONB';
  if (k === 'BOOLEAN') return ms ? 'BIT' : 'BOOLEAN';
  if (k === 'DOUBLE') return ms ? 'FLOAT(53)' : my ? 'DOUBLE' : 'DOUBLE PRECISION';
  if (ms && k === 'TIMESTAMP') return 'DATETIME2';
  if (!ms && !my && k === 'DATETIME') return 'TIMESTAMP';
  if (k === 'ENUM' && !my) return ms ? 'NVARCHAR(255)' : 'VARCHAR(255)';
  if (exact(k)) {
    const precision = range(f.precision ?? (k === 'PERCENTAGE' ? 5 : 18),1,ms ? 38 : my ? 65 : 1000);
    const scale = range(f.scale ?? 2,0,Math.min(precision,my ? 30 : precision));
    return (k === 'NUMERIC' ? k : 'DECIMAL') + '(' + precision + ', ' + scale + ')';
  }
  if (!(ms ? server : my ? mysql : portable).has(k)) fail(k + ' wird vom Ziel nicht unterstützt.');
  if (k === 'JSON_NATIVE') return 'JSON';
  if (isInteger(k)) return (k === 'INTEGER' ? 'INT' : k) + (f.unsigned ? ' UNSIGNED' : '');
  if (k === 'ENUM' || k === 'SET') {
    const values = f.enumValues ?? [];
    if (!values.length || values.length > (k === 'SET' ? 64 : 65535) || new Set(values).size !== values.length)
      fail('Eine eindeutige Werteliste ist erforderlich.');
    if (k === 'SET' && values.some(v => v.includes(','))) fail('SET-Werte dürfen keine Kommas enthalten.');
    return k + '(' + values.map(v => "'" + v.replaceAll('\\','\\\\').replaceAll("'", "''") + "'").join(', ') + ')';
  }
  if (['VARCHAR','CHAR','NCHAR','NVARCHAR','BINARY','VARBINARY','VECTOR'].includes(k) || (my && k === 'BIT')) {
    if (f.maxLength) return k + '(MAX)';
    const max = k === 'VECTOR' ? 1998 : k === 'BIT' ? 64 : ms ? (k.startsWith('N') ? 4000 : 8000)
      : my ? (k.startsWith('VAR') ? 65535 : 255) : 10485760;
    const size = f.length ?? (k === 'BIT' || k === 'BINARY' ? 1 : k === 'CHAR' || k === 'NCHAR' ? 2 : k === 'VECTOR' ? 1536 : 255);
    return k + '(' + range(size,1,max) + ')';
  }
  if (timePrecision(k,db) && f.timePrecision !== undefined) return k + '(' + range(f.timePrecision,0,my ? 6 : 7) + ')';
  if (k === 'FLOAT' && f.precision !== undefined) return 'FLOAT(' + range(f.precision,1,53) + ')';
  return k;
}
