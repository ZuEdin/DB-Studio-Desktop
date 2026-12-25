import { describe, expect, it } from 'vitest';
import type { CollaborationConfig } from '../types/backend';
import { hasChatServer } from '../services/chatAvailability';

const project = (collaboration?: CollaborationConfig) => ({
  projectId: 'test',
  backendConfig: { integrations: { collaboration } },
});

describe('team chat availability', () => {
  it('hides chat without an active project or an enabled server', () => {
    expect(hasChatServer({ projectId: null })).toBe(false);
    expect(hasChatServer(project())).toBe(false);
    expect(hasChatServer(project({ provider: 'none', serverUrl: 'https://example.com' }))).toBe(false);
    expect(hasChatServer(project({ provider: 'signalr', serverUrl: '  ' }))).toBe(false);
    expect(hasChatServer(project({ provider: 'socketio' }))).toBe(false);
  });

  it.each(['signalr', 'socketio'] as const)('shows chat for configured %s projects only', provider => {
    const active = project({ provider, serverUrl: 'https://example.com' });
    expect(hasChatServer(active)).toBe(true);
    expect(hasChatServer({ ...active, projectId: null })).toBe(false);
  });

  it('requires both a cluster and a key for Pusher', () => {
    expect(hasChatServer(project({ provider: 'pusher', serverUrl: 'eu' }))).toBe(false);
    expect(hasChatServer(project({ provider: 'pusher', serverUrl: 'eu', apiKey: 'example' }))).toBe(true);
  });
});
