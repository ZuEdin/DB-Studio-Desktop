import { Buffer } from 'buffer';

// Workers do not inherit the browser shims installed by index.html.
// Initialize these before importing mdb-reader and its stream dependencies.
Object.assign(globalThis, {
  Buffer,
  global: globalThis,
  process: {
    browser: true, env: {}, versions: {}, version: 'v18.0.0', cwd: () => '/',
    nextTick: (fn: (...args: unknown[]) => void, ...args: unknown[]) => queueMicrotask(() => fn(...args)),
  },
});
