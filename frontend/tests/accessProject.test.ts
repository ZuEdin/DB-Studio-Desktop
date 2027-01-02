import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AccessMdbParser } from '../features/access-migration/services/accessMdbParser';
import { beforeEach, expect, it, vi } from 'vitest';
import { backupBeforeChange } from '../services/backupBeforeChange';
import { getProjectById, saveProjectToStorage } from '../services/storageService';
import { useProjectStore } from '../stores/useProjectStore';
import { saveAccessProject } from '../features/access-migration/services/accessProject';
import type { Project } from '../types';

vi.mock('../services/backupBeforeChange', () => ({ backupBeforeChange: vi.fn() }));
vi.mock('../services/storageService', () => ({ getProjectById: vi.fn(), saveProjectToStorage: vi.fn(), rememberProjectVersion: vi.fn() }));
vi.mock('../services/sqlEngine', () => ({ syncTablesToSql: vi.fn() }));

const batch = () => ({
  tables: [{id:'members',name:'Members',fields:[],data:[{id:1}]}],
  relationships: [], forms: [], reports: [], queries: [],
});
const state = useProjectStore.getState;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(backupBeforeChange).mockResolvedValue(true);
  useProjectStore.setState({ ...useProjectStore.getInitialState(), projectId:'existing',projectName:'Test',
    tables:[{id:'old',name:'Old',fields:[]}] },true);
  vi.mocked(getProjectById).mockImplementation(async () => structuredClone(vi.mocked(saveProjectToStorage).mock.calls[0][0]));
});

it('backs up, adds once, rejects duplicates and undoes the entire import', async () => {
  await saveAccessProject(batch());
  expect(backupBeforeChange).toHaveBeenCalledBefore(vi.mocked(saveProjectToStorage));
  expect(state().tables.map(t=>t.name)).toEqual(['Old','Members']);
  await expect(saveAccessProject(batch())).rejects.toThrow(/vorhanden/);
  expect(saveProjectToStorage).toHaveBeenCalledOnce();
  state().undo();
  expect(state().tables.map(t=>t.name)).toEqual(['Old']);
});

it('leaves the live project unchanged on failed backup, write or verification', async () => {
  const before = state();
  vi.mocked(backupBeforeChange).mockResolvedValueOnce(false);
  await expect(saveAccessProject(batch())).rejects.toThrow(/Sicherung/);
  expect(saveProjectToStorage).not.toHaveBeenCalled();
  vi.mocked(saveProjectToStorage).mockRejectedValueOnce(new Error('disk full'));
  await expect(saveAccessProject(batch())).rejects.toThrow('disk full');
  vi.mocked(getProjectById).mockResolvedValueOnce(undefined);
  await expect(saveAccessProject(batch())).rejects.toThrow(/erneut/);
  expect(state()).toBe(before);
});

it('opens a new project only after saving and reading it back', async () => {
  const data = batch();
  const project = { id:'fresh', name:'New', data } as unknown as Project;
  await saveAccessProject(data,project);
  expect(state().projectId).toBe('fresh');
  expect(state().tables).toEqual(data.tables);
});

it.runIf(process.env.ACCESS_FIXTURES)('imports a real MDB into the existing project and verifies the stored copy', async () => {
  const folder = process.env.ACCESS_FIXTURES!;
  const source = readFileSync(join(folder,'Members.mdb'));
  const meta = await AccessMdbParser.parseAccessBuffer(Uint8Array.from(source).buffer, 'Members.mdb');
  const file = join(folder,'Combined.dbsp');
  vi.mocked(saveProjectToStorage).mockImplementation(async p => { writeFileSync(file, JSON.stringify(p)); });
  vi.mocked(getProjectById).mockImplementation(async () => JSON.parse(readFileSync(file,'utf8')));
  const counts = await saveAccessProject(AccessMdbParser.convertToDBSP(meta));
  expect(counts.Members10001).toEqual({written:10001, reopened:10001});
  expect(state().tables[0].name).toBe('Old');
  expect(state().tables).toHaveLength(8);
  await expect(saveAccessProject(AccessMdbParser.convertToDBSP(meta))).rejects.toThrow(/vorhanden/);
  expect(saveProjectToStorage).toHaveBeenCalledOnce();
  state().undo();
  expect(state().tables).toHaveLength(1);
});
