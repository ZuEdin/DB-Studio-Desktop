
export type AppMode = 'DEMO' | 'REGISTERED';
export type StorageTarget = 'local' | 'server';

export interface ExternalTemplateProvider {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastSync?: number;
  status?: 'idle' | 'loading' | 'success' | 'error';
  error?: string;
  templatesCount?: number;
  description?: string;
  hasAuthToken?: boolean;
}

export interface CleanCodeConfig {
  /** Standardmäßig aktiviert: einheitliche Namenskonventionen (SQL snake_case, C# PascalCase, TS camelCase) */
  enabled: boolean;
  /** Neue Tabellen & Felder im Designer automatisch in snake_case normieren (Originaltext landet im UI-Label) */
  autoNormalizeOnCreate: boolean;
  /** Bei verbundenen Live-Datenbanken bestehende Original-Spaltennamen schützen */
  preserveLiveDbNames: boolean;
}

export interface PrivacyConfig {
  /** Blendet zuletzt geöffnete Projekte auf der Startseite aus (ideal für Mehrbenutzer-PCs & Schulen) */
  hideRecentProjectsOnStart: boolean;
  /** Löscht Sitzungs-Verlauf beim Schließen eines Projekts */
  clearSessionOnClose: boolean;
}

export interface McpConfig {
  /** Freigegebene Workspace-Verzeichnisse (kommagetrennt) für DBSTUDIO_MCP_ALLOWED_ROOTS */
  allowedRoots: string;
  /** Read-Only-Modus blockiert schreibende Agenten-Befehle (DBSTUDIO_MCP_READ_ONLY=true) */
  readOnly: boolean;
  /** CLI-Ausführungslimit in Millisekunden (DBSTUDIO_MCP_TIMEOUT_MS) */
  timeoutMs: number;
  /** Optionaler expliziter Pfad zur dbstudio-cli-Binary (leer = Auto-Erkennung) */
  cliPath: string;
}

export interface AppConfig {
  mode: AppMode;
  storage: StorageTarget;
  apiUrl: string;
  isConfigured: boolean;
  externalTemplateProviders?: ExternalTemplateProvider[];
  cleanCode?: CleanCodeConfig;
  privacy?: PrivacyConfig;
  mcp?: McpConfig;
}

export interface ConfigStore {
  config: AppConfig;
  updateConfig: (patch: Partial<AppConfig>) => void;
  resetConfig: () => void;
}
