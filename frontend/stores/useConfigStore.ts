
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ConfigStore, AppConfig, ExternalTemplateProvider } from '../types';

export const DEFAULT_TEMPLATE_PROVIDERS: ExternalTemplateProvider[] = [
  {
    id: 'provider_community_hub',
    name: 'DBStudio Community Standards Hub',
    url: 'https://raw.githubusercontent.com/ZuEdin/dbstudio-templates/refs/heads/main/community-standard-templates/registry.json',
    enabled: true,
    description: 'Community-Vorlagen (Kaffeekasse, Geräteverleih, Kursbuchung, Agile Sprint, CMS, IoT, Spenden)'
  },
  {
    id: 'provider_enterprise_schemes',
    name: 'Enterprise Industry Standards Hub',
    url: 'https://raw.githubusercontent.com/ZuEdin/dbstudio-templates/refs/heads/main/enterprise-standard-templates/registry.json',
    enabled: true,
    description: 'Enterprise-Vorlagen (CRM Pipeline, Projektmanagement, IT-Helpdesk, Fuhrpark, HR, Warenwirtschaft)'
  }
];

export const DEFAULT_CLEAN_CODE_CONFIG = {
  enabled: true,
  autoNormalizeOnCreate: true,
  preserveLiveDbNames: true,
};

export const DEFAULT_PRIVACY_CONFIG = {
  hideRecentProjectsOnStart: false,
  clearSessionOnClose: false,
};

export const DEFAULT_MCP_CONFIG = {
  allowedRoots: '',
  readOnly: true,
  timeoutMs: 60000,
  cliPath: '',
};

/**
 * Clears local session history (lastProjectId, pinned projects, lastView_* keys)
 * without touching any .dbsp project files on disk.
 */
export function clearLocalPrivacySession(): number {
  let removed = 0;
  try {
    const keysToRemove: string[] = ['lastProjectId', 'access_pinned_projects'];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('lastView_')) {
        keysToRemove.push(k);
      }
    }
    for (const key of keysToRemove) {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        removed += 1;
      }
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return removed;
}

const initialConfig: AppConfig = {
  mode: 'DEMO',
  storage: 'local',
  apiUrl: 'http://localhost:5000',
  isConfigured: false,
  externalTemplateProviders: DEFAULT_TEMPLATE_PROVIDERS,
  cleanCode: DEFAULT_CLEAN_CODE_CONFIG,
  privacy: DEFAULT_PRIVACY_CONFIG,
  mcp: DEFAULT_MCP_CONFIG,
};

export const useConfigStore = create<ConfigStore>()(
  persist(
    (set) => ({
      config: initialConfig,
      updateConfig: (patch) => set((state) => ({
        config: { 
          ...state.config, 
          ...patch, 
          isConfigured: true,
          externalTemplateProviders: patch.externalTemplateProviders || state.config.externalTemplateProviders || DEFAULT_TEMPLATE_PROVIDERS,
          cleanCode: patch.cleanCode
            ? { ...(state.config.cleanCode || DEFAULT_CLEAN_CODE_CONFIG), ...patch.cleanCode }
            : (state.config.cleanCode || DEFAULT_CLEAN_CODE_CONFIG),
          privacy: patch.privacy
            ? { ...(state.config.privacy || DEFAULT_PRIVACY_CONFIG), ...patch.privacy }
            : (state.config.privacy || DEFAULT_PRIVACY_CONFIG),
          mcp: patch.mcp
            ? { ...(state.config.mcp || DEFAULT_MCP_CONFIG), ...patch.mcp }
            : (state.config.mcp || DEFAULT_MCP_CONFIG),
        }
      })),
      resetConfig: () => set({ config: initialConfig })
    }),
    {
      name: 'db-studio-config'
    }
  )
);

export function getApiUrl(path: string): string {
  const config = useConfigStore.getState().config;
  let baseUrl = (config.apiUrl || '').trim();

  const cleanPath = path.startsWith('/') ? path : '/' + path;
  const envBase = ((import.meta as any).env?.BASE_URL || '/').replace(/\/$/, '');
  const relativeFallback = envBase ? `${envBase}${cleanPath}` : cleanPath;

  // If not explicitly configured as SELF_HOST, or if using default http://localhost:5000,
  // use relative path (respecting subfolder base if deployed under a subfolder)
  if ((config.mode as string) !== 'SELF_HOST' || !baseUrl || baseUrl === 'http://localhost:5000' || baseUrl === 'http://localhost:5000/') {
    const isTauriProd =
      typeof window !== 'undefined' &&
      '__TAURI_INTERNALS__' in window &&
      window.location.port !== '5173';
    if (isTauriProd) {
      return `http://localhost:3000${cleanPath}`;
    }
    return relativeFallback;
  }

  // If baseUrl is a relative path (e.g. /dbstudio or /subfolder/api)
  if (baseUrl.startsWith('/')) {
    const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    if (cleanBase.endsWith('/api') && cleanPath.startsWith('/api/')) {
      return `${cleanBase}${cleanPath.slice(4)}`;
    }
    return `${cleanBase}${cleanPath}`;
  }

  if (!/^https?:\/\//i.test(baseUrl)) {
    baseUrl = `http://${baseUrl}`;
  }
  const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  
  if (cleanBase.endsWith('/api') && cleanPath.startsWith('/api/')) {
    return `${cleanBase}${cleanPath.slice(4)}`;
  }
  return `${cleanBase}${cleanPath}`;
}

