import type { BackendConfig, HostingMode } from '../../types/index';
import { sanitizeProjectName } from '../nameUtils';

export interface ResolvedProductionTarget {
  configured: boolean;
  hostingMode: HostingMode;
  /** Normalized Vite/HTML base path: '/', '/sub/', or './' when unconfigured */
  basePath: string;
  /** Normalized router basename without trailing slash ('' or '/sub') */
  routerBasename: string;
  /** Normalized public frontend URL (e.g. https://app.example.com or https://example.com/sub) */
  publicFrontendUrl: string;
  /** Resolved Production API base URL (e.g. /api, /sub/api, or https://api.example.com/api) */
  productionApiUrl: string;
  /** Target build output directory for Vite/Frontend builds (e.g. 'dist', '../Backend/public', '../App.Server/wwwroot') */
  buildOutDir: string;
  /** Whether Vite should clean outDir even when outside project root */
  emptyOutDir: boolean;
  /** Whether to emit an Apache .htaccess for SPA routing */
  generateHtaccess: boolean;
}

export function normalizeSubDirectory(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  return cleaned ? `/${cleaned}/` : '/';
}

export function normalizePublicDomain(raw?: string): string {
  const trimmed = String(raw || '').trim().replace(/\/+$/g, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getSuggestedFrontendOutDirs(config: BackendConfig): { label: string; value: string; hint: string }[] {
  const safeName = sanitizeProjectName(config?.projectName || 'MyProject');
  const lang = config?.language;
  const presets: { label: string; value: string; hint: string }[] = [
    { label: 'Standard (dist)', value: 'dist', hint: 'Eigenständiger Frontend-Upload (z. B. Subdomain / Static Hosting)' },
  ];

  if (lang === 'dotnet') {
    presets.unshift({
      label: `.NET Server wwwroot (../${safeName}.Server/wwwroot)`,
      value: `../${safeName}.Server/wwwroot`,
      hint: 'Baut das Frontend direkt in ASP.NET Core wwwroot – ein Paket hochladen!',
    });
  } else if (lang === 'laravel' || (lang as string) === 'php-laravel') {
    presets.unshift({
      label: `Laravel public (../Backend/${safeName}/public)`,
      value: `../Backend/${safeName}/public`,
      hint: 'Baut das Frontend direkt in den Laravel public/-Ordner',
    });
  } else if (lang === 'php') {
    presets.unshift({
      label: `PHP public (../Backend/${safeName}/public)`,
      value: `../Backend/${safeName}/public`,
      hint: 'Baut das Frontend direkt in das PHP-Webroot',
    });
  } else if (lang === 'nodejs' || lang === 'python') {
    presets.unshift({
      label: `Backend public (../Backend/${safeName}/public)`,
      value: `../Backend/${safeName}/public`,
      hint: 'Baut das Frontend direkt in den statischen Backend-Ordner',
    });
  }

  return presets;
}

export function resolveProductionTarget(config: BackendConfig): ResolvedProductionTarget {
  const pt = config?.deploymentConfig?.productionTarget;
  if (!pt) {
    return {
      configured: false,
      hostingMode: 'root-domain',
      basePath: './',
      routerBasename: '',
      publicFrontendUrl: '',
      productionApiUrl: config?.apiBaseUrl || `http://localhost:${config?.port || 5000}/api`,
      buildOutDir: 'dist',
      emptyOutDir: true,
      generateHtaccess: false,
    };
  }

  const hostingMode: HostingMode = pt.hostingMode || 'root-domain';
  const publicDomain = normalizePublicDomain(pt.publicDomain);
  const basePath = hostingMode === 'subdirectory' ? normalizeSubDirectory(pt.subDirectory) : '/';
  const routerBasename = basePath === '/' ? '' : basePath.replace(/\/+$/, '');
  const publicFrontendUrl = publicDomain
    ? `${publicDomain}${routerBasename}`
    : basePath;

  const explicitApi = String(pt.publicApiUrl || '').trim().replace(/\/+$/, '');
  const productionApiUrl =
    explicitApi ||
    (routerBasename ? `${routerBasename}/api` : '/api');

  const rawOutDir = String(pt.frontendBuildOutDir || '').trim().replace(/\\/g, '/');
  const buildOutDir = rawOutDir || 'dist';

  return {
    configured: true,
    hostingMode,
    basePath,
    routerBasename,
    publicFrontendUrl,
    productionApiUrl,
    buildOutDir,
    emptyOutDir: buildOutDir === 'dist' || buildOutDir.includes('wwwroot') ? true : false,
    generateHtaccess: pt.generateHtaccess !== false,
  };
}

export function generateApacheHtaccess(basePath: string, hasPhpApi: boolean): string {
  const rewriteBase = basePath && basePath !== './' ? basePath : '/';
  const apiRule = hasPhpApi
    ? `  # API-Aufrufe direkt an PHP/Laravel weiterleiten\n  RewriteRule ^api(/.*)?$ index.php [L,QSA]\n`
    : `  # API-Aufrufe nicht auf SPA index.html umschreiben\n  RewriteCond %{REQUEST_URI} !^${rewriteBase === '/' ? '' : rewriteBase.replace(/\/$/, '')}/api/\n`;

  return `<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase ${rewriteBase}

  # Vorhandene Dateien und Ordner direkt ausliefern
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]

${apiRule}
  # SPA-Fallback (React / Vue / Angular / Blazor)
  RewriteRule ^ index.html [L]
</IfModule>
`;
}
