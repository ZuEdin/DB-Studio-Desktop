import { styleFiles, styleImports, rebuildStyles, tailwindSource } from './offlineStyles';
import { frontendTheme } from './frontendTheme';
import { generateVueMakeTableFiles } from './makeTableFrontend/sharedFrontendHelpers';
import { dependencies as studioDependencies } from '../../package.json';
import {
  Table,
  Relationship,
  Query,
  SelectQuery,
  BackendConfig,
  VirtualFile,
  Form,
  Report,
  CustomPage,
  DbType,
} from '../../types/index';
import { toCamelCase, toPascalCase } from './common';
import { generateApacheHtaccess, resolveProductionTarget } from './productionTarget';
import { generateSqlSelect } from '../sqlHelper';
import { executeSelectQuery } from '../../features/queries/utils/queryExecution';

export const generateVue = (
  tables: Table[] = [],
  relationships: Relationship[] = [],
  queries: Query[] = [],
  config: BackendConfig,
  forms: Form[] = [],
  reports: Report[] = [],
  pages: CustomPage[] = [],
  customComponents: any[] = []
): VirtualFile[] => {
  const root = 'Frontend';
  const projectName = config.projectName || 'VueClient';
  const port = config.frontendPort || 3000;
  const backendPort = config.port || 5000;
  const isBootstrap = config.stylingFramework === 'bootstrap';
  const files = styleFiles(root, config, isBootstrap);
  files.push({ name: 'tailwind.config.cjs', path: root + '/tailwind.config.cjs', language: 'javascript',
    content: "module.exports = { darkMode: 'class', content: ['./index.html', './src/**/*.{vue,ts}'] };" });

  const selectQueries = (queries || []).filter((q) => q.type === 'SELECT') as SelectQuery[];
  const querySqlEntries: Record<string, string> = {};
  const queryFallbackEntries: Record<string, any[]> = {};
  selectQueries.forEach((selectQ) => {
    const keyCamel = toCamelCase(selectQ.name);
    const keyLower = selectQ.name.toLowerCase();
    const sql = generateSqlSelect(
      selectQ.nodes,
      selectQ.columns,
      tables,
      relationships,
      DbType.SQLite,
      true,
      undefined,
      Boolean(selectQ.distinct),
      true
    );
    let evaluated: any[] = [];
    try {
      evaluated = executeSelectQuery(selectQ, tables, relationships) || [];
    } catch {
      evaluated = [];
    }
    querySqlEntries[keyCamel] = sql;
    querySqlEntries[keyLower] = sql;
    querySqlEntries[selectQ.id] = sql;
    queryFallbackEntries[keyCamel] = evaluated;
    queryFallbackEntries[keyLower] = evaluated;
    queryFallbackEntries[selectQ.id] = evaluated;
  });

  const tableSeedEntries: Record<string, any[]> = {};
  tables.forEach((t) => {
    // Only use explicit legacy seed rows. Never add all project data to the web bundle.
    const rows = 'rows' in t && Array.isArray(t.rows) ? t.rows : [];
    tableSeedEntries[t.name.toLowerCase()] = rows;
    tableSeedEntries[toCamelCase(t.name)] = rows;
  });

  // 1. package.json
  files.push({
    name: 'package.json',
    path: `${root}/package.json`,
    content: JSON.stringify(
      {
        name: projectName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        private: true,
        version: '1.0.0',
        type: 'module',
        scripts: {
          "styles:build": rebuildStyles,
          dev: 'vite',
          build: 'vue-tsc && vite build',
          preview: 'vite preview',
        },
        dependencies: {
          vue: '^3.5.0',
          'vue-router': '^4.4.0',
          pinia: '^2.2.0',
          'lucide-vue-next': '^0.438.0',
          axios: '^1.7.0',
          xlsx: studioDependencies.xlsx,
          jspdf: '^2.5.1',
          'jspdf-autotable': '^3.8.2',
        },
        devDependencies: {
          '@vitejs/plugin-vue': '^5.1.0',
          typescript: '~5.5.3',
          'vue-tsc': '^2.0.29',
          vite: '^5.4.0',
          tailwindcss: tailwindSource,
          autoprefixer: '^10.4.0',
          postcss: '^8.4.0',
        },
      },
      null,
      2
    ),
    language: 'json',
  });

  // 2. vite.config.ts
  const prodTarget = resolveProductionTarget(config);
  const hasPhpBackend = config.language === 'php' || config.language === 'laravel' || (config.language as string) === 'php-laravel';

  files.push({
    name: 'vite.config.ts',
    path: `${root}/vite.config.ts`,
    content: `import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  base: '${prodTarget.basePath}',
  build: {
    outDir: '${prodTarget.buildOutDir}',
    emptyOutDir: ${prodTarget.emptyOutDir},
  },
  server: {
    port: ${port},
    proxy: {
      '/api': {
        target: 'http://localhost:${backendPort}',
        changeOrigin: true,
      },
    },
  },
});
`,
    language: 'typescript',
  });

  if (prodTarget.configured) {
    files.push({
      name: '.env.production',
      path: `${root}/.env.production`,
      content: `VITE_API_URL=${prodTarget.productionApiUrl}\nVITE_BASE_PATH=${prodTarget.basePath}\nVITE_ROUTER_BASENAME=${prodTarget.routerBasename}\n`,
      language: 'text',
    });
    if (prodTarget.generateHtaccess) {
      files.push({
        name: '.htaccess',
        path: `${root}/public/.htaccess`,
        content: generateApacheHtaccess(prodTarget.basePath, hasPhpBackend),
        language: 'text',
      });
    }
  }

  // 3. index.html
  files.push({
    name: 'index.html',
    path: `${root}/index.html`,
    content: `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName}</title>
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased">
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
    language: 'html',
  });

  // 4. src/main.ts
  files.push({
    name: 'main.ts',
    path: `${root}/src/main.ts`,
    content: `import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './style.css';
${isBootstrap ? "import './bootstrap.bundle.min.js';" : ''}

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
`,
    language: 'typescript',
  });

  // 5. src/style.css
  files.push({
    name: 'style.css',
    path: `${root}/src/style.css`,
    content: `${styleImports(isBootstrap)}
${frontendTheme(config)}
`,
    language: 'css',
  });

  // 6. src/router/index.ts
  const routes = [
    `{ path: '/', name: 'home', component: () => import('../views/DashboardView.vue') }`,
    ...tables.map(
      (t) =>
        `{ path: '/tables/${t.name.toLowerCase()}', name: 'table-${t.name.toLowerCase()}', component: () => import('../views/TableView.vue'), props: { tableName: '${t.name}' } }`
    ),
    ...selectQueries.map(
      (q) =>
        `{ path: '/queries/${toCamelCase(q.name)}', name: 'query-${toCamelCase(q.name)}', component: () => import('../views/QueryView.vue'), props: { queryName: '${q.name}', queryKey: '${toCamelCase(q.name)}' } }`
    ),
  ];

  files.push({
    name: 'index.ts',
    path: `${root}/src/router/index.ts`,
    content: `import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    ${routes.join(',\n    ')}
  ],
});

