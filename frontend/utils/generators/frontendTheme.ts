import type { BackendConfig } from '../../types';

export type FrontendColors = NonNullable<BackendConfig['frontendColors']>;

const hex = (value: string | undefined, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback;

export function frontendColors({ frontendColors: colors, whitelabel }: Pick<BackendConfig, 'frontendColors' | 'whitelabel'>): FrontendColors {
  return {
    primary: hex(colors?.primary, hex(whitelabel?.primaryColor, '#2563eb')),
    accent: hex(colors?.accent, hex(whitelabel?.accentColor, '#7c3aed')),
  };
}

export function foreground(color: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const channel = parseInt(color.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}

export function frontendTheme(config: Partial<Pick<BackendConfig, 'frontendColors' | 'whitelabel' | 'stylingFramework' | 'frontendFramework'>>) {
  const { primary, accent } = frontendColors(config);
  const onPrimary = foreground(primary);
  const bootstrap = ['blazor', 'maui'].includes(config.frontendFramework ?? '') || config.stylingFramework === 'bootstrap';
  return `
/* Edit the palette here. Check foreground contrast after manual changes. */
:root {
  --app-sidebar: ${hex(config.whitelabel?.secondaryColor, '#1e293b')};
  --app-primary: ${primary};
  --app-on-primary: ${onPrimary};
  --app-accent: ${accent};
  --app-on-accent: ${foreground(accent)};
  --app-primary-hover: color-mix(in srgb, var(--app-primary) 88%, ${onPrimary === '#000000' ? 'white' : 'black'});
  --app-primary-soft: color-mix(in srgb, var(--app-primary) 10%, white);
  accent-color: var(--app-accent);
}
nav a[aria-current=page], a.router-link-active, .nav-link.active, aside a.bg-blue-600, aside a.app-primary {
  box-shadow: inset 4px 0 var(--app-accent);
}
::selection { background: var(--app-accent); color: var(--app-on-accent); }
:focus-visible { outline: 2px solid var(--app-accent); outline-offset: 2px; }
${config.frontendFramework === 'mudblazor' ? `
body {
  --mud-palette-primary: var(--app-primary);
  --mud-palette-primary-text: var(--app-on-primary);
  --mud-palette-secondary: var(--app-accent);
  --mud-palette-secondary-text: var(--app-on-accent);
  --mud-palette-appbar-background: var(--app-primary);
  --mud-palette-appbar-text: var(--app-on-primary);
}` : ''}
${bootstrap ? `
:root {
  --bs-primary: var(--app-primary);
  --bs-link-color: var(--app-primary);
  --bs-link-hover-color: var(--app-primary-hover);
}
.btn-primary, .btn-outline-primary {
  --bs-btn-border-color: var(--app-primary);
  --bs-btn-hover-bg: var(--app-primary-hover);
  --bs-btn-hover-border-color: var(--app-primary-hover);
  --bs-btn-hover-color: var(--app-on-primary);
  --bs-btn-active-bg: var(--app-primary-hover);
  --bs-btn-active-color: var(--app-on-primary);
}
.btn-primary {
  --bs-btn-bg: var(--app-primary);
  --bs-btn-color: var(--app-on-primary);
}
.btn-outline-primary { --bs-btn-color: var(--app-primary); }
.text-primary { color: var(--app-primary) !important; }
.bg-primary, .nav-link.active, .sidebar .nav-item a.active, .sidebar .nav-item a.active .bi {
  background-color: var(--app-primary) !important;
  color: var(--app-on-primary) !important;
}
.form-control:focus, .form-select:focus { border-color: var(--app-accent); }
` : ''}
${['mudblazor', 'blazor', 'maui'].includes(config.frontendFramework ?? '') ? '' : `
/* Shared utilities for the generated navigation, actions and forms. */
.app-sidebar { background-color: var(--app-sidebar); }
.app-primary, .bg-blue-500, .bg-blue-600, .bg-indigo-600 {
  background-color: var(--app-primary);
  color: var(--app-on-primary);
}
.app-primary:hover, .hover\\:bg-blue-700:hover, .hover\\:bg-indigo-700:hover {
  background-color: var(--app-primary-hover);
}
.text-blue-600, .text-indigo-600, .text-blue-500 { color: var(--app-primary); }
.bg-blue-50, .bg-indigo-50 { background-color: var(--app-primary-soft); }
.border-blue-500, .focus\\:border-blue-500:focus { border-color: var(--app-accent); }
.focus\\:ring-blue-500:focus, .focus\\:ring-indigo-500:focus { --tw-ring-color: var(--app-accent); }
`}`;
}
