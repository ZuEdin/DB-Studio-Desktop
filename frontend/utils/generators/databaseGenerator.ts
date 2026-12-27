import { exact, isInteger, isBinary } from '../../config/sqlTypes';
import { columnDefinitions, tableSuffix } from './sqlColumns';

import { Table, Relationship, BackendConfig, VirtualFile, DbType, Query, SelectQuery } from '../../types/index';
import { quoteIdentifier, toPascalCase, sortTablesByDependencies, normalizeDbType } from './common';
import { generateSqlSelect } from '../sqlHelper';
import { generatePrismaSchema, generateDrizzleSchema, generateTypeOrmEntities } from './ormGenerator';

const mapPermissionObjectId = (row: any, tables: Table[], queries: Query[], isSql: boolean): any => {
    if (!row || typeof row !== 'object') return row;
    const newRow = { ...row };
    const key = Object.keys(newRow).find(k => k.toLowerCase() === 'objectid');
    if (!key) return row;

    const objectId = newRow[key];
    const objectTypeKey = Object.keys(newRow).find(k => k.toLowerCase() === 'objecttype');
    const objectType = objectTypeKey ? String(newRow[objectTypeKey]).toLowerCase() : '';

    if (objectType === 'table') {
        const matchedTable = tables.find(t => t.id === objectId);
        if (matchedTable) {
            newRow[key] = isSql ? toPascalCase(matchedTable.name) : matchedTable.name;
        }
    } else if (objectType === 'query') {
        const matchedQuery = queries.find(q => q.id === objectId);
        if (matchedQuery) {
            newRow[key] = isSql ? toPascalCase(matchedQuery.name) : matchedQuery.name;
        }
    } else if (objectType === 'field') {
        let matchedFieldName = '';
        for (const t of tables) {
            const f = t.fields.find(field => field.id === objectId);
            if (f) {
                matchedFieldName = f.name;
                break;
            }
        }
        if (matchedFieldName) {
            newRow[key] = matchedFieldName;
        }
    }
    return newRow;
};

