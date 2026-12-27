import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TypeOptions } from '../features/tables/components/TypeOptions';
import { generateTypeOrmModels } from '../utils/generators/nodejs/typeorm';
import { expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import initSqlJs from 'sql.js';
import { DbType, type BackendConfig, type Field, type Table } from '../types';
import { DATA_TYPES } from '../config/dataTypes';
import { sqlType, typeGroups, typeWarnings } from '../config/sqlTypes';
import { readSqlType } from '../config/readSqlType';
import { parseSqlDdl } from '../features/tools/schema-import/schemaParserHelper';
import { generateDatabaseScripts } from '../utils/generators/databaseGenerator';
import { computeSchemaDiff } from '../features/schema-diff/schemaDiffService';
import { calculateMigration } from '../services/migrationService';
import { resolveType } from '../utils/generators/common';
import { SqliteWasmEngine } from '../services/sqliteWasmEngine';

const field = (type:Field['type'], extras:Partial<Field> = {}):Field => ({
  type, name:'v', id:'v', ...extras,
});
const model = (...fields: Field[]):Table => ({id:'t', name:'Samples', fields});
const generate = (table:Table,dbType:DbType) => generateDatabaseScripts([table],[],
  {dbType,projectName:'Types'} as BackendConfig).find(f=>f.name.endsWith('.sql'))!.content;

it.each([DbType.MySQL,DbType.SQL,DbType.SQLite])('generates every selectable %s type',db => {
  const keys = Object.values(typeGroups(db)).flat();
  expect(new Set(keys).size).toBe(keys.length);
  const fields = keys.map(type => {
    const f = field(type, { name:'col_'+type, id:type, enumValues:["A","O'Neil"] });
    expect(DATA_TYPES[type]).toBeDefined();
    expect(resolveType(f,'sql',db)).toBe(sqlType(f,db));
    expect(resolveType(f,'csharp',db)).toBeTruthy();
    return f;
  });
  const sql = generate(model(...fields),db);
  expect(sql).not.toContain('undefined');
  if (process.env.TYPE_OUTPUT) {
    const supported = fields.filter(f => !['VECTOR','JSON_NATIVE'].includes(f.type));
    writeFileSync(join(process.env.TYPE_OUTPUT,db+'.sql'),generate(model(...supported),db));
  }
});

it('preserves MySQL types and quoted labels through SQL export and import', () => {
  const table = model(field('BIGINT',{isPrimaryKey:true,isAutoIncrement:true,unsigned:true}),
    field('DECIMAL',{name:'amount',precision:25,scale:0}), field('JSON',{name:'payload'}),
    field('DOUBLE',{name:'reading'}), field('SET',{name:'flags',enumValues:['One',"O'Neil"]}));
  const sql = generate(table,DbType.MySQL);
  expect(sql).toContain('BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY');
  expect(sql).toContain('DECIMAL(25, 0)');
  const parsed = parseSqlDdl(sql)[0];
  expect(parsed.fields.map(f=>f.type)).toEqual(['BIGINT','DECIMAL','JSON','DOUBLE','SET']);
  expect(parsed.fields[0]).toMatchObject({unsigned:true,isAutoIncrement:true});
  expect(parsed.fields[1]).toMatchObject({precision:25,scale:0});
  expect(parsed.fields[4].enumValues).toEqual(['One',"O'Neil"]);
});

it('distinguishes SQL Server versioning, Unicode, precision and identity', () => {
  const table = model(field('BIGINT',{isPrimaryKey:true,isAutoIncrement:true}),
    field('NVARCHAR',{name:'label',maxLength:true}),field('ROWVERSION',{name:'rv'}),
    field('DATETIMEOFFSET',{name:'when',timePrecision:0}),field('UUID',{name:'guid'}));
  table.data = [{v:'9007199254740993',label:'Text'}];
  const sql = generate(table,DbType.SQL);
  expect(sql).toContain('BIGINT IDENTITY(1,1) PRIMARY KEY');
  expect(sql).toContain('NVARCHAR(MAX)');
  expect(sql).toContain('UNIQUEIDENTIFIER');
  expect(sql).toContain('DATETIMEOFFSET(0)');
  expect(sql).toContain('[rv] ROWVERSION');
  expect(sql.split('INSERT INTO')[1]).not.toContain('[rv]');
  expect(readSqlType('timestamp','SQL').type).toBe('ROWVERSION');
  expect(sqlType({type:'TIMESTAMP'},'SQL')).toBe('DATETIME2');
  expect(sqlType({type:'TIMESTAMP'},'MySQL')).toBe('TIMESTAMP');
  expect(parseSqlDdl(sql)[0].fields[1]).toMatchObject({type:'NVARCHAR',maxLength:true});
});

it('rejects unsupported, invalid or lossy declarations', () => {
  expect(() => sqlType({type:'NVARCHAR',length:4001},'SQL')).toThrow();
  expect(() => sqlType({type:'DECIMAL',precision:5,scale:6},'MySQL')).toThrow();
  expect(() => readSqlType('unrecognized')).toThrow();
  expect(() => sqlType({type:'VARCHAR'},'SQLite',true)).toThrow();
  expect(() => sqlType({type:'ANY'},'SQLite')).toThrow();
  expect(typeWarnings([model(field('BIGINT',{unsigned:true}))],'SQL')).toEqual([expect.stringMatching(/UNSIGNED/)]);
});

it('detects scale-only changes in both migration paths', () => {
  const before = model(field('DECIMAL',{scale:2})), after = model(field('DECIMAL',{scale:0}));
  expect(computeSchemaDiff([after],[before],DbType.MySQL).migrations.sqlUp).toContain('DECIMAL(18, 0)');
  expect(calculateMigration([after],[before],DbType.SQL).up).toContain('DECIMAL(18, 0)');
});

it('runs STRICT DDL and preserves SQLite blobs and text in ANY', async () => {
  const SQL = await initSqlJs();
  const t = model(field('INTEGER',{isPrimaryKey:true,isAutoIncrement:true}),field('BLOB',{name:'bytes'}),field('ANY',{name:'code'}));
  t.sqliteStrict = true;
  const sql = generate(t,DbType.SQLite);
  const db = new SQL.Database();
  try {
    db.run(sql);
    expect(() => db.run("INSERT INTO Samples(bytes) VALUES ('bad')")).toThrow();
    expect(parseSqlDdl(sql)[0].sqliteStrict).toBe(true);
  } finally { db.close(); }
  t.data = [{v:1,bytes:[0,128,255],code:'0007'}];
  const scriptDb = new SQL.Database();
  try {
    scriptDb.run(generate(t,DbType.SQLite));
    expect(scriptDb.exec('SELECT hex(bytes), code FROM Samples')[0].values).toEqual([['0080FF','0007']]);
  } finally { scriptDb.close(); }
  const copy = new SQL.Database(await SqliteWasmEngine.buildProjectExport([t]));
  try {
    expect(copy.exec('SELECT hex(bytes), code FROM Samples')[0].values).toEqual([['0080FF','0007']]);
  } finally { copy.close(); }
});

it('offers only the selected dialect and keeps incompatible existing fields visible', () => {
  const menu = (db:string, strict=false, current='INTEGER') =>
    renderToStaticMarkup(createElement(TypeOptions,{db,strict,current}));
  expect(menu('SQL')).toContain('value="NVARCHAR"');
  expect(menu('MySQL')).not.toContain('value="ROWVERSION"');
  expect(menu('MySQL')).toContain('value="SET"');
  expect(menu('SQLite',true).match(/<option /g)).toHaveLength(6);
  expect(menu('SQLite',true,'VARCHAR')).toContain('VARCHAR · prüfen');
  expect(readSqlType('custom_int','SQLite').type).toBe('INTEGER');
});

it('keeps large IDs and decimal values exact in scripts and Node models', () => {
  const t = model(field('BIGINT'),field('DECIMAL',{name:'amount',precision:22,scale:0}));
  t.data = [{v:'9007199254740993',amount:'1234567890123456789012'}];
  expect(generate(t,DbType.MySQL)).toContain('9007199254740993, 1234567890123456789012');
  const code = generateTypeOrmModels([t],[],DbType.MySQL);
  expect(code).toContain('v!: string');
  expect(code).toContain('precision: 22, scale: 0');
});
