import { useProjectStore } from '../stores/useProjectStore';
import { useUIStore } from '../stores/useUIStore';
import { createAutoPreActionBackup } from './localOpsService';
import { isTauriRuntime } from './tauriIpc';

let pending = false;

// Only apply the pending change to the exact state that was backed up.
export async function backupBeforeChange(reason: string): Promise<boolean> {
  const snapshot = useProjectStore.getState();
  if (!isTauriRuntime() || !snapshot.projectId) return true;
  const toast = useUIStore.getState().addToast;
  if (pending) {
    toast('Eine Sicherung läuft bereits. Bitte erneut versuchen.', 'warning');
    return false;
  }
  pending = true;
  try {
    const result = await createAutoPreActionBackup(snapshot, reason);
    if (!result?.success) throw new Error('Keine Sicherung erstellt.');
    if (snapshot !== useProjectStore.getState()) {
      toast('Projekt während der Sicherung geändert. Bitte erneut versuchen.', 'warning');
      return false;
    }
    return true;
  } catch (error) {
    toast(`Aktion abgebrochen. Sicherung fehlgeschlagen: ${String(error)}`, 'error');
    return false;
  } finally {
    pending = false;
  }
}
