import fs from "fs";
import { DATA_DIR } from "./utils";
import { resolveConfinedPath } from "./security";

export interface StoredUserRecord {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "MANAGER" | "MEMBER" | "VIEWER";
  passwordHash: string;
  createdAt: number;
}

export interface ClaimedAdminRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: number;
}

export interface StoredSmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  passEncrypted: string;
  from: string;
}

export interface StoredWebhookEndpoint {
  id: string;
  name: string;
  provider: string;
  eventTopic: string;
  targetTableId?: string;
  secretEncrypted: string;
  autoInsert: boolean;
  active: boolean;
  jsonSchema?: Record<string, any>;
}

export interface StoredWebhookEvent {
  id: string;
  hookId: string;
  endpointName: string;
  provider: string;
  timestamp: string;
  status: "QUEUED" | "PROCESSED" | "VALIDATION_FAILED" | "REJECTED";
  signatureValid: boolean;
  durationMs: number;
  payload: Record<string, any>;
  mappedRecord?: Record<string, any>;
  issues?: Array<{ field: string; type: string; message: string }>;
  error?: string;
}

export interface StoredGitRemoteConfig {
  projectId: string;
  provider: "github" | "gitlab";
  repoName: string;
  username: string;
  baseUrl?: string;
  tokenEncrypted: string;
  connected: boolean;
  updatedAt: number;
}

export interface PersistedServerData {
  version: number;
  claimedAdmin: ClaimedAdminRecord | null;
  registeredUsers: StoredUserRecord[];
  teamProjects: any[];
  teamMembers: any[];
  chatMessages: any[];
  serverProjectsStore: any[];
  isAdConfigured: boolean;
  smtpConfig?: StoredSmtpConfig | null;
  webhookEndpoints?: StoredWebhookEndpoint[];
  webhookQueue?: StoredWebhookEvent[];
  gitRemotes?: Record<string, StoredGitRemoteConfig>;
  sqlSyncHistoryLogs: Array<{
    timestamp: string;
    action: string;
    details: string;
    status: string;
  }>;
}

const STORE_FILENAME = "server_store.json";
const STORE_TMP_FILENAME = "server_store.json.tmp";

function getStorePath(): string {
  return resolveConfinedPath(DATA_DIR, STORE_FILENAME);
}

function getTempStorePath(): string {
  return resolveConfinedPath(DATA_DIR, STORE_TMP_FILENAME);
}

export function loadPersistedServerData(): Partial<PersistedServerData> | null {
  try {
    const filePath = getStorePath();
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as Partial<PersistedServerData>;
  } catch (err) {
    console.error("[Persistence] Fehler beim Laden von server_store.json:", err);
    return null;
  }
}

export function savePersistedServerData(data: PersistedServerData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const sanitizedUsers: StoredUserRecord[] = (data.registeredUsers || [])
      .filter((u) => u && u.email && u.passwordHash)
      .map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash: u.passwordHash,
        createdAt: u.createdAt || Date.now()
      }));

    const payload: PersistedServerData = {
      version: 1,
      claimedAdmin: data.claimedAdmin,
      registeredUsers: sanitizedUsers,
      teamProjects: data.teamProjects || [],
      teamMembers: data.teamMembers || [],
      chatMessages: (data.chatMessages || []).slice(-500),
      serverProjectsStore: data.serverProjectsStore || [],
      isAdConfigured: Boolean(data.isAdConfigured),
      smtpConfig: data.smtpConfig ?? null,
      webhookEndpoints: (data.webhookEndpoints || []).slice(-100),
      webhookQueue: (data.webhookQueue || []).slice(0, 200),
      gitRemotes: data.gitRemotes || {},
      sqlSyncHistoryLogs: (data.sqlSyncHistoryLogs || []).slice(-200)
    };

    const tmpPath = getTempStorePath();
    const finalPath = getStorePath();
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: "utf-8", mode: 0o600 });
    fs.renameSync(tmpPath, finalPath);
  } catch (err) {
    console.error("[Persistence] Fehler beim Speichern von server_store.json:", err);
  }
}
