import type { CollaborationConfig } from '../types/backend';

export function hasChatServer(project: {
  projectId: string | null;
  backendConfig?: { integrations?: { collaboration?: CollaborationConfig } } | null;
}) {
  const chat = project.backendConfig?.integrations?.collaboration;
  if (!project.projectId || !chat?.serverUrl?.trim()) return false;
  if (chat.provider === 'pusher') return Boolean(chat.apiKey?.trim());
  return chat.provider === 'signalr' || chat.provider === 'socketio';
}
