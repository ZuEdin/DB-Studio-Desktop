import { invoke } from '@tauri-apps/api/core';

/**
 * Prüft, ob die App innerhalb der Tauri-Desktop-Runtime läuft.
 */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Typisierter Wrapper für Tauri-IPC-Aufrufe (`invoke`).
 */
export async function invokeIpc<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

/**
 * Zuordnung von `server.ts` REST-Endpunkten zu nativen Tauri-IPC-Commands.
 * Endpunkte, die hier eingetragen sind, werden in Tauri direkt über Rust-IPC
 * statt über HTTP (`/api/...`) aufgelöst.
 */
const IPC_ROUTE_MAP: Record<string, string> = {
  '/api/health': 'health_check',
};

/**
 * Einheitliche API-Schnittstelle für das Frontend:
 * - In Tauri: Nutzt registrierte `#[tauri::command]` IPC-Handler direkt,
 *   fällt für noch nicht migrierte `server.ts`-Routen auf HTTP (`fetch`) zurück.
 * - Im Browser: Nutzt regulär `fetch` gegen `server.ts`.
 */
export async function apiRequest<T = unknown>(
  endpoint: string,
  options?: RequestInit & { ipcArgs?: Record<string, unknown> }
): Promise<T> {
  const ipcCommand = IPC_ROUTE_MAP[endpoint];
  if (isTauriRuntime() && ipcCommand) {
    return invokeIpc<T>(ipcCommand, options?.ipcArgs);
  }

  const baseUrl =
    isTauriRuntime() && !endpoint.startsWith('http')
      ? (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000')
      : '';

  const response = await fetch(`${baseUrl}${endpoint}`, options);
  if (!response.ok) {
    throw new Error(`API Fehler (${response.status}): ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}
