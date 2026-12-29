import type { MakeTableQuery, Query, Table, User } from '../../../types';

const normalize = (name: string) => name.trim().toLowerCase();
const system = (tables: Table[], name: string) =>
  tables.find(t => t.id === name || normalize(t.name) === name);

// Clean Code can normalize RoleId to role_id when the system tables are created.
function column(row: Record<string, unknown>, key: string) {
  const actual = Object.keys(row).find(k => k.replaceAll('_', '').toLowerCase() === key);
  return actual ? row[actual] : undefined;
}

export function projectRoles(tables: Table[]) {
  const roles = (system(tables, 'sys_roles')?.data ?? []).map(row => ({
    id: String(column(row, 'id') ?? '').trim(),
    name: String(column(row, 'name') ?? '').trim()
  }));
  return roles.filter(r => r.id && r.name && roles.filter(other =>
    other.id === r.id || normalize(other.name) === normalize(r.name)).length === 1);
}

export function canManageDefinition(tables: Table[], user: User | null, query?: MakeTableQuery) {
  const secured = query?.roleGrants !== undefined || system(tables, 'sys_roles') || system(tables, 'sys_permissions');
  if (!secured) return true;
  return !!user?.isAuthenticated && !user.deviceIdentityOnly && user.role === 'admin' &&
    (!user.isAdUser || !!user.roles?.some(role => ['admin', 'administrator'].includes(normalize(role))));
}

export function makeTableAccess(query: MakeTableQuery, tables: Table[], queries: Query[], user: User | null) {
  const manage = canManageDefinition(tables, user, query);
  if (manage) return { manage, execute: true, backups: true, restore: true };
  const denied = { manage, execute: false, backups: false, restore: false };
  if (!user?.isAuthenticated || user.deviceIdentityOnly || !Array.isArray(query.roleGrants)) return denied;
  const claims = new Set((user.roles?.length ? user.roles : [user.role]).map(normalize));
  const roles = projectRoles(tables);
  const permissions = system(tables, 'sys_permissions');
  const target = tables.find(t => t.id === query.targetId);
  const source = queries.find(q => q.id === query.sourceId);
  const sources: string[] = query.sourceType === 'table' ? [query.sourceId] :
    source && 'nodes' in source ? source.nodes.map(node => node.tableId || node.data?.tableId || node.id) : [];
  const overwrite = !!target && (query.mode === 'replace' || query.mode === 'recreate');
  for (const grant of query.roleGrants) {
    const role = roles.find(r => r.id === grant?.roleId && r.name === grant.roleName);
    if (!role || !claims.has(normalize(role.name)) || grant.execute !== true) continue;
    const allows = (kind: string, id: string, right: string, fallback: boolean) => {
      if (!permissions) return true;
      if (!permissions.data) return false;
      const rules = permissions.data.filter(row => String(column(row, 'roleid')) === role.id &&
        column(row, 'objecttype') === kind && column(row, 'objectid') === id);
      if (!rules.length) return fallback;
      return rules.every(row => [true, 1, '1'].includes(column(row, right) as boolean | number | string));
    };
    const canRead = (id: string) => {
      const table = tables.find(t => t.id === id);
      return table && allows('Table', id, 'canread', table.createdByQueryId === query.id) &&
        table.fields.every(f => allows('Field', f.id, 'canread', true));
    };
    if (!allows('Query', query.id, 'canread', true) || !sources.length || !sources.every(canRead)) continue;
    if (query.sourceType === 'query' && !allows('Query', query.sourceId, 'canread', false)) continue;
    const owned = target?.createdByQueryId === query.id;
    if (target && (!canRead(target.id) || !allows('Table', target.id, 'canwrite', owned) ||
      !target.fields.every(f => allows('Field', f.id, 'canwrite', true)))) continue;
    const destructive = grant.overwrite === true && (!target || allows('Table', target.id, 'candelete', owned));
    if (overwrite && !destructive) continue;
    denied.execute = true;
    if (grant.backups === true) {
      denied.backups = true;
      if (destructive) denied.restore = true;
    }
  }
  return denied;
}
