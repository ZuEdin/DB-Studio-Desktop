import { Project, Collaborator, LockInfo } from '../types/index';
import { DbType } from '../types/index';
import { getApiUrl } from '../stores/useConfigStore';
import { getAuthHeaders } from '../stores/useAuthStore';
import { collabSocketService } from './collabSocketService';

// SERVICE: Interaction with DB Studio Pro Server, WebSocket Collaboration & Git Proxy API
export const cloudService = {
  async getProjects(): Promise<Project[]> {
    try {
      const res = await fetch(getApiUrl('/api/team/projects'), { headers: getAuthHeaders() });
      if (res.ok) {
        const teamProjs = await res.json();
        if (Array.isArray(teamProjs) && teamProjs.length > 0) {
          return teamProjs.map((tp: any) => ({
            id: tp.id || 'proj_' + Math.random().toString(36).substring(2, 7),
            name: tp.name || 'Unbenanntes Cloud-Projekt',
            lastModified: tp.created || Date.now(),
            isCloud: true,
            owner: tp.owner || 'Team Owner',
            collaborators: tp.teamMembers ? tp.teamMembers.map((m: any) => m.name) : [],
            data: tp.data || {
              tables: [],
              queries: [],
              reports: [],
              forms: [],
              relationships: [],
              layout: [],
              tableGroups: [],
              backendConfig: {
                language: 'dotnet',
                dbType: DbType.SQL,
                projectName: (tp.name || 'CloudProj').replace(/\s+/g, ''),
                port: 5000,
                backendVersion: '10.0',
                dbConnection: '',
                useSwagger: true,
                frontendFramework: 'react',
              },
            },
          }));
        }
      }
    } catch (e) {
      console.warn('Backend team projects fetch failed:', e);
    }
    return [];
  },

  async createProject(project: Project): Promise<Project> {
    try {
      const ownerName = project.owner || 'Project Owner';
      const rawEmail = (project as any).ownerEmail || (project.owner?.includes('@') ? project.owner : undefined);
      const ownerEmail =
        rawEmail && rawEmail.includes('@') && rawEmail.includes('.')
          ? rawEmail
          : `${ownerName.toLowerCase().replace(/[^a-z0-9.]/g, '')}@firma.de`;
      const res = await fetch(getApiUrl('/api/team/projects'), {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: project.id,
          name: project.name,
          description: 'Echtes Team Cloud Projekt',
          dbType: project.data?.backendConfig?.dbType || 'SQLite',
          language: project.data?.backendConfig?.language || 'csharp',
          isCloud: project.isCloud ? 1 : 0,
          ownerId: ownerName,
          ownerName,
          ownerEmail,
          data: project.data,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        return {
          ...project,
          id: created.id || project.id,
          owner: created.owner || ownerName,
        };
      }
    } catch (e) {
      console.warn('Failed to post project to /api/team/projects:', e);
    }
    return project;
  },

  async deleteProject(id: string): Promise<boolean> {
    try {
      const res = await fetch(getApiUrl(`/api/team/projects/${id}`), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      return res.ok;
    } catch (e) {
      console.warn(`Failed to delete project ${id}:`, e);
      return false;
    }
  },

  async pushToGit(projectId: string, files: any[], commitMessage: string, branch = 'main'): Promise<boolean> {
    const res = await fetch(getApiUrl('/api/git/push'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ projectId, branch, message: commitMessage, tables: files, relationships: [] }),
    });
    return res.ok;
  },

  getCollaborators(
    projectId: string,
    currentUser?: { id?: string; name?: string; displayName?: string; email?: string } | null
  ): Collaborator[] {
    collabSocketService.connect(projectId, currentUser);
    return collabSocketService.getPeersSnapshot();
  },

  async checkLock(objectId: string): Promise<LockInfo | null> {
    return collabSocketService.getLock(objectId);
  },

  async acquireLock(objectId: string, userId: string): Promise<boolean> {
    return collabSocketService.acquireLock(objectId, userId);
  },

  async releaseLock(objectId: string, userId: string): Promise<void> {
    collabSocketService.releaseLock(objectId, userId);
  },
};
