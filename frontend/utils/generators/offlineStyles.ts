import { devDependencies } from '../../package.json';
import assets from 'virtual:offline-assets';
import type { BackendConfig, VirtualFile } from '../../types';

export const tailwindSource = devDependencies['tailwindcss-v3'].replace(/^npm:tailwindcss@/, '');
export const rebuildStyles = 'tailwindcss -i tailwind.input.css -o src/tailwind.css --minify';
export const tailwindInput = '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n';

export function offlineStyles(config: Pick<BackendConfig, 'whitelabel'>, fallback = 'Inter') {
  const selected = config.whitelabel?.fontFamily;
  const font = selected && Object.hasOwn(assets.fonts, selected) ? selected : fallback;
  return assets.fonts[font] + `
:root { --app-font: "${font}", system-ui, sans-serif; }
html, body, .font-sans { font-family: var(--app-font); }
`;
}

export function styleFiles(root: string, config: BackendConfig, bootstrap: boolean, hybrid = false): VirtualFile[] {
  const files: VirtualFile[] = [];
  const add = (path: string, content: string, language: VirtualFile['language'] = 'css') =>
    files.push({ name: path.split('/').pop()!, path: root + '/' + path, content, language });
  const dir = hybrid ? 'wwwroot/css/' : 'src/';
  const fallback = config.frontendFramework === 'mudblazor' ? 'Roboto' :
    hybrid || config.frontendFramework === 'angular-modern' ? 'Plus Jakarta Sans' : 'Inter';
  add(dir + 'fonts.css', offlineStyles(config, fallback));
  if (!hybrid) {
    add('tailwind.input.css', tailwindInput);
    add('src/tailwind.css', assets.css);
  }
  if (bootstrap) {
    add(dir + 'bootstrap.css', assets.bootstrap);
    add((hybrid ? 'wwwroot/js/' : 'src/') + 'bootstrap.bundle.min.js', assets.bundle, 'javascript');
  }
  return files;
}

export const styleImports = (bootstrap: boolean) =>
  (bootstrap ? "@import './bootstrap.css';\n" : '') + "@import './tailwind.css';\n@import './fonts.css';";
