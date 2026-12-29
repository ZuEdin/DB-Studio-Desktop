import { expect, it, vi } from 'vitest';
import type { MakeTableQuery, Table, User } from '../types';
import { makeTableAccess, projectRoles } from '../features/queries/utils/makeTableAccess';
import { planMakeTable } from '../features/queries/utils/makeTable';
import { useProjectStore } from '../stores/useProjectStore';

const user: User = { id: 'm', name: 'Test', email: '', role: 'manager', roles: ['MANAGER'], isAuthenticated: true };
const admin: User = { ...user, role: 'admin', roles: ['ADMIN'] };
const roles: Table = { id: 'sys_roles', name: 'sys_roles', fields: [], data: [{ Id: 2, Name: 'Manager' }] };
const source: Table = { id: 's', name: 'Quelle', fields: [{ id: 'x', name: 'X', type: 'INTEGER' }], data: [{ X: 2 }] };
const target: Table = { ...source, id: 't', name: 'Ziel', data: [{ X: 1 }] };
const grant = { roleId: '2', roleName: 'Manager', execute: true, overwrite: false, backups: false };
const q: MakeTableQuery = {
  id: 'q', type: 'MAKE_TABLE', name: 'Archiv', sourceId: 's', sourceType: 'table',
  targetId: 't', targetName: 'Ziel', mode: 'append', roleGrants: [grant],
  projection: [{ name: 'X', type: 'INTEGER', primary: false }]
};
const tables = [roles, source, target];
const check = (actor: User | null, definition = q, data = tables) =>
  makeTableAccess(definition, data, [definition], actor);

it('preserves local projects without roles and denies orphaned grants', () => {
  expect(check(null, { ...q, roleGrants: undefined }, [source]).manage).toBe(true);
  expect(check(user, { ...q, roleGrants: undefined }).execute).toBe(false);
  expect(check(user, q, [source]).execute).toBe(false);
  expect(check(null).execute).toBe(false);
  expect(check({ ...user, isAuthenticated: false }).execute).toBe(false);
  expect(check({ ...admin, deviceIdentityOnly: true }).manage).toBe(false);
  expect(check({ ...admin, isAdUser: true, roles: ['NotAdmin'] }).manage).toBe(false);
  expect(check(admin).manage).toBe(true);
});

it('requires explicit grants for destructive changes and restoring backups', () => {
  expect(check(user)).toEqual({ execute: true, manage: false, backups: false, restore: false });
  const backupOnly = { ...q, roleGrants: [{ ...grant, backups: true }] };
  expect(check(user, backupOnly)).toMatchObject({ backups: true, restore: false });
  for (const mode of ['replace', 'recreate'] as const) {
    expect(check(user, { ...q, mode }).execute).toBe(false);
    expect(check(user, { ...q, mode }, [source, roles]).execute).toBe(true);
    expect(check(user, { ...q, mode, roleGrants: [{ ...grant, overwrite: true, backups: true }] }))
      .toEqual({ execute: true, manage: false, backups: true, restore: true });
  }
});

it('recognizes normalized role columns and rejects ambiguous, removed and renamed roles', () => {
  expect(projectRoles([{ ...roles, data: [{ id: 2, name: 'Manager' }] }])).toEqual([{ id: '2', name: 'Manager' }]);
  expect(check(user, q, [{ ...roles, data: [{ Id: 2, Name: 'Sales' }] }, source]).execute).toBe(false);
  expect(check(user, q, [{ ...roles, data: [{ Id: 2, Name: 'Manager' }, { Id: 3, Name: 'MANAGER' }] }, source]).execute).toBe(false);
});

it('respects table, field and query restrictions in the permission matrix', () => {
  const rule = { role_id: 2, object_type: 'Table', object_id: 's', can_read: true };
  const dest = { ...rule, object_id: 't', can_write: true, can_delete: false };
  const perms: Table = { id: 'sys_permissions', name: 'sys_permissions', fields: [], data: [rule, dest] };
  expect(check(user, q, [...tables, perms]).execute).toBe(true);
  expect(check(user, { ...q, mode: 'replace', roleGrants: [{ ...grant, overwrite: true }] }, [...tables, perms]).execute).toBe(false);
  for (const [object_type, object_id] of [['Field','x'], ['Table','s'], ['Query','q']]) {
    const data = [rule, dest, { ...rule, object_type, object_id, can_read: false }];
    expect(check(user, q, [...tables, { ...perms, data }]).execute).toBe(false);
  }
});

it('blocks unauthorized previews before reading data and retains ownership checks for admins', () => {
  const state = { ...useProjectStore.getInitialState(), queries: [q], tables };
  const execute = vi.fn();
  expect(() => planMakeTable(q, state, execute, {}, null)).toThrow(/Berechtigung/);
  expect(execute).not.toHaveBeenCalled();
  expect(planMakeTable(q, state, execute, {}, user).next.data).toHaveLength(2);
  expect(() => planMakeTable({ ...q, mode: 'recreate' }, state, execute, {}, admin)).toThrow(/Nur die Abfrage/);
});
