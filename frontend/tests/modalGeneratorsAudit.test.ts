import { describe, expect, it } from 'vitest';
import { generateDotNet10Solution } from '../utils/generators/dotnet10Generator';
import { generatePhpLaravelProject } from '../utils/generators/phpLaravelFilamentGenerator';
import {
  generateFilamentV3ResourceProject,
  generateNextjsRefineAdminProject,
  generateSupabasePocketbaseBootstrap,
} from '../utils/generators/adminDashboardsGenerator';
import { generateModernFrontendProject } from '../utils/generators/frontendModernGenerator';
import { generateWordPressPlugin } from '../utils/generators/wordpressGenerator';
import { generateNextcloudApp } from '../utils/generators/nextcloudGenerator';
import {
  generateStrapiV5Project,
  generateDirectusProject,
} from '../utils/generators/strapiDirectusGenerator';
import { generateDevOpsArtifacts } from '../utils/generators/devOpsOpenApiGenerator';
import type { Table, Relationship } from '../types';

const sampleTables: Table[] = [
  {
    id: 't_orders',
    name: 'Order',
    fields: [
      { id: 'f_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, allowNull: false },
      { id: 'f_big', name: 'external_id', type: 'BIGINT', allowNull: true },
      { id: 'f_amount', name: 'amount', type: 'DECIMAL', precision: 18, scale: 4, allowNull: false },
      { id: 'f_price', name: 'price', type: 'CURRENCY', allowNull: false },
      { id: 'f_ratio', name: 'ratio', type: 'DOUBLE', allowNull: true },
      { id: 'f_active', name: 'active', type: 'BOOLEAN', allowNull: false },
      { id: 'f_title', name: 'title', type: 'VARCHAR', allowNull: false },
    ],
    data: [],
  },
];

const sampleRels: Relationship[] = [];

describe('Block 9 (G3–G16) – Per-Generator Audit Checklist Regression Suite', () => {
  it('G3 (.NET 10 EF Core): maps decimal/double/long accurately and avoids Assert.True(true)', () => {
    const files = generateDotNet10Solution(sampleTables, sampleRels, {
      projectName: 'AuditApp',
      useCleanArchitecture: true,
      useFastEndpoints: true,
      useNativeAot: false,
    });
    const entity = files['AuditApp.Domain/Entities/Order.cs'];
    expect(entity).toContain('public decimal amount { get; set; }');
    expect(entity).toContain('public decimal price { get; set; }');
    expect(entity).toContain('public double? ratio { get; set; }');
    expect(entity).toContain('public long? external_id { get; set; }');
    expect(entity).toContain('public int id { get; set; }');
    expect(entity).not.toContain('public int amount');

    const testCs = files['AuditApp.Tests/EntityTests.cs'];
    expect(testCs).not.toContain('Assert.True(true)');
    expect(testCs).toContain('new Order()');
  });

  it('G4 (PHP 8.4 Laravel): generates Eloquent model, real create() store, validation and API route', () => {
    const files = generatePhpLaravelProject(sampleTables, sampleRels, {
      framework: 'LARAVEL_11',
      useFilamentV3: true,
      usePestPhp: true,
    });
    const composer = JSON.parse(files['composer.json']);
    expect(composer.require['laravel/framework']).toBeTruthy();
    expect(files['app/Http/Controllers/OrderController.php']).toContain('Order::create($validated)');
    expect(files['routes/api.php']).toContain("Route::apiResource('orders'");
  });

  it('G5 (Filament v3): generates model, resource, and List/Create/Edit pages', () => {
    const files = generateFilamentV3ResourceProject(sampleTables, sampleRels);
    expect(files['app/Models/Order.php']).toContain('class Order extends Model');
    expect(files['app/Filament/Resources/OrderResource.php']).toContain('class OrderResource extends Resource');
    expect(files['app/Filament/Resources/OrderResource/Pages/ListOrders.php']).toBeTruthy();
    expect(files['app/Filament/Resources/OrderResource/Pages/CreateOrder.php']).toBeTruthy();
    expect(files['app/Filament/Resources/OrderResource/Pages/EditOrder.php']).toBeTruthy();
  });

  it('G6 (Next.js 15 & Refine): fails closed with HTTP 501 instead of fake GET [] or fake POST success', () => {
    const files = generateNextjsRefineAdminProject(sampleTables, sampleRels);
    const route = files['app/api/admin/order/route.ts'];
    expect(route).not.toContain('data: []');
    expect(route).not.toContain('success: true');
    expect(route).toContain('{ status: 501 }');
    expect(route).toContain('PERSISTENCE_NOT_IMPLEMENTED');
    expect(route).toContain('{ status: 400 }');
  });

  it('G7 (Supabase RLS & PocketBase): maps DECIMAL/CURRENCY to NUMERIC(18, 4) and FLOAT/DOUBLE to DOUBLE PRECISION', () => {
    const files = generateSupabasePocketbaseBootstrap(sampleTables, sampleRels);
    const sql = files['supabase/migrations/001_initial_schema.sql'];
    expect(sql).toContain('"amount" NUMERIC(18, 4) NOT NULL');
    expect(sql).toContain('"price" NUMERIC(18, 4) NOT NULL');
    expect(sql).toContain('"ratio" DOUBLE PRECISION');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    const pb = JSON.parse(files['pocketbase/pb_schema.json']);
    expect(pb[0].listRule).toContain('@request.auth.id != ""');
  });

  it('G8–G11 (React 19, Angular 19, Vue 3.5, Svelte 5): fixes Angular className, Vue missing store, and React strict tsconfig', () => {
    const react = generateModernFrontendProject(sampleTables, { framework: 'REACT_19' });
    expect(JSON.parse(react['tsconfig.json']).compilerOptions.strict).toBe(true);
    expect(react['src/main.tsx']).toContain('App');

    const angular = generateModernFrontendProject(sampleTables, { framework: 'ANGULAR_19' });
    expect(angular['src/app/app.component.ts']).not.toContain('className=');
    expect(angular['src/app/app.component.ts']).toContain('class="p-6"');

    const vue = generateModernFrontendProject(sampleTables, { framework: 'VUE_35' });
    expect(vue['src/stores/main.ts']).toContain('useMainStore');
    expect(vue['src/App.vue']).toContain("from './stores/main'");

    const svelte = generateModernFrontendProject(sampleTables, { framework: 'SVELTE_5' });
    expect(svelte['src/App.svelte']).toContain('$state(0)');
  });

  it('G12 (WordPress Plugin) & G13 (Nextcloud OCP App): generate non-empty plugin/app manifests and PHP files', () => {
    const wp = generateWordPressPlugin(sampleTables);
    expect(wp.length).toBeGreaterThanOrEqual(4);
    expect(wp.some((f) => f.content.includes("if (!defined('ABSPATH'))"))).toBe(true);

    const nc = generateNextcloudApp(sampleTables);
    expect(nc.some((f) => f.path === 'appinfo/info.xml')).toBe(true);
    expect(nc.some((f) => f.path === 'appinfo/routes.php')).toBe(true);
    expect(nc.some((f) => f.path === 'lib/Controller/OrderController.php')).toBe(true);
  });

  it('G14 (Strapi v5) & G15 (Directus 10): fix better-sqlite3 typo, decimal mapping, and remove hardcoded secrets', () => {
    const strapi = generateStrapiV5Project(sampleTables, sampleRels, { projectName: 'AuditStrapi' });
    const pkg = JSON.parse(strapi['package.json']);
    expect(pkg.dependencies['better-sqlite3']).toBeTruthy();
    expect(pkg.dependencies.better_sqlite3).toBeUndefined();
    expect(strapi['config/server.js']).toContain("'127.0.0.1'");
    expect(strapi['config/server.js']).not.toContain("['key1', 'key2']");

    const strapiSchema = JSON.parse(strapi['src/api/order/content-types/order/schema.json']);
    expect(strapiSchema.attributes.amount.type).toBe('decimal');
    expect(strapiSchema.attributes.price.type).toBe('decimal');
    expect(strapiSchema.attributes.ratio.type).toBe('float');

    const directus = generateDirectusProject(sampleTables, sampleRels, { projectName: 'AuditDirectus' });
    const snap = JSON.parse(directus['directus-schema-snapshot.json']);
    const amountField = snap.fields.find((f: any) => f.field === 'amount');
    const ratioField = snap.fields.find((f: any) => f.field === 'ratio');
    expect(amountField.type).toBe('decimal');
    expect(ratioField.type).toBe('float');
    expect(directus['docker-compose.yml']).not.toContain('dbs-password-123');
    expect(directus['docker-compose.yml']).toContain('${DIRECTUS_ADMIN_PASSWORD:?Set DIRECTUS_ADMIN_PASSWORD}');
  });

  it('G16 (OpenAPI / Docker / CI-CD): removes || true from CI, avoids hardcoded DB password, and types OpenAPI decimals', () => {
    const devops = generateDevOpsArtifacts('AuditApp', sampleTables);
    expect(devops['.github/workflows/ci-cd.yml']).not.toContain('|| true');
    expect(devops['docker-compose.yml']).not.toContain('POSTGRES_PASSWORD: postgres');
    expect(devops['docker-compose.yml']).toContain('${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}');

    const oa = JSON.parse(devops['openapi.json']);
    const props = oa.paths['/api/orders'].post.requestBody.content['application/json'].schema.properties;
    expect(props.id.type).toBe('integer');
    expect(props.amount).toEqual({ type: 'string', format: 'decimal' });
    expect(props.price).toEqual({ type: 'string', format: 'decimal' });
    expect(props.ratio.type).toBe('number');
    expect(props.active.type).toBe('boolean');
  });
});
