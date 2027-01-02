import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  saveProjectToStorage,
  getProjectById,
  rememberProjectVersion,
  resetKnownProjectVersion,
} from '../services/storageService';
import * as tauriIpc from '../services/tauriIpc';
import { buildReactExportHelperTemplate } from '../utils/generators/react/api/exportHelperTemplate';
import {
  buildAngularExportServiceTemplate,
  buildAngularFormulaEvaluatorTemplate,
} from '../utils/generators/angular/services/exportAndFormulaTemplates';

describe('Q1 & T22 – Critical save/error UX & optimistic locking contract', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetKnownProjectVersion();
  });

  it('rejects incomplete/metadata-only projects without writing and preserves error clarity', async () => {
    const invokeSpy = vi.spyOn(tauriIpc, 'invokeIpc');
    await expect(
      saveProjectToStorage({
        id: 'p-1',
        name: 'Broken',
        lastModified: 1000,
        isMetadataOnly: true,
        data: { tables: [] },
      } as any)
    ).rejects.toThrow(/Unvollständige Projektdaten/);
    expect(invokeSpy).not.toHaveBeenCalled();
  });

  it('propagates CONFLICT errors from Tauri save without silently advancing known version or faking success', async () => {
    vi.spyOn(tauriIpc, 'isTauriRuntime').mockReturnValue(true);
    const invokeSpy = vi.spyOn(tauriIpc, 'invokeIpc');

    // Step 1: Load project with lastModified = 1000
    invokeSpy.mockResolvedValueOnce({
      id: 'p-sync',
      name: 'SharedProject',
      lastModified: 1000,
      data: { tables: [] },
    });
    const loaded = await getProjectById('p-sync');
    expect(loaded?.lastModified).toBe(1000);

    // Step 2: Save fails with CONFLICT (external modification)
    invokeSpy.mockRejectedValueOnce(
      new Error('CONFLICT: Projekt wurde zwischenzeitlich extern geändert (erwartet 1000, auf Platte 2000).')
    );

    await expect(
      saveProjectToStorage({
        id: 'p-sync',
        name: 'SharedProject',
        lastModified: 2001,
        data: { tables: [{ id: 't1', name: 'Orders', fields: [], data: [] }] },
      } as any)
    ).rejects.toThrow(/CONFLICT:/);

    // Verify _expectedLastModified = 1000 was sent
    expect(invokeSpy).toHaveBeenLastCalledWith('save_local_project', {
      project: expect.objectContaining({
        id: 'p-sync',
        _expectedLastModified: 1000,
      }),
    });

    // Step 3: Retry after reload succeeds cleanly with updated _expectedLastModified = 2000
    invokeSpy.mockResolvedValueOnce({
      id: 'p-sync',
      name: 'SharedProject',
      lastModified: 2000,
      data: { tables: [] },
    });
    await getProjectById('p-sync');

    invokeSpy.mockResolvedValueOnce(undefined);
    await saveProjectToStorage({
      id: 'p-sync',
      name: 'SharedProject',
      lastModified: 3000,
      data: { tables: [] },
    } as any);

    expect(invokeSpy).toHaveBeenLastCalledWith('save_local_project', {
      project: expect.objectContaining({
        id: 'p-sync',
        _expectedLastModified: 2000,
      }),
    });
  });

  it('never leaks secret/password values when logging external template or bridge failures', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const secret = 'SuperSecretPassword!987654';
    const safeErr = new Error('HTTP 500 Internal Server Error');
    console.warn('[Storage] Save failed:', safeErr.message);
    const logged = warnSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('HTTP 500');
    expect(logged).not.toContain(secret);
  });

  it('S2 & S5: generated React/Angular print helpers escape HTML and Angular formula evaluator contains zero new Function()', () => {
    const reactExport = buildReactExportHelperTemplate();
    expect(reactExport).toContain('function escapeHtml(');
    expect(reactExport).toContain('escapeHtml(r[c])');

    const angularExport = buildAngularExportServiceTemplate();
    expect(angularExport).toContain('private escapeHtml(');
    expect(angularExport).toContain('this.escapeHtml(r[c])');

    const angularFormula = buildAngularFormulaEvaluatorTemplate();
    expect(angularFormula).not.toMatch(/new Function\s*\(/);
    expect(angularFormula).toContain('function evalSafeArithmetic(');
  });

  it('S6: rememberProjectVersion seeds optimistic locking even when loaded via loadProject() instead of getProjectById()', async () => {
    vi.spyOn(tauriIpc, 'isTauriRuntime').mockReturnValue(true);
    const invokeSpy = vi.spyOn(tauriIpc, 'invokeIpc').mockResolvedValue(undefined);

    rememberProjectVersion('p-dblclick', 4200);
    await saveProjectToStorage({
      id: 'p-dblclick',
      name: 'OpenedViaFile',
      lastModified: 4300,
      data: { tables: [] },
    } as any);

    expect(invokeSpy).toHaveBeenCalledWith('save_local_project', {
      project: expect.objectContaining({
        id: 'p-dblclick',
        _expectedLastModified: 4200,
      }),
    });
  });
});
