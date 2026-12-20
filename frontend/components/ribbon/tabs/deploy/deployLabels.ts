import { BackendConfig, DbType, FrontendFramework } from '../../../../types/index';

export const getDefaultPort = (framework: FrontendFramework): number => {
  switch (framework) {
    case 'angular':
    case 'angular-modern':
      return 4200;
    case 'vue':
      return 5173;
    case 'blazor':
    case 'mudblazor':
      return 5002;
    case 'maui':
      return 5003;
    case 'maui-native':
      return 5004;
    default:
      return 3000;
  }
};

export const getDbLabel = (type: DbType): string => {
  switch (type) {
    case 'SQL':
      return 'SQL Server';
    case 'MySQL':
      return 'MySQL';
    case 'SQLite':
      return 'SQLite';
    case 'PostgreSQL':
      return 'PostgreSQL';
    case 'NoSQL':
      return 'NoSQL (Mongo)';
    default:
      return type;
  }
};

export const getDbShortLabel = (type: DbType): string => {
  switch (type) {
    case 'SQL':
      return 'SQL Server';
    case 'MySQL':
      return 'MySQL';
    case 'SQLite':
      return 'SQLite';
    case 'PostgreSQL':
      return 'PostgreSQL';
    case 'NoSQL':
      return 'MongoDB';
    default:
      return String(type);
  }
};

export const getFrontendLabel = (fw: FrontendFramework): string => {
  switch (fw) {
    case 'react':
      return 'React';
    case 'vue':
      return 'Vue.js';
    case 'angular-modern':
      return 'Angular 19 (Standalone & Signals)';
    case 'angular':
      return 'Angular (Klassisch / NgModule)';
    case 'blazor':
      return 'Blazor (Bootstrap 5 WASM)';
    case 'mudblazor':
      return 'MudBlazor (Material Design WASM)';
    case 'maui':
      return '.NET MAUI (Blazor Hybrid)';
    case 'maui-native':
      return '.NET MAUI (XAML / Native)';
    case 'none':
      return 'Keins (Nur API)';
    default:
      return fw;
  }
};

export const getFrontendShortLabel = (fw: FrontendFramework): string => {
  switch (fw) {
    case 'react':
      return 'React';
    case 'vue':
      return 'Vue.js';
    case 'angular-modern':
      return 'Angular 19';
    case 'angular':
      return 'Angular';
    case 'blazor':
      return 'Blazor';
    case 'mudblazor':
      return 'MudBlazor';
    case 'maui':
      return '.NET MAUI';
    case 'maui-native':
      return 'MAUI Native';
    case 'none':
      return 'Nur API';
    default:
      return String(fw);
  }
};

export const getFrontendFullLabel = (fw: FrontendFramework, styling?: string): string => {
  const fwName = getFrontendLabel(fw);
  return `${fwName} (${styling || 'tailwind'})`;
};

export const getBackendLabel = (lang: string): string => {
  switch (lang) {
    case 'dotnet':
      return '.NET API';
    case 'nodejs':
      return 'Node.js';
    case 'python':
      return 'Python';
    case 'php':
      return 'PHP';
    case 'laravel':
      return 'Laravel';
    case 'electron':
      return 'Electron';
    case 'tauri':
      return 'Tauri (Rust)';
    default:
      return lang;
  }
};

export const getBackendShortLabel = (lang: string, version?: string): string => {
  switch (lang) {
    case 'dotnet':
      return `.NET ${version || '9.0'}`;
    case 'nodejs':
      return 'Node.js';
    case 'python':
      return 'Python';
    case 'php':
      return 'PHP';
    case 'laravel':
      return 'Laravel';
    case 'electron':
      return 'Electron';
    case 'tauri':
      return 'Tauri';
    default:
      return lang;
  }
};

export const getProtocolLabel = (mode?: BackendConfig['protocolMode']): string => {
  if (mode === 'http') return 'Nur HTTP';
  if (mode === 'https') return 'Nur HTTPS';
  return 'HTTP & HTTPS';
};