export default router;
`,
    language: 'typescript',
  });

  // 7. src/services/apiService.ts
  files.push({
    name: 'apiService.ts',
    path: `${root}/src/services/apiService.ts`,
    content: `import axios from 'axios';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const api = axios.create({
  baseURL: '/api',
});

const QUERY_SQL_MAP: Record<string, string> = ${JSON.stringify(querySqlEntries, null, 2)};
const QUERY_FALLBACK_DATA: Record<string, any[]> = ${JSON.stringify(queryFallbackEntries, null, 2)};
const TABLE_SEED_DATA: Record<string, any[]> = ${JSON.stringify(tableSeedEntries, null, 2)};

export const isLocalMode = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window as any;
  return Boolean(
    w.electronAPI ||
      w.__TAURI__ ||
      w.__TAURI_INTERNALS__ ||
      window.location.protocol === 'file:' ||
      window.location.protocol === 'tauri:' ||
      window.location.hostname === 'tauri.localhost' ||
      localStorage.getItem('app_mode') === 'local'
  );
};

const getTauriInvoke = () => {
  const w = window as any;
  return w.__TAURI__?.core?.invoke || w.__TAURI_INTERNALS__?.invoke || null;
};

export const saveExportBlob = async (blob: Blob, filename: string) => {
  const tauriInvoke = getTauriInvoke();
  if (tauriInvoke) {
    try {
      const buf = await blob.arrayBuffer();
      const savedPath = await tauriInvoke('save_export_file', {
        filename,
        bytes: Array.from(new Uint8Array(buf)),
      });
      alert('Datei gespeichert unter:\\n' + savedPath);
      return;
    } catch (e) {
      console.warn('[Tauri Save Fallback]', e);
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const exportRowsToExcel = async (rows: any[], title: string) => {
  if (!rows || rows.length === 0) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daten');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const safeName = (title || 'export').toLowerCase().replace(/[^a-z0-9]/g, '_');
  await saveExportBlob(blob, \`\${safeName}.xlsx\`);
};

export const exportRowsToPdf = async (rows: any[], title: string) => {
  if (!rows || rows.length === 0) return;
  const cols = Object.keys(rows[0] || {});
  const doc = new jsPDF({ orientation: cols.length > 5 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(15);
  doc.text(title || 'Bericht', 14, 15);
  const body = rows.map((r) => cols.map((c) => (r[c] !== undefined && r[c] !== null ? String(r[c]) : '')));
  const fnAutoTable = (autoTable as any).default || autoTable;
  fnAutoTable(doc, { head: [cols], body, startY: 22, theme: 'grid', styles: { fontSize: 8 } });
  const safeName = (title || 'export').toLowerCase().replace(/[^a-z0-9]/g, '_');
  await saveExportBlob(doc.output('blob'), \`\${safeName}.pdf\`);
};

export const tableApi = {
  getAll: async (tableName: string) => {
    if (isLocalMode()) {
      const tauriInvoke = getTauriInvoke();
      if (tauriInvoke) {
        try {
          const safe = tableName.replace(/[^a-zA-Z0-9_]/g, '');
          const res: any = await tauriInvoke('execute_local_query', { sql: \`SELECT * FROM "\${safe}"\` });
          if (res && res.success && typeof res.data === 'string') {
            const parsed = JSON.parse(res.data);
            if (Array.isArray(parsed)) return parsed;
          }
        } catch (e) {
          console.warn('[Tauri Table Fallback]', e);
        }
      }
      return TABLE_SEED_DATA[tableName.toLowerCase()] || [];
    }
    const res = await api.get(\`/tables/\${tableName.toLowerCase()}\`);
    return res.data;
  },
  getById: async (tableName: string, id: string | number) => {
    const res = await api.get(\`/tables/\${tableName.toLowerCase()}/\${id}\`);
    return res.data;
  },
  create: async (tableName: string, data: any) => {
    const res = await api.post(\`/tables/\${tableName.toLowerCase()}\`, data);
    return res.data;
  },
  update: async (tableName: string, id: string | number, data: any) => {
    const res = await api.put(\`/tables/\${tableName.toLowerCase()}/\${id}\`, data);
    return res.data;
  },
  delete: async (tableName: string, id: string | number) => {
    const res = await api.delete(\`/tables/\${tableName.toLowerCase()}/\${id}\`);
    return res.data;
  },
};

export const queryApi = {
  getAll: async (queryKey: string) => {
    if (isLocalMode()) {
      const tauriInvoke = getTauriInvoke();
      const sql = QUERY_SQL_MAP[queryKey] || QUERY_SQL_MAP[queryKey.toLowerCase()];
      if (tauriInvoke && sql) {
        try {
          const res: any = await tauriInvoke('execute_local_query', { sql });
          if (res && res.success && typeof res.data === 'string') {
            const parsed = JSON.parse(res.data);
            if (Array.isArray(parsed)) return parsed;
          }
        } catch (e) {
          console.warn('[Tauri Query Fallback]', e);
        }
      }
      return QUERY_FALLBACK_DATA[queryKey] || QUERY_FALLBACK_DATA[queryKey.toLowerCase()] || [];
    }
    const res = await api.get(\`/queries/\${queryKey}\`);
    return Array.isArray(res.data) ? res.data : (res.data?.data || []);
  },
};

export default api;
`,
    language: 'typescript',
  });

  // 8. src/App.vue
  files.push({
    name: 'App.vue',
    path: `${root}/src/App.vue`,
    content: `<template>
  <div class="min-h-screen flex bg-slate-100">
    <!-- Sidebar -->
    <aside class="w-64 bg-slate-900 text-slate-100 flex flex-col p-4">
      <div class="text-xl font-bold mb-6 text-blue-400 flex items-center gap-2">
        <span>${projectName}</span>
      </div>
      <nav class="space-y-1">
        <router-link
          to="/"
          class="block px-3 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors"
          active-class="bg-blue-600 text-white"
        >
          Dashboard
        </router-link>
        <div class="pt-4 pb-1 text-xs font-semibold uppercase text-slate-400">Tabellen</div>
        ${tables
          .map(
            (t) => `
        <router-link
          to="/tables/${t.name.toLowerCase()}"
          class="block px-3 py-2 rounded-lg text-sm hover:bg-slate-800 transition-colors"
          active-class="bg-blue-600 text-white"
        >
          ${t.name}
        </router-link>`
          )
          .join('')}
        ${selectQueries.length > 0 ? `<div class="pt-4 pb-1 text-xs font-semibold uppercase text-slate-400">Abfragen</div>` : ''}
        ${selectQueries
          .map(
            (q) => `
        <router-link
          to="/queries/${toCamelCase(q.name)}"
          class="block px-3 py-2 rounded-lg text-sm hover:bg-slate-800 transition-colors"
          active-class="bg-blue-600 text-white"
        >
          ${q.name}
        </router-link>`
          )
          .join('')}
      </nav>
    </aside>

    <!-- Main Content -->
    <main class="flex-1 p-8 overflow-y-auto">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
// Main layout setup
</script>
`,
    language: 'html',
  });

  // 9. src/views/DashboardView.vue
  files.push({
    name: 'DashboardView.vue',
    path: `${root}/src/views/DashboardView.vue`,
    content: `<template>
  <div>
    <h1 class="text-2xl font-bold text-slate-800 mb-2">Willkommen bei ${projectName}</h1>
    <p class="text-slate-600 mb-6">Generiertes Vue 3 + TypeScript Enterprise Frontend</p>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div class="text-sm font-medium text-slate-500">Verfügbare Tabellen</div>
        <div class="text-3xl font-bold text-slate-800 mt-2">${tables.length}</div>
      </div>
      <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div class="text-sm font-medium text-slate-500">Abfragen (Queries)</div>
        <div class="text-3xl font-bold text-slate-800 mt-2">${queries.length}</div>
      </div>
      <div class="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
        <div class="text-sm font-medium text-slate-500">Formulare</div>
        <div class="text-3xl font-bold text-slate-800 mt-2">${forms.length}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Dashboard View
</script>
`,
    language: 'html',
  });

  // 10. src/views/TableView.vue
  files.push({
    name: 'TableView.vue',
    path: `${root}/src/views/TableView.vue`,
    content: `<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold text-slate-800">Tabelle: {{ tableName }}</h1>
      <div class="flex items-center gap-2">
        <button
          @click="exportRowsToExcel(records, tableName)"
          :disabled="records.length === 0"
          class="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          Excel
        </button>
        <button
          @click="exportRowsToPdf(records, tableName)"
          :disabled="records.length === 0"
          class="px-3 py-2 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700 disabled:opacity-50"
        >
          PDF
        </button>
        <button
          @click="loadData"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Aktualisieren
        </button>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div v-if="loading" class="p-8 text-center text-slate-500">Lade Daten...</div>
      <div v-else-if="records.length === 0" class="p-8 text-center text-slate-500">
        Keine Datensätze vorhanden.
      </div>
      <table v-else class="min-w-full divide-y divide-slate-200">
        <thead class="bg-slate-50">
          <tr>
            <th
              v-for="key in Object.keys(records[0])"
              :key="key"
              class="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
            >
              {{ key }}
            </th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-slate-200">
          <tr v-for="(row, idx) in records" :key="idx" class="hover:bg-slate-50">
            <td v-for="(val, k) in row" :key="k" class="px-6 py-4 whitespace-nowrap text-sm text-slate-700">
              {{ val }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { tableApi, exportRowsToExcel, exportRowsToPdf } from '../services/apiService';

const props = defineProps<{ tableName: string }>();
const records = ref<any[]>([]);
const loading = ref(false);

const loadData = async () => {
  loading.value = true;
  try {
    const data = await tableApi.getAll(props.tableName);
    records.value = Array.isArray(data) ? data : (data?.data || []);
  } catch (err) {
    console.error('Failed to load table data', err);
    records.value = [];
  } finally {
    loading.value = false;
  }
};

onMounted(loadData);
watch(() => props.tableName, loadData);
</script>
`,
    language: 'html',
  });

  // 10b. src/views/QueryView.vue
  files.push({
    name: 'QueryView.vue',
    path: `${root}/src/views/QueryView.vue`,
    content: `<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold text-slate-800">Abfrage: {{ queryName }}</h1>
      <div class="flex items-center gap-2">
        <button
          @click="exportRowsToExcel(records, queryName)"
          :disabled="records.length === 0"
          class="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          Excel
        </button>
        <button
          @click="exportRowsToPdf(records, queryName)"
          :disabled="records.length === 0"
          class="px-3 py-2 bg-rose-600 text-white rounded-lg text-sm font-medium hover:bg-rose-700 disabled:opacity-50"
        >
          PDF
        </button>
        <button
          @click="loadData"
          class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Aktualisieren
        </button>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div v-if="loading" class="p-8 text-center text-slate-500">Führe Abfrage aus...</div>
      <div v-else-if="records.length === 0" class="p-8 text-center text-slate-500">
        Keine Ergebnisse vorhanden.
      </div>
      <table v-else class="min-w-full divide-y divide-slate-200">
        <thead class="bg-slate-50">
          <tr>
            <th
              v-for="key in Object.keys(records[0])"
              :key="key"
              class="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider"
            >
              {{ key }}
            </th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-slate-200">
          <tr v-for="(row, idx) in records" :key="idx" class="hover:bg-slate-50">
            <td v-for="(val, k) in row" :key="k" class="px-6 py-4 whitespace-nowrap text-sm text-slate-700">
              {{ val }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { queryApi, exportRowsToExcel, exportRowsToPdf } from '../services/apiService';

const props = defineProps<{ queryName: string; queryKey: string }>();
const records = ref<any[]>([]);
const loading = ref(false);

const loadData = async () => {
  loading.value = true;
  try {
    const data = await queryApi.getAll(props.queryKey);
    records.value = Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Failed to execute query', err);
    records.value = [];
  } finally {
    loading.value = false;
  }
};

onMounted(loadData);
watch(() => props.queryKey, loadData);
</script>
`,
    language: 'html',
  });

  // 11. README.md
  files.push({
    name: 'README.md',
    path: `${root}/README.md`,
    content: `# ${projectName} (Vue 3 Client)

Dieses Frontend wurde automatisch mit **Vue 3 + Vite + TypeScript + Pinia** generiert.

## 🚀 Schnellstart

\`\`\`bash
cd Frontend
npm install
npm run dev
\`\`\`
`,
    language: 'markdown',
  });

  files.push(...generateVueMakeTableFiles(root, queries));

  return files;
};
