import { getApiUrl } from '../../../stores/useConfigStore';
import { getAuthHeaders } from '../../../stores/useAuthStore';
import { GitBranch, RemoteConfig } from './types';

async function parseJsonResponse(res: Response): Promise<any> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Git API Fehler (${res.status})`);
  }
  return data;
}

export async function fetchGitRemoteConfig(projectId: string): Promise<Partial<RemoteConfig> | null> {
  try {
    const res = await fetch(getApiUrl(`/api/git/config?projectId=${encodeURIComponent(projectId)}`), {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function connectGitRemote(projectId: string, config: RemoteConfig) {
  const res = await fetch(getApiUrl('/api/git/connect'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      projectId,
      provider: config.provider,
      repoName: config.repoName,
      username: config.username,
      baseUrl: config.baseUrl,
      token: config.token,
      disconnect: !config.connected,
    }),
  });
  return parseJsonResponse(res);
}

export async function syncRemoteBranches(
  projectId: string,
  config: RemoteConfig,
  createBranch?: string,
  baseBranch?: string
): Promise<GitBranch[]> {
  const res = await fetch(getApiUrl('/api/git/branches'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      projectId,
      provider: config.provider,
      repoName: config.repoName,
      baseUrl: config.baseUrl,
      token: config.token,
      createBranch,
      baseBranch,
    }),
  });
  const data = await parseJsonResponse(res);
  return Array.isArray(data.branches) ? data.branches : [];
}

export async function pullFromRemote(projectId: string, config: RemoteConfig, branch: string) {
  const res = await fetch(getApiUrl('/api/git/pull'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      projectId,
      provider: config.provider,
      repoName: config.repoName,
      baseUrl: config.baseUrl,
      token: config.token,
      branch,
    }),
  });
  return parseJsonResponse(res);
}

export async function pushToRemote(
  projectId: string,
  config: RemoteConfig,
  branch: string,
  message: string,
  tables: any[],
  relationships: any[]
) {
  const res = await fetch(getApiUrl('/api/git/push'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      projectId,
      provider: config.provider,
      repoName: config.repoName,
      baseUrl: config.baseUrl,
      token: config.token,
      branch,
      message,
      tables,
      relationships,
    }),
  });
  return parseJsonResponse(res);
}

export async function createRemotePullRequest(
  projectId: string,
  config: RemoteConfig,
  title: string,
  description: string,
  sourceBranch: string,
  targetBranch: string
) {
  const res = await fetch(getApiUrl('/api/git/pr'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      projectId,
      provider: config.provider,
      repoName: config.repoName,
      baseUrl: config.baseUrl,
      token: config.token,
      title,
      description,
      sourceBranch,
      targetBranch,
    }),
  });
  return parseJsonResponse(res);
}
