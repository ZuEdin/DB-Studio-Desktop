import { describe, expect, it } from 'vitest';
import { formatRunnerLogsForExport, parseCompilerProgress, stripAnsi } from '../features/runner/runnerLogParser';

describe('runnerLogParser', () => {
  it('parses Cargo crate build ratio into authoritative percentage and activity', () => {
    const res = parseCompilerProgress([
      {
        stream: 'stderr',
        line: '\x1b[1m\x1b[96m   Building\x1b[0m [=========> ] 176/352: wry, tauri-runtime',
        timestampMs: 1000,
      },
    ]);
    expect(res.isAuthoritativePercent).toBe(true);
    expect(res.percent).toBe(57);
    expect(res.phase).toBe('Cargo Build');
    expect(res.activity).toContain('176/352');
    expect(res.activity).toContain('wry, tauri-runtime');
    expect(res.recentLines[0]).not.toContain('\x1b[');
  });

  it('tracks .NET restore, build, and server listening stages', () => {
    const res = parseCompilerProgress([
      { stream: 'stdout', line: 'Determining projects to restore...', timestampMs: 1000 },
      { stream: 'stdout', line: 'Restore succeeded.', timestampMs: 2000 },
      { stream: 'stdout', line: 'Build succeeded.', timestampMs: 3000 },
      { stream: 'stdout', line: 'Now listening on: http://[::]:5000', timestampMs: 4000 },
    ]);
    expect(res.percent).toBe(96);
    expect(res.phase).toBe('.NET Server');
    expect(res.recentLines).toHaveLength(3);
  });

  it('formats server and browser logs cleanly for diagnostic export', () => {
    const text = formatRunnerLogsForExport({
      projectName: 'TestVerein',
      targetDir: 'C:\\_dbstudiotests',
      url: 'http://localhost:5174',
      port: 5174,
      phase: 'Cargo Build',
      message: 'Kompiliere Rust-Crates (10/100)…',
      error: 'Build failed',
      serverLogs: [{ stream: 'stderr', line: '\x1b[31merror: boom\x1b[0m', timestampMs: 1700000000000 }],
      browserLogs: [{ level: 'error', message: 'TypeError: x is undefined', source: 'app.js:12', timestampMs: 1700000001000 }],
    });
    expect(text).toContain('Project     : TestVerein');
    expect(text).toContain('[stderr] error: boom');
    expect(text).not.toContain('\x1b[');
    expect(text).toContain('[ERROR] (app.js:12) TypeError: x is undefined');
    expect(stripAnsi('\x1b[31mred\x1b[0m')).toBe('red');
  });
});
