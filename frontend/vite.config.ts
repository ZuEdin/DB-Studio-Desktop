import { offlineAssets } from './offlineAssets';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [offlineAssets(), react(), tailwindcss()],
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:3000',
        ws: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' || warning.message?.includes('"use client"')) {
          return;
        }
        warn(warning);
      },
      output: {
        manualChunks(id) {
          if (id === '\0virtual:offline-assets') return 'offline-assets';
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@monaco-editor') || id.includes('monaco-editor')) {
            return 'vendor-monaco';
          }
          if (id.includes('jspdf')) {
            return 'vendor-pdf';
          }
          if (id.includes('/xlsx/')) {
            return 'vendor-xlsx';
          }
          if (id.includes('@faker-js')) {
            return 'vendor-faker';
          }
          if (id.includes('sql.js') || id.includes('mdb-reader')) {
            return 'vendor-db-wasm';
          }
          if (id.includes('jszip')) {
            return 'vendor-zip';
          }
          return undefined;
        }
      }
    }
  }
});