export const generateDatabaseScripts = (tables: Table[], rawRelationships: Relationship[], config: BackendConfig, queries: Query[] = []): VirtualFile[] => {
    const relationships = rawRelationships.filter((rel, index, self) =>
        index === self.findIndex((r) =>
          r.fromTableId === rel.fromTableId &&
          r.fromFieldId === rel.fromFieldId &&
          r.toTableId === rel.toTableId &&
          r.toFieldId === rel.toFieldId
        )
      );

    const root = `Backend/${config.projectName}/database`;
    const files: VirtualFile[] = [];

    // Clone tables to avoid mutation of frozen store array
    const processingTables = [...tables];

    // Inject Users table if Auth is requested AND it's missing (Fallback)
    if (config.authConfig?.useUserLogin) {
        if (!processingTables.some(t => t.name.toLowerCase() === 'users' || t.name.toLowerCase() === 'sys_users')) {
            processingTables.push({
                id: 'sys_users',
                name: 'Users',
                fields: [
                    { id: 'u1', name: 'Id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
                    { id: 'u2', name: 'Username', type: 'VARCHAR', length: 50, allowNull: false },
                    { id: 'u3', name: 'PasswordHash', type: 'VARCHAR', length: 255, allowNull: false },
                    { id: 'u4', name: 'Email', type: 'VARCHAR', length: 100, allowNull: true },
                    { id: 'u5', name: 'Role', type: 'VARCHAR', length: 20, defaultValue: 'User' }
                ]
            });
        }
    }

    const normalizedDb = normalizeDbType(config.dbType);

    if (normalizedDb === DbType.NoSQL) {
        const schema = processingTables.reduce((acc, t) => {
            acc[t.name] = {
                description: `Collection for ${t.name}`,
                fields: t.fields.map(f => ({
                    name: f.name,
                    type: f.type,
                    isPrimaryKey: f.isPrimaryKey,
                    required: !f.allowNull,
                    default: f.defaultValue
                }))
            };
            return acc;
        }, {} as Record<string, any>);

        // Add Data Seeding for NoSQL (Collections.json usually just structure, but we can add seed data file)
        const seedData = processingTables.reduce((acc, t) => {
            if (t.data && t.data.length > 0) {
                if (t.name.toLowerCase() === 'sys_permissions') {
                    acc[t.name] = t.data.map(row => mapPermissionObjectId(row, tables, queries || [], false));
                } else {
                    acc[t.name] = t.data;
                }
            }
            return acc;
        }, {} as Record<string, any[]>);

        files.push({ name: 'collections.json', path: `${root}/collections.json`, content: JSON.stringify(schema, null, 2), language: 'json' });
        
        if (Object.keys(seedData).length > 0) {
            files.push({ name: 'seed_data.json', path: `${root}/seed_data.json`, content: JSON.stringify(seedData, null, 2), language: 'json' });
        }

    } else {
        let sql = `-- Database Script for ${normalizedDb}\n-- Project: ${config.projectName}\n\n`;
        
        // 1. Tables
        processingTables.forEach(table => {
            const fields = columnDefinitions(table, normalizedDb).map(line => '  ' + line).join(',\n');
            if (normalizedDb === DbType.SQL) {
                sql += `IF OBJECT_ID(N'${quoteIdentifier(toPascalCase(table.name), normalizedDb)}', N'U') IS NULL\nBEGIN\nCREATE TABLE ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} (\n${fields}\n);\nEND\n\n`;
            } else {
                sql += `CREATE TABLE IF NOT EXISTS ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} (\n${fields}\n)${tableSuffix(table, normalizedDb)};\n\n`;
            }
        });

        // 2. Data Seeding (Insert Statements)
        sql += `-- Seed Data\n`;
        if (normalizedDb === DbType.SQLite) {
            sql += `PRAGMA foreign_keys = OFF;\n\n`;
        }

        const sortedProcessingTables = sortTablesByDependencies(processingTables, relationships);
        const insertVerb = normalizedDb === DbType.SQLite ? 'INSERT OR REPLACE INTO' : (normalizedDb === DbType.MySQL ? 'INSERT IGNORE INTO' : 'INSERT INTO');

        sortedProcessingTables.forEach(table => {
            if (table.data && table.data.length > 0) {
                const writable = table.fields.filter(f => f.type !== 'ROWVERSION' && !f.isCalculated);
                if (!writable.length) return;
                const hasIdentity = writable.some(f => f.isAutoIncrement);
                const columns = writable.map(f => quoteIdentifier(f.name, normalizedDb)).join(', ');

                if (normalizedDb === DbType.SQL && hasIdentity) {
                    sql += `SET IDENTITY_INSERT ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} ON;\n`;
                }

                const isPermissionsTable = table.name.toLowerCase() === 'sys_permissions';

                table.data.forEach(row => {
                    if (!row || typeof row !== 'object') return;
                    const mappedRow = isPermissionsTable ? mapPermissionObjectId(row, tables, queries || [], true) : row;
                    const values = writable.map(f => {
                        let val = mappedRow[f.name];
                        if (val === undefined) {
                            const matchedKey = Object.keys(mappedRow).find(k => k.toLowerCase() === f.name.toLowerCase());
                            if (matchedKey) {
                                val = mappedRow[matchedKey];
                            }
                        }
                        if (val === undefined || val === null) return 'NULL';
                        
                        if ((isBinary(f.type) || f.type === 'ANY') && (Array.isArray(val) || val instanceof Uint8Array)) {
                            const hex = Array.from(val as ArrayLike<number>, byte => {
                                if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new Error(f.name + ' · Ungültiger Bytewert.');
                                return byte.toString(16).padStart(2, '0');
                            }).join('');
                            return normalizedDb === DbType.SQL ? '0x' + hex : "X'" + hex + "'";
                        }
                        if ((isInteger(f.type) || exact(f.type) || ['FLOAT','DOUBLE','REAL','MONEY','SMALLMONEY'].includes(f.type))
                            && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(val))) {
                            return val;
                        }
                        if (f.type === 'BOOLEAN') {
                            if (normalizedDb === DbType.SQL || normalizedDb === DbType.MySQL) {
                                return (val === true || val === 'true' || val === 1 || val === '1') ? 1 : 0;
                            }
                            return (val === true || val === 'true' || val === 1 || val === '1') ? 'TRUE' : 'FALSE';
                        }
                        // Strings/Dates/Passwords
                        let strVal = (typeof val === 'object' ? JSON.stringify(val) : String(val)).replace(/'/g, "''");
                        if (normalizedDb === DbType.MySQL) strVal = strVal.replace(/\\/g, '\\\\');
                        if (f.name.toLowerCase().includes('password')) {
                             if (normalizedDb === DbType.MySQL) {
                                 return `SHA2('${strVal}', 256)`;
                             } else if (normalizedDb === DbType.SQL) {
                                 return `CONVERT(VARCHAR(64), HashBytes('SHA2_256', '${strVal}'), 2)`; 
                             }
                        }
                        const unicode = normalizedDb === DbType.SQL && ['NVARCHAR','NCHAR','NTEXT','JSON','JSON_NATIVE','XML'].includes(f.type);
                        return `${unicode ? 'N' : ''}'${strVal}'`;
                    }).join(', ');

                    sql += `${insertVerb} ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} (${columns}) VALUES (${values});\n`;
                });

                if (normalizedDb === DbType.SQL && hasIdentity) {
                    sql += `SET IDENTITY_INSERT ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} OFF;\n`;
                }
                sql += '\n';
            }
        });

        if (normalizedDb === DbType.SQLite) {
            sql += `PRAGMA foreign_keys = ON;\n\n`;
        }

        // 3. Foreign Keys
        sql += `-- Relationships\n`;
        if (normalizedDb !== DbType.SQLite) {
            relationships.forEach(rel => {
                const parent = processingTables.find(t => t.id === rel.fromTableId);
                const child = processingTables.find(t => t.id === rel.toTableId);
                const childField = child?.fields.find(f => f.id === rel.toFieldId);
                const parentField = parent?.fields.find(f => f.id === rel.fromFieldId);
                
                if (parent && child && childField && parentField) {
                    const constraintName = `FK_${child.name.replace(/\s/g, '_')}_${parent.name.replace(/\s/g, '_')}_${Math.floor(Math.random()*1000)}`;
                    let constraintSql = `ALTER TABLE ${quoteIdentifier(toPascalCase(child.name), normalizedDb)} ADD CONSTRAINT ${constraintName} FOREIGN KEY (${quoteIdentifier(childField.name, normalizedDb)}) REFERENCES ${quoteIdentifier(toPascalCase(parent.name), normalizedDb)}(${quoteIdentifier(parentField.name, normalizedDb)})`;
                    
                    if (rel.onDelete && rel.onDelete !== 'NO ACTION') {
                        constraintSql += ` ON DELETE ${rel.onDelete}`;
                    }
                    if (rel.onUpdate && rel.onUpdate !== 'NO ACTION') {
                        constraintSql += ` ON UPDATE ${rel.onUpdate}`;
                    }
                    
                    sql += `${constraintSql};\n`;
                }
            });
        }

        // 4. Indexes (Performance Optimization)
        sql += `\n-- Performance Indexes\n`;
        // Automatic indexes for foreign keys
        relationships.forEach(rel => {
            const child = processingTables.find(t => t.id === rel.toTableId);
            const childField = child?.fields.find(f => f.id === rel.toFieldId);
            if (child && childField) {
                const indexName = `IX_${child.name.replace(/\s/g, '_')}_${childField.name.replace(/\s/g, '_')}`;
                sql += `CREATE INDEX ${quoteIdentifier(indexName, normalizedDb)} ON ${quoteIdentifier(toPascalCase(child.name), normalizedDb)} (${quoteIdentifier(childField.name, normalizedDb)});\n`;
            }
        });

        // Specific indexes for club_id, user_id, conversation_id and ending with _id
        const specialFields = ['club_id', 'user_id', 'conversation_id', 'clubid', 'userid', 'conversationid'];
        processingTables.forEach(table => {
            table.fields.forEach(field => {
                const isSpecial = specialFields.includes(field.name.toLowerCase()) || field.name.toLowerCase().endsWith('_id');
                const alreadyIndexed = relationships.some(rel => rel.toTableId === table.id && rel.toFieldId === field.id);
                
                if ((field.isIndexed || isSpecial) && !alreadyIndexed && !field.isPrimaryKey) {
                    const indexName = `IX_${table.name.replace(/\s/g, '_')}_${field.name.replace(/\s/g, '_')}`;
                    sql += `CREATE INDEX ${quoteIdentifier(indexName, normalizedDb)} ON ${quoteIdentifier(toPascalCase(table.name), normalizedDb)} (${quoteIdentifier(field.name, normalizedDb)});\n`;
                }
            });
            
            // Performance Tip for High-Volume Data (e.g. Prayer Schedule)
            if (table.name.toLowerCase().includes('prayerschedule') || table.name.toLowerCase().includes('calendar')) {
                sql += `-- PERFORMANCE TIP: Table '${table.name}' might grow large. \n`;
                sql += `-- Consider using a monthly JSON blob for caching to reduce SELECT overhead for yearly views.\n`;
            }
        });
        
        // 5. Views (for Queries)
        sql += `\n-- Views\n`;
        queries.forEach(q => {
            if (q.type === 'SELECT') {
                const selectQ = q as SelectQuery;
                const selectSql = generateSqlSelect(selectQ.nodes, selectQ.columns, processingTables, relationships, normalizedDb, true, undefined, Boolean(selectQ.distinct), true, true);
                if (selectSql) {
                    // Simple wrapper to avoid SQL errors if view logic is complex, 
                    // but for standard SQL generation we output it.
                    sql += `CREATE VIEW ${quoteIdentifier(toPascalCase(q.name), normalizedDb)} AS\n${selectSql};\n\n`;
                }
            }
        });

        files.push({ name: 'schema.sql', path: `${root}/schema.sql`, content: sql, language: 'sql' });
        
        // 6. Extended ORM Exports (Prisma, Drizzle, TypeORM)
        try {
            // Prisma Schema
            const prismaCode = generatePrismaSchema(processingTables, relationships, config);
            files.push({ name: 'schema.prisma', path: `${root}/orm/prisma/schema.prisma`, content: prismaCode, language: 'prisma' });

            // Drizzle Schema
            const drizzleCode = generateDrizzleSchema(processingTables, relationships, config);
            files.push({ name: 'schema.ts', path: `${root}/orm/drizzle/schema.ts`, content: drizzleCode, language: 'typescript' });

            // TypeORM Entities
            const typeOrmFiles = generateTypeOrmEntities(processingTables, relationships, config);
            files.push(...typeOrmFiles);
        } catch (ormError) {
            console.error("Error generating ORM schemas:", ormError);
        }
    }

    return files;
};
