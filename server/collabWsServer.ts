import type { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { verifyJwt } from "./security";

export interface CollabPeerState {
  connectionId: string;
  userId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  currentAction: string;
  isOnline: boolean;
  verified: boolean;
  lastSeen: number;
}

export interface ServerLockInfo {
  objectId: string;
  userId: string;
  userName: string;
  lockedAt: number;
}

interface RoomState {
  peers: Map<WebSocket, CollabPeerState>;
  locks: Map<string, ServerLockInfo>;
}

const PEER_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
];

function pickColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PEER_COLORS[hash % PEER_COLORS.length];
}

export function setupCollabWebSocket(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/collab" });
  const rooms = new Map<string, RoomState>();

  const getRoom = (projectId: string): RoomState => {
    const key = (projectId || "main").slice(0, 100);
    let room = rooms.get(key);
    if (!room) {
      room = { peers: new Map(), locks: new Map() };
      rooms.set(key, room);
    }
    return room;
  };

  const broadcastToRoom = (
    projectId: string,
    payload: Record<string, any>,
    exclude?: WebSocket
  ) => {
    const room = rooms.get(projectId);
    if (!room) return;
    const raw = JSON.stringify(payload);
    for (const [client] of room.peers) {
      if (client !== exclude && client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const serializePeers = (room: RoomState): CollabPeerState[] => {
    return Array.from(room.peers.values());
  };

  wss.on("connection", (ws, req) => {
    const parsedUrl = new URL(req.url || "/ws/collab", "http://localhost");
    const token = parsedUrl.searchParams.get("token") || "";
    let currentProjectId = parsedUrl.searchParams.get("projectId") || "main";
    const verifiedUser = token ? verifyJwt(token) : null;

    const connectionId = `ws_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    const initialUserId = verifiedUser?.sub || connectionId;
    const initialName =
      verifiedUser?.name ||
      parsedUrl.searchParams.get("userName") ||
      "Gast-Bearbeiter";

    const peer: CollabPeerState = {
      connectionId,
      userId: initialUserId,
      name: initialName.slice(0, 80),
      color: pickColor(initialUserId),
      x: 120,
      y: 120,
      currentAction: "Verbunden",
      isOnline: true,
      verified: Boolean(verifiedUser),
      lastSeen: Date.now(),
    };

    const joinRoom = (nextProjectId: string) => {
      const prevRoom = rooms.get(currentProjectId);
      if (prevRoom && prevRoom.peers.has(ws)) {
        prevRoom.peers.delete(ws);
        broadcastToRoom(currentProjectId, {
          type: "peer:left",
          projectId: currentProjectId,
          connectionId: peer.connectionId,
          userId: peer.userId,
        });
      }

      currentProjectId = (nextProjectId || "main").slice(0, 100);
      const room = getRoom(currentProjectId);
      room.peers.set(ws, peer);

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "room:state",
            projectId: currentProjectId,
            selfConnectionId: peer.connectionId,
            peers: serializePeers(room),
            locks: Object.fromEntries(room.locks.entries()),
          })
        );
      }

      broadcastToRoom(
        currentProjectId,
        {
          type: "peer:joined",
          projectId: currentProjectId,
          peer,
        },
        ws
      );
    };

    joinRoom(currentProjectId);

    ws.on("message", (rawData) => {
      let msg: any;
      try {
        const text = typeof rawData === "string" ? rawData : rawData.toString("utf8");
        if (text.length > 100_000) return;
        msg = JSON.parse(text);
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== "string") return;
      peer.lastSeen = Date.now();
      const room = getRoom(currentProjectId);

      switch (msg.type) {
        case "join": {
          if (typeof msg.userName === "string" && msg.userName.trim() && !verifiedUser) {
            peer.name = msg.userName.trim().slice(0, 80);
          }
          if (typeof msg.userId === "string" && msg.userId.trim() && !verifiedUser) {
            peer.userId = msg.userId.trim().slice(0, 80);
            peer.color = pickColor(peer.userId);
          }
          if (typeof msg.currentAction === "string") {
            peer.currentAction = msg.currentAction.slice(0, 120);
          }
          joinRoom(typeof msg.projectId === "string" ? msg.projectId : currentProjectId);
          break;
        }
        case "cursor:move": {
          if (typeof msg.x === "number" && Number.isFinite(msg.x)) {
            peer.x = Math.round(msg.x);
          }
          if (typeof msg.y === "number" && Number.isFinite(msg.y)) {
            peer.y = Math.round(msg.y);
          }
          if (typeof msg.currentAction === "string") {
            peer.currentAction = msg.currentAction.slice(0, 120);
          }
          broadcastToRoom(
            currentProjectId,
            {
              type: "cursor:update",
              projectId: currentProjectId,
              connectionId: peer.connectionId,
              userId: peer.userId,
              name: peer.name,
              color: peer.color,
              x: peer.x,
              y: peer.y,
              currentAction: peer.currentAction,
            },
            ws
          );
          break;
        }
        case "presence:update": {
          if (typeof msg.currentAction === "string") {
            peer.currentAction = msg.currentAction.slice(0, 120);
          }
          broadcastToRoom(
            currentProjectId,
            {
              type: "presence:update",
              projectId: currentProjectId,
              peer,
            },
            ws
          );
          break;
        }
        case "lock:acquire": {
          const objectId = String(msg.objectId || "").trim().slice(0, 120);
          if (!objectId) break;
          const existing = room.locks.get(objectId);
          const granted = !existing || existing.userId === peer.userId;
          const lock: ServerLockInfo = granted
            ? {
                objectId,
                userId: peer.userId,
                userName: peer.name,
                lockedAt: Date.now(),
              }
            : existing!;

          if (granted) {
            room.locks.set(objectId, lock);
            broadcastToRoom(currentProjectId, {
              type: "lock:updated",
              projectId: currentProjectId,
              objectId,
              lock,
            });
          }

          ws.send(
            JSON.stringify({
              type: "lock:result",
              requestId: msg.requestId || null,
              objectId,
              granted,
              lock,
            })
          );
          break;
        }
        case "lock:release": {
          const objectId = String(msg.objectId || "").trim().slice(0, 120);
          if (!objectId) break;
          const existing = room.locks.get(objectId);
          if (existing && existing.userId === peer.userId) {
            room.locks.delete(objectId);
            broadcastToRoom(currentProjectId, {
              type: "lock:updated",
              projectId: currentProjectId,
              objectId,
              lock: null,
            });
          }
          break;
        }
        case "schema:sync": {
          broadcastToRoom(
            currentProjectId,
            {
              type: "schema:sync",
              projectId: currentProjectId,
              userId: peer.userId,
              userName: peer.name,
              action: String(msg.action || "update").slice(0, 80),
              summary: String(msg.summary || "").slice(0, 240),
              timestamp: Date.now(),
            },
            ws
          );
          break;
        }
        case "ping": {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "pong", timestamp: Date.now() }));
          }
          break;
        }
      }
    });

    ws.on("close", () => {
      const room = rooms.get(currentProjectId);
      if (!room) return;
      room.peers.delete(ws);

      // Release locks held by this user if they have no remaining active socket in room
      const userStillPresent = Array.from(room.peers.values()).some(
        (p) => p.userId === peer.userId
      );
      if (!userStillPresent) {
        for (const [objId, lock] of room.locks.entries()) {
          if (lock.userId === peer.userId) {
            room.locks.delete(objId);
            broadcastToRoom(currentProjectId, {
              type: "lock:updated",
              projectId: currentProjectId,
              objectId: objId,
              lock: null,
            });
          }
        }
      }

      broadcastToRoom(currentProjectId, {
        type: "peer:left",
        projectId: currentProjectId,
        connectionId: peer.connectionId,
        userId: peer.userId,
      });

      if (room.peers.size === 0 && room.locks.size === 0) {
        rooms.delete(currentProjectId);
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, 30_000);

  wss.on("close", () => {
    clearInterval(heartbeat);
  });

  return wss;
}
