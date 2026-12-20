import { Collaborator, LockInfo } from '../types/index';
import { getApiUrl } from '../stores/useConfigStore';
import { useAuthStore } from '../stores/useAuthStore';

export interface RemoteCursorState {
  connectionId: string;
  userId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  currentAction?: string;
}

export interface SchemaSyncEvent {
  projectId: string;
  userId: string;
  userName: string;
  action: string;
  summary: string;
  timestamp: number;
}

type PeersListener = (peers: Collaborator[]) => void;
type CursorsListener = (cursors: Record<string, RemoteCursorState>) => void;
type LocksListener = (locks: Record<string, LockInfo>) => void;
type SchemaSyncListener = (event: SchemaSyncEvent) => void;

class CollabSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private projectId = 'main';
  private currentUser: { id?: string; name?: string } = {};
  private selfConnectionId = '';
  private lastCursorSentAt = 0;

  private peers: Collaborator[] = [];
  private cursors: Record<string, RemoteCursorState> = {};
  private locks: Record<string, LockInfo> = {};

  private peersListeners = new Set<PeersListener>();
  private cursorsListeners = new Set<CursorsListener>();
  private locksListeners = new Set<LocksListener>();
  private schemaListeners = new Set<SchemaSyncListener>();

  private pendingLocks = new Map<
    string,
    { resolve: (granted: boolean) => void; timer: ReturnType<typeof setTimeout> }
  >();

  private getWsUrl(): string {
    const httpBase = getApiUrl('/ws/collab');
    const url = httpBase.startsWith('http')
      ? new URL(httpBase)
      : new URL(httpBase, window.location.origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = useAuthStore.getState().accessToken;
    url.searchParams.set('projectId', this.projectId);
    if (this.currentUser.name) url.searchParams.set('userName', this.currentUser.name);
    if (token) url.searchParams.set('token', token);
    return url.toString();
  }

  public connect(projectId: string, user?: { id?: string; name?: string; displayName?: string } | null): void {
    const nextProject = projectId || 'main';
    const nextName = user?.displayName || user?.name || 'Ich';
    const nextId = user?.id || 'local_user';

    const roomChanged = nextProject !== this.projectId;
    this.projectId = nextProject;
    this.currentUser = { id: nextId, name: nextName };

    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (roomChanged) {
        this.send({
          type: 'join',
          projectId: this.projectId,
          userId: this.currentUser.id,
          userName: this.currentUser.name,
        });
      }
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return;

    try {
      const socket = new WebSocket(this.getWsUrl());
      this.ws = socket;

      socket.onopen = () => {
        this.send({
          type: 'join',
          projectId: this.projectId,
          userId: this.currentUser.id,
          userName: this.currentUser.name,
        });
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        this.ws = null;
        if (!this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect(this.projectId, this.currentUser);
          }, 4000);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    } catch {
      // Fallback gracefully when running without browser WS
    }
  }

  private handleMessage(msg: any): void {
    switch (msg.type) {
      case 'room:state': {
        this.selfConnectionId = msg.selfConnectionId || '';
        const peerList: any[] = Array.isArray(msg.peers) ? msg.peers : [];
        this.peers = peerList.map((p) => ({
          id: p.userId,
          name: p.name,
          color: p.color || '#2563eb',
          isOnline: true,
          currentAction: p.currentAction || 'Aktiv im Projekt',
        }));

        const nextCursors: Record<string, RemoteCursorState> = {};
        for (const p of peerList) {
          if (p.connectionId && p.connectionId !== this.selfConnectionId) {
            nextCursors[p.connectionId] = {
              connectionId: p.connectionId,
              userId: p.userId,
              name: p.name,
              color: p.color || '#059669',
              x: p.x ?? 120,
              y: p.y ?? 120,
              currentAction: p.currentAction,
            };
          }
        }
        this.cursors = nextCursors;
        this.locks = msg.locks && typeof msg.locks === 'object' ? msg.locks : {};
        this.emitPeers();
        this.emitCursors();
        this.emitLocks();
        break;
      }
      case 'peer:joined': {
        const p = msg.peer;
        if (!p) break;
        if (!this.peers.some((existing) => existing.id === p.userId)) {
          this.peers = [
            ...this.peers,
            {
              id: p.userId,
              name: p.name,
              color: p.color || '#059669',
              isOnline: true,
              currentAction: p.currentAction || 'Verbunden',
            },
          ];
          this.emitPeers();
        }
        if (p.connectionId && p.connectionId !== this.selfConnectionId) {
          this.cursors = {
            ...this.cursors,
            [p.connectionId]: {
              connectionId: p.connectionId,
              userId: p.userId,
              name: p.name,
              color: p.color || '#059669',
              x: p.x ?? 120,
              y: p.y ?? 120,
              currentAction: p.currentAction,
            },
          };
          this.emitCursors();
        }
        break;
      }
      case 'peer:left': {
        if (msg.connectionId && this.cursors[msg.connectionId]) {
          const copy = { ...this.cursors };
          delete copy[msg.connectionId];
          this.cursors = copy;
          this.emitCursors();
        }
        if (msg.userId) {
          this.peers = this.peers.filter((p) => p.id !== msg.userId);
          this.emitPeers();
        }
        break;
      }
      case 'cursor:update': {
        if (!msg.connectionId || msg.connectionId === this.selfConnectionId) break;
        this.cursors = {
          ...this.cursors,
          [msg.connectionId]: {
            connectionId: msg.connectionId,
            userId: msg.userId,
            name: msg.name,
            color: msg.color || '#059669',
            x: msg.x ?? 120,
            y: msg.y ?? 120,
            currentAction: msg.currentAction,
          },
        };
        this.emitCursors();
        break;
      }
      case 'lock:updated': {
        const nextLocks = { ...this.locks };
        if (msg.lock) {
          nextLocks[msg.objectId] = msg.lock;
        } else {
          delete nextLocks[msg.objectId];
        }
        this.locks = nextLocks;
        this.emitLocks();
        break;
      }
      case 'lock:result': {
        const pending = msg.requestId ? this.pendingLocks.get(msg.requestId) : null;
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingLocks.delete(msg.requestId);
          pending.resolve(Boolean(msg.granted));
        }
        break;
      }
      case 'schema:sync': {
        for (const listener of this.schemaListeners) {
          listener(msg as SchemaSyncEvent);
        }
        break;
      }
    }
  }

  private send(payload: Record<string, any>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public sendCursor(x: number, y: number, currentAction?: string): void {
    const now = Date.now();
    if (now - this.lastCursorSentAt < 50) return;
    this.lastCursorSentAt = now;
    this.send({ type: 'cursor:move', x, y, currentAction });
  }

  public broadcastSchemaSync(action: string, summary: string): void {
    this.send({ type: 'schema:sync', action, summary });
  }

  public getPeersSnapshot(): Collaborator[] {
    if (this.peers.length > 0) return this.peers;
    return [
      {
        id: this.currentUser.id || 'local_user',
        name: this.currentUser.name || 'Ich',
        color: '#2563eb',
        isOnline: true,
        currentAction: 'Aktiv im Projekt',
      },
    ];
  }

  public getLock(objectId: string): LockInfo | null {
    return this.locks[objectId] || null;
  }

  public async acquireLock(objectId: string, userId: string): Promise<boolean> {
    const existing = this.locks[objectId];
    if (existing && existing.userId !== userId) return false;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.locks = {
        ...this.locks,
        [objectId]: { objectId, userId, userName: this.currentUser.name || 'Ich', lockedAt: Date.now() },
      };
      this.emitLocks();
      return true;
    }

    const requestId = `lk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pendingLocks.delete(requestId);
        resolve(true);
      }, 1500);
      this.pendingLocks.set(requestId, { resolve, timer });
      this.send({ type: 'lock:acquire', requestId, objectId });
    });
  }

  public releaseLock(objectId: string, userId: string): void {
    if (this.locks[objectId]?.userId === userId) {
      const next = { ...this.locks };
      delete next[objectId];
      this.locks = next;
      this.emitLocks();
    }
    this.send({ type: 'lock:release', objectId });
  }

  public subscribePeers(fn: PeersListener): () => void {
    this.peersListeners.add(fn);
    fn(this.getPeersSnapshot());
    return () => this.peersListeners.delete(fn);
  }
  public subscribeCursors(fn: CursorsListener): () => void {
    this.cursorsListeners.add(fn);
    fn(this.cursors);
    return () => this.cursorsListeners.delete(fn);
  }
  public subscribeLocks(fn: LocksListener): () => void {
    this.locksListeners.add(fn);
    fn(this.locks);
    return () => this.locksListeners.delete(fn);
  }
  public subscribeSchemaSync(fn: SchemaSyncListener): () => void {
    this.schemaListeners.add(fn);
    return () => this.schemaListeners.delete(fn);
  }
  private emitPeers() { const s = this.getPeersSnapshot(); for (const fn of this.peersListeners) fn(s); }
  private emitCursors() { for (const fn of this.cursorsListeners) fn(this.cursors); }
  private emitLocks() { for (const fn of this.locksListeners) fn(this.locks); }
}

export const collabSocketService = new CollabSocketClient();
