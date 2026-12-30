import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

describe('Block 5 (B10) – GeneratorPluginV1 Beispiel-Plugin (Go/Fiber)', () => {
  it('erfüllt das GeneratorPluginV1-Manifest und generiert deterministischen Code mit Generated/ vs Custom/', async () => {
    const pluginDir = resolve(__dirname, '../../examples/generator-plugin-go-fiber');
    const manifest = JSON.parse(readFileSync(resolve(pluginDir, 'dbstudio-generator.json'), 'utf8'));
    expect(manifest.apiVersion).toBe('1.0');
    expect(manifest.supportsIncrementalLayers).toBe(true);
    expect(manifest.supportsFailClosedAuth).toBe(true);

    const dbsp = JSON.parse(
      readFileSync(resolve(__dirname, '../../docs/education-projects/01_bibliothek.dbsp'), 'utf8')
    );

    const entryUrl = pathToFileURL(resolve(pluginDir, manifest.entryPoint)).href;
    const mod = await import(entryUrl);
    const run1 = mod.generate(dbsp);
    const run2 = mod.generate(dbsp);

    // 100% deterministic output
    expect(run1).toEqual(run2);
    expect(run1.some((f: any) => f.path === 'Generated/routes.go' && f.ownership === 'generated')).toBe(true);
    expect(run1.some((f: any) => f.path === 'Custom/business_rules.go' && f.ownership === 'custom_scaffold')).toBe(true);
    expect(run1.some((f: any) => f.path === '.env.example')).toBe(true);

    const routes = run1.find((f: any) => f.path === 'Generated/routes.go')!.content;
    expect(routes).toContain('/buecher');
    expect(routes).toContain('/leser');
    expect(routes).toContain('/ausleihen');
    expect(routes).toContain('JWT_SECRET');
    expect(routes).toContain('503');
  });
});
