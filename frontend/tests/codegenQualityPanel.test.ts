import { describe, expect, it } from 'vitest';
import {
  evaluateQualityGateBrowserFallback,
  mapBackendConfigToRustStack,
} from '../services/nativeCodegenService';

describe('nativeCodegenService – Quality Gate & Stack Mapping (U2)', () => {
  it('maps backend language and frontend framework to RustCodegenStack', () => {
    expect(mapBackendConfigToRustStack('python', 'react')).toBe('python-react');
    expect(mapBackendConfigToRustStack('php', 'react')).toBe('laravel-react');
    expect(mapBackendConfigToRustStack('csharp', 'react')).toBe('dotnet-react');
    expect(mapBackendConfigToRustStack('nodejs')).toBe('node-vue');
    expect(mapBackendConfigToRustStack('node', 'vue')).toBe('node-vue');
    expect(mapBackendConfigToRustStack('node', 'angular')).toBe('node-angular');
  });

  it('does not certify a frontend build even when every browser indicator matches', () => {
    const files = [
      { path: 'README.md', content: '# Demo Project' },
      { path: '.env.example', content: 'PORT=5000' },
      { path: 'backend/main.py', content: 'from pydantic import BaseModel\n# /api/health' },
      { path: 'frontend/src/App.tsx', content: 'export function App() { return null; }' },
      { path: 'tests/api.test.ts', content: 'expect(true).toBe(true);' },
    ];
    const report = evaluateQualityGateBrowserFallback('Demo', 'python-react', files);
    expect(report.status).toBe('WARN');
    expect(report.passedCount).toBe(report.totalCount);
    expect(report.scorePercent).toBe(100);
  });

  it('flags hardcoded secrets in browser fallback', () => {
    const files = [
      { path: 'backend/config.py', content: 'SECRET_KEY="supersecret"' },
    ];
    const report = evaluateQualityGateBrowserFallback('WeakDemo', 'python-react', files);
    const secretCriterion = report.criteria.find((c) => c.id === 'no_hardcoded_secrets');
    expect(secretCriterion?.passed).toBe(false);
    expect(report.status).not.toBe('PASS');
  });
});
