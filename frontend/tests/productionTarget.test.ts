import { describe, expect, it } from 'vitest';
import {
  generateApacheHtaccess,
  getSuggestedFrontendOutDirs,
  resolveProductionTarget,
} from '../utils/generators/productionTarget';
import type { BackendConfig } from '../types/index';

const baseConfig: BackendConfig = {
  language: 'laravel',
  dbType: 'SQLite' as any,
  projectName: 'VereinsApp',
  port: 5000,
  dbConnection: '',
  useSwagger: true,
  frontendFramework: 'react',
};

describe('productionTarget', () => {
  it('resolves subdirectory hosting with basePath, API URL, and buildOutDir', () => {
    const resolved = resolveProductionTarget({
      ...baseConfig,
      deploymentConfig: {
        target: 'ftp_sftp',
        productionTarget: {
          hostingMode: 'subdirectory',
          publicDomain: 'meinedomain.de',
          subDirectory: 'verein',
          frontendBuildOutDir: '../Backend/VereinsApp/public',
          generateHtaccess: true,
        },
      },
    });
    expect(resolved.configured).toBe(true);
    expect(resolved.basePath).toBe('/verein/');
    expect(resolved.routerBasename).toBe('/verein');
    expect(resolved.publicFrontendUrl).toBe('https://meinedomain.de/verein');
    expect(resolved.productionApiUrl).toBe('/verein/api');
    expect(resolved.buildOutDir).toBe('../Backend/VereinsApp/public');
    expect(resolved.emptyOutDir).toBe(false);
  });

  it('resolves subdomain hosting with root basePath and explicit API subdomain', () => {
    const resolved = resolveProductionTarget({
      ...baseConfig,
      language: 'dotnet',
      deploymentConfig: {
        target: 'ftp_sftp',
        productionTarget: {
          hostingMode: 'subdomain',
          publicDomain: 'https://app.meinedomain.de/',
          publicApiUrl: 'https://api.meinedomain.de/api',
          frontendBuildOutDir: '../VereinsApp.Server/wwwroot',
        },
      },
    });
    expect(resolved.basePath).toBe('/');
    expect(resolved.publicFrontendUrl).toBe('https://app.meinedomain.de');
    expect(resolved.productionApiUrl).toBe('https://api.meinedomain.de/api');
    expect(resolved.emptyOutDir).toBe(true);
  });

  it('suggests stack-appropriate frontend output dirs and generates htaccess', () => {
    const dotnetPresets = getSuggestedFrontendOutDirs({ ...baseConfig, language: 'dotnet' });
    expect(dotnetPresets[0].value).toBe('../VereinsApp.Server/wwwroot');
    const phpPresets = getSuggestedFrontendOutDirs({ ...baseConfig, language: 'laravel' });
    expect(phpPresets[0].value).toBe('../Backend/VereinsApp/public');

    const htaccess = generateApacheHtaccess('/verein/', true);
    expect(htaccess).toContain('RewriteBase /verein/');
    expect(htaccess).toContain('RewriteRule ^api(/.*)?$ index.php [L,QSA]');
  });
});
