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
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/frontend/locales/generated/')) {
            const match = norm.match(/\/frontend\/locales\/generated\/([^/]+)\.(?:ts|js)$/);
            if (match) return `locale-${match[1]}`;
          }
          if (norm.includes('/frontend/locales/')) return 'app-locales-core';
          if (norm.includes('/frontend/utils/generators/')) return 'code-generators';
          if (norm.includes('/frontend/utils/backendGenerators.ts')) return 'code-generators';
          if (!norm.includes('node_modules')) return undefined;
          if (norm.includes('@monaco-editor') || norm.includes('monaco-editor')) {
            return 'vendor-monaco';
          }
          if (norm.includes('jspdf')) {
            return 'vendor-pdf';
          }
          if (norm.includes('/xlsx/')) {
            return 'vendor-xlsx';
          }
          if (norm.includes('@faker-js')) {
            return 'vendor-faker';
          }
          if (norm.includes('sql.js') || norm.includes('mdb-reader')) {
            return 'vendor-db-wasm';
          }
          if (norm.includes('jszip')) {
            return 'vendor-zip';
          }
          if (norm.includes('/recharts/') || norm.includes('/d3-')) {
            return 'vendor-charts';
          }
          if (norm.includes('/@xyflow/') || norm.includes('/reactflow/')) {
            return 'vendor-flow';
          }
          if (norm.includes('/i18next/') || norm.includes('/react-i18next/')) {
            return 'vendor-i18n';
          }
          return undefined;
        }
      }
    }
  }
});
