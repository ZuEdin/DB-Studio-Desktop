// @vitest-environment jsdom
import { expect, it } from 'vitest';
import type { BackendConfig, FrontendFramework } from '../types';
import { generateBackendCode } from '../utils/backendGenerators';
import { frontendColors, foreground } from '../utils/generators/frontendTheme';
import { generateModernFrontendProject } from '../utils/generators/frontendModernGenerator';

const colors = { primary: '#ffeebb', accent: '#432165' };

function generate(frontendFramework: FrontendFramework) {
  return generateBackendCode([], [], [], {
    projectName: 'Palette', port: 5000, dbConnection: 'palette.db', language: 'dotnet', dbType: 'SQLite',
    frontendFramework, frontendColors: colors,
  } as BackendConfig);
}

it.each(['react', 'angular', 'angular-modern', 'vue', 'blazor', 'mudblazor', 'maui', 'electron', 'tauri'] as const)(
  'exports the palette in %s', framework => {
    const css = generate(framework).find(file => file.name.endsWith('.css') && file.content.includes('--app-primary:'))?.content;
    expect(css).toContain('--app-primary: #ffeebb');
    expect(css).toContain('--app-on-primary: #000000');
    expect(css).toContain('--app-accent: #432165');
    expect(css).toContain('var(--app-accent)');
    expect(css).toContain(framework === 'mudblazor' ? '--mud-palette-primary:' :
      ['blazor', 'maui'].includes(framework) ? '--bs-btn-bg:' : '.bg-blue-600');
  });

it('exports and uses native MAUI color resources', () => {
  const files = generate('maui-native');
  expect(files.some(f => f.content.includes('x:Key="AppPrimary">#ffeebb'))).toBe(true);
  expect(files.some(f => f.content.includes('{StaticResource AppAccent}'))).toBe(true);
});

it.each(['REACT_19', 'VUE_35', 'ANGULAR_19', 'SVELTE_5'] as const)('loads the stylesheet in %s', framework => {
  const files = generateModernFrontendProject([], { framework, frontendColors: colors });
  expect(files['src/index.css']).toContain('--app-accent: #432165');
  expect(Object.values(files).some(content => /import '.*index\.css'/.test(content))).toBe(true);
});

it('falls back to branding or defaults for invalid input', () => {
  const whitelabel = { primaryColor: '#112233', accentColor: '#445566', appName: '', companyName: '', secondaryColor: '' };
  expect(frontendColors({ whitelabel, frontendColors: { ...colors, primary: 'red; }' } }))
    .toEqual({ primary: '#112233', accent: colors.accent });
  expect(frontendColors({}).primary).toBe('#2563eb');
  expect(foreground('#112233')).toBe('#ffffff');
});

it.each(['react', 'angular', 'angular-modern', 'vue', 'blazor', 'mudblazor', 'maui', 'electron', 'tauri'] as const)(
  'ships local styles and fonts in %s without runtime CDN requests', frontendFramework => {
    const files = generateBackendCode([], [], [], {
      projectName: 'Offline', port: 5000, language: 'dotnet', dbType: 'SQLite', dbConnection: 'demo.db',
      frontendFramework, stylingFramework: 'bootstrap',
    } as BackendConfig);
    const content = (name: string) => files.find(file => file.name === name)?.content ?? '';
    expect(content('fonts.css')).toContain('data:font/woff2;base64,');
    if (frontendFramework !== 'mudblazor') {
      expect(content('bootstrap.css')).toContain('.btn-primary');
      expect(content('bootstrap.css')).toContain('data:font/woff2;base64,');
      expect(content('bootstrap.bundle.min.js')).toContain('Bootstrap');
    }
    if (!['blazor', 'mudblazor', 'maui'].includes(frontendFramework)) {
      expect(content('tailwind.css')).toContain('.bg-blue-600');
      expect(files.some(f => f.content.includes("@import './tailwind.css'"))).toBe(true);
    }
    for (const file of files.filter(f => ['css', 'html'].includes(f.language))) {
      expect(file.content).not.toMatch(/(?:href=|src=|url\()[\s'"]*https?:\/\/(?:fonts\.|cdn\.(?:jsdelivr|tailwindcss))/);
    }
  });

it.each(['Inter', 'Open Sans', 'JetBrains Mono', 'Merriweather', 'Plus Jakarta Sans', 'Roboto'])(
  'embeds only the selected font family %s', async fontFamily => {
    const { offlineStyles } = await import('../utils/generators/offlineStyles');
    const css = offlineStyles({ whitelabel: { fontFamily } as BackendConfig['whitelabel'] });
    expect(css).toContain(`font-family: '${fontFamily}'`);
    expect(css).not.toMatch(/url\((?!data:)/);
  });
