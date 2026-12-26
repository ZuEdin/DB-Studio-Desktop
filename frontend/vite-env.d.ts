/// <reference types="vite/client" />

declare module 'virtual:offline-assets' {
  const assets: { fonts: Record<string, string>; bootstrap: string; bundle: string; css: string };
  export default assets;
}
