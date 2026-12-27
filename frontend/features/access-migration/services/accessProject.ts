import type { Project } from '../../../types';
import { backupBeforeChange } from '../../../services/backupBeforeChange';
import { saveProjectToStorage, getProjectById } from '../../../services/storageService';
import { syncTablesToSql } from '../../../services/sqlEngine';
import { projectSnapshot, useProjectStore } from '../../../stores/useProjectStore';
import type { convertAccessMetadataToDBSP } from './accessDbspConverter';

type Batch = ReturnType<typeof convertAccessMetadataToDBSP>;

export async function saveAccessProject(batch: Batch, fresh?: Project) {
  const before = useProjectStore.getState();
  const project = fresh ?? projectSnapshot(before);
  if (!fresh) {
    const names = new Set(before.tables.map(t => t.name.toLowerCase()));
    for (const table of batch.tables) {
      if (names.has(table.name.toLowerCase())) {
        throw new Error(`Bereits im Projekt vorhanden: ${table.name}. Import abgebrochen.`);
      }
    }
    for (const key of ['tables','queries','forms','reports','relationships'] as const) {
      const existing = project.data[key] ?? [];
      const ids = new Set(existing.map(item => item.id));
      for (const item of batch[key]) {
        if (ids.has(item.id)) throw new Error(`Doppelte Objekt-ID in ${key}. Import abgebrochen.`);
        ids.add(item.id);
      }
      Object.assign(project.data, { [key]: [...existing, ...batch[key]] });
    }
    if (!await backupBeforeChange('vor_accdb_import')) throw new Error('Sicherung fehlgeschlagen. Import abgebrochen.');
  }
  if (before !== useProjectStore.getState()) throw new Error('Projekt wurde während des Imports geändert.');
  await saveProjectToStorage(project);
  const reopened = await getProjectById(project.id);
  if (!reopened || reopened.id !== project.id) throw new Error('Projekt konnte nicht erneut geöffnet werden.');
  const saved = new Map(reopened.data.tables.map(t => [t.id,t]));
  for (const table of batch.tables) {
    const rows = saved.get(table.id)?.data;
    if (!rows || rows.length !== table.data?.length) {
      throw new Error(`${table.name}: Soll ${table.data?.length}, erneut gelesen ${rows?.length ?? 'unbekannt'}.`);
    }
    for (let i=0; i<rows.length; i++) {
      for (const field of table.fields) {
        const a = rows[i][field.name], b = table.data[i][field.name];
        if (a !== b && (typeof b !== 'object' || JSON.stringify(a) !== JSON.stringify(b))) {
          throw new Error(`${table.name}.${field.name}: Abweichung nach Speichern in Zeile ${i+1}.`);
        }
      }
    }
  }
  if (before !== useProjectStore.getState()) throw new Error('Projekt zwischenzeitlich geändert. Gespeicherte Datei prüfen.');
  if (fresh) {
    before.loadProject(reopened);
  } else {
    // All imported objects form one undo step. Never mutate the live state on write failure.
    before.executeAction(draft => {
      draft.tables.push(...batch.tables);
      draft.relationships.push(...batch.relationships);
      draft.queries.push(...batch.queries);
      draft.forms.push(...batch.forms);
      draft.reports.push(...batch.reports);
    });
    void syncTablesToSql(useProjectStore.getState().tables);
  }
  return Object.fromEntries(batch.tables.map(t => [t.name, {
    written: t.data!.length, reopened: saved.get(t.id)!.data!.length,
  }]));
}
