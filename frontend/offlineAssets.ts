import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwind from 'tailwindcss-v3';

// Only runs in Vite/Vitest. The desktop app needs neither npm nor a network connection.
const root = fileURLToPath(new URL('.', import.meta.url));
const read = (file: string) => readFileSync(join(root, 'node_modules', file), 'utf8');
const data = (file: string) => 'data:font/woff2;base64,' + readFileSync(join(root, 'node_modules', file)).toString('base64');
const license = (pkg: string) => '/*!\n' + read(pkg + '/LICENSE') + '\n*/\n';

function fontPackage(slug: string) {
  const pkg = '@fontsource-variable/' + slug;
  const css = read(pkg + '/index.css').replaceAll(" Variable'", "'")
    .replace(/url\(\.\/(files\/[^)]+\.woff2)\)/g, (_, file) => 'url(' + data(pkg + '/' + file) + ')');
  const name = css.match(/font-family: '([^']+)'/)?.[1];
  if (!name || !css.includes('data:font/woff2') || /url\((?!data:)/.test(css)) throw Error('Invalid font package: ' + pkg);
  return [name, license(pkg) + css];
}

export function offlineAssets() {
  const id = 'virtual:offline-assets';
  return {
    name: 'studio-offline-assets',
    resolveId(source: string) { if (source === id) return '\0' + id; },
    async load(source: string) {
      if (source !== '\0' + id) return;
      const fonts = Object.fromEntries(['inter', 'roboto', 'open-sans', 'merriweather', 'jetbrains-mono', 'plus-jakarta-sans'].map(fontPackage));
      const icons = read('bootstrap-icons/font/bootstrap-icons.min.css').replace(/src:url\([^)]+\.woff2[^}]+}/,
        'src:url(' + data('bootstrap-icons/font/fonts/bootstrap-icons.woff2') + ') format("woff2")}');
      if (!icons.includes('data:font/woff2')) throw Error('Invalid Bootstrap Icons package');
      const bootstrap = license('bootstrap') + read('bootstrap/dist/css/bootstrap.min.css').split('/*# sourceMappingURL')[0]
        + license('bootstrap-icons') + icons;
      const bundle = read('bootstrap/dist/js/bootstrap.bundle.min.js').split('//# sourceMappingURL')[0];
      const result = await postcss([tailwind({
        content: [join(root, 'utils/generators/**/*.ts').replaceAll('\\', '/')],
        darkMode: 'class',
      })]).process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
      const css = license('tailwindcss-v3') + result.css;
      if (!css.includes('.bg-blue-600')) throw Error('Empty Tailwind template cache');
      return 'export default ' + JSON.stringify({ fonts, bootstrap, bundle, css });
    },
  };
}
