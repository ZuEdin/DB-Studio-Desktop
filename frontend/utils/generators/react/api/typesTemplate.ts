import { Table, Query, SelectQuery } from '../../../../types/index';
import { toCamelCase, toPascalCase, isNullable, resolveType } from '../../common';

export function buildReactTypesTemplate(tables: Table[], queries: Query[]): string {
  let typesContent = `export interface NavigationItem {
  id: string;
  title?: string;
  label?: string;
  icon?: string;
  type?: string;
  route?: string;
  path?: string;
  targetType?: string;
  targetId?: string;
  requiredRoles?: string[];
  roles?: string[];
  children?: NavigationItem[];
  badgeCountQuery?: string;
  translations?: Record<string, string>;
}\n\n`;
  
  // Table Interfaces
  tables.forEach(table => {
    const safeName = toPascalCase(table.name);
    const props = table.fields.map(f => `  ${toCamelCase(f.name)}${isNullable(f) ? '?' : ''}: ${resolveType(f, 'typescript')};`);
    typesContent += `export interface ${safeName} {\n${props.join('\n')}\n}\n\n`;
  });

  // Query Interfaces
  queries.filter(q => q.type === 'SELECT').forEach(q => {
      const query = q as SelectQuery;
      const safeName = toPascalCase(q.name);
      const usedNames = new Set<string>(); // Track used property names to prevent duplicates
      
      const props = query.columns.filter(c => c.show !== false).map(c => {
          let type = 'string';
          const table = tables.find(t => t.id === c.tableId);
          const field = table?.fields.find(f => f.id === c.fieldId);
          if (field) {
              type = resolveType(field, 'typescript');
          }
          if (c.aggregate === 'COUNT') type = 'number';
          
          // Naming Logic: Alias -> FieldName -> FieldName + TableName -> FieldName + Counter
          let rawName = c.alias && c.alias.trim() !== '' ? c.alias : c.fieldName;
          let propName = toCamelCase(rawName);

          if (usedNames.has(propName)) {
              // Collision detected! Try appending TableName
              const tableSuffix = toPascalCase(c.tableName);
              propName = toCamelCase(`${rawName}${tableSuffix}`);
          }

          // If still collision, append number
          let counter = 2;
          const originalPropName = propName;
          while (usedNames.has(propName)) {
              propName = `${originalPropName}${counter}`;
              counter++;
          }

          usedNames.add(propName);
          return `  ${propName}?: ${type};`;
      });
      
      typesContent += `export interface ${safeName} {\n${props.join('\n')}\n}\n\n`;
  });

  return typesContent;
}
