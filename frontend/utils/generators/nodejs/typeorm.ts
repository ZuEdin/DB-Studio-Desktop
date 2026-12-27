import { exact, isBinary, isInteger, isServer } from '../../../config/sqlTypes';
import { Table, Relationship, DbType, Field } from '../../../types/index';
import { toPascalCase } from '../common';

export const generateTypeOrmModels = (tables: Table[], relationships: Relationship[], dbType: DbType): string => {
  let output = `import { Entity, PrimaryColumn, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany, JoinColumn } from "typeorm";\n\n`;

  const mapType = (field: Field) => {
    const fType = (field.type || 'VARCHAR').toUpperCase();
    const sqlite = dbType === DbType.SQLite;
    const ms = isServer(dbType);
    if (isInteger(fType)) return {
      type: sqlite ? 'integer' : fType === 'INTEGER' ? 'int' : fType.toLowerCase(),
      ts: fType === 'BIGINT' ? 'string' : 'number',
    };
    if (exact(fType)) return { type: 'decimal', ts: 'string' };
    if (isBinary(fType)) return { type: ms ? 'varbinary' : 'blob', ts: 'Buffer' };
    switch(fType) {
        case 'REAL': case 'FLOAT': case 'DOUBLE':
            return { type: sqlite ? 'real' : ms ? 'float' : fType.toLowerCase(), ts: 'number' };
        case 'BOOLEAN': case 'BIT':
            return { type: ms ? 'bit' : 'boolean', ts: 'boolean' };
        case 'DATE': case 'DATETIME': case 'TIMESTAMP': case 'DATETIME2': case 'DATETIMEOFFSET':
            return { type: sqlite ? 'datetime' : ms && fType === 'TIMESTAMP' ? 'datetime2' : fType.toLowerCase(), ts: 'Date' };
        case 'JSON': case 'JSON_NATIVE':
            return { type: dbType === DbType.MySQL ? 'json' : 'simple-json', ts: 'unknown' };
        default:
            return { type: /TEXT$/.test(fType) ? 'text' : ms && fType === 'NVARCHAR' ? 'nvarchar' : 'varchar', ts: 'string' };
    }
  };

  tables.forEach(table => {
    output += `@Entity("${table.name}")\nexport class ${toPascalCase(table.name)} {\n`;
    
    table.fields.forEach(field => {
      const typeInfo = mapType(field);
      let options = `type: "${typeInfo.type}"`;
      if (exact(field.type)) options += `, precision: ${field.precision ?? (field.type === 'PERCENTAGE' ? 5 : 18)}, scale: ${field.scale ?? 2}`;
      if (field.unsigned && dbType === DbType.MySQL) options += ', unsigned: true';
      if (field.isPrimaryKey && field.isAutoIncrement) {
          output += `    @PrimaryGeneratedColumn({ ${options} })\n`;
      } else if (field.isPrimaryKey) {
          output += `    @PrimaryColumn({ ${options} })\n`;
      } else {
          output += `    @Column({ ${options}, nullable: ${!!field.allowNull} })\n`;
      }
      output += `    ${field.name}${field.allowNull ? '?' : '!'}: ${typeInfo.ts};\n\n`;
    });

    // Relationships To One
    const toOneRels = relationships.filter(r => r.fromTableId === table.id);
    toOneRels.forEach(rel => {
        const toTable = tables.find(t => t.id === rel.toTableId);
        if (toTable) {
            output += `    @ManyToOne(() => ${toPascalCase(toTable.name)}, ${toTable.name.toLowerCase()} => ${toTable.name.toLowerCase()}.${table.name.toLowerCase()}s)\n`;
            output += `    @JoinColumn({ name: "${table.fields.find(f => f.id === rel.fromFieldId)?.name}" })\n`;
            output += `    ${toTable.name.toLowerCase()}: ${toPascalCase(toTable.name)};\n\n`;
        }
    });

    // Relationships To Many
    const toManyRels = relationships.filter(r => r.toTableId === table.id);
    toManyRels.forEach(rel => {
        const fromTable = tables.find(t => t.id === rel.fromTableId);
        if (fromTable) {
            output += `    @OneToMany(() => ${toPascalCase(fromTable.name)}, ${fromTable.name.toLowerCase()} => ${fromTable.name.toLowerCase()}.${table.name.toLowerCase()})\n`;
            output += `    ${fromTable.name.toLowerCase()}s: ${toPascalCase(fromTable.name)}[];\n\n`;
        }
    });

    output += `}\n\n`;
  });

  return output;
};
