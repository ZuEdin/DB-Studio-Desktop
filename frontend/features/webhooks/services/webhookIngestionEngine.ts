import { Table } from '../../../types/index';
import { getApiUrl } from '../../../stores/useConfigStore';
import { getAuthHeaders } from '../../../stores/useAuthStore';
import { validatePayloadAgainstTable, ValidationResult } from './payloadValidator';

export interface WebhookEndpoint {
  id: string;
  name: string;
  provider: 'stripe' | 'github' | 'shopify' | 'custom' | 'zapier' | 'n8n';
  eventTopic: string;
  targetTableId?: string;
  secretToken: string;
  autoInsert: boolean;
  active: boolean;
  samplePayload: Record<string, any>;
  jsonSchema?: Record<string, any>;
}

export interface IngestionLogEntry {
  id: string;
  hookId?: string;
  timestamp: string;
  endpointName: string;
  provider: string;
  status: 'QUEUED' | 'PROCESSED' | 'SUCCESS' | 'VALIDATION_FAILED' | 'REJECTED';
  signatureValid?: boolean;
  durationMs: number;
  payload: Record<string, any>;
  validationResult: ValidationResult;
  insertedId?: string | number;
  error?: string;
}

export function getDefaultWebhookEndpoints(tables: Table[] = []): WebhookEndpoint[] {
  const defaultTable = tables[0]?.id;

  return [
    {
      id: 'ep_stripe_charge',
      name: 'Stripe Payment Ingestion',
      provider: 'stripe',
      eventTopic: 'payment_intent.succeeded',
      targetTableId: defaultTable,
      secretToken: 'whsec_test_51MzQ849201948',
      autoInsert: true,
      active: true,
      jsonSchema: { type: 'object', required: ['id', 'type'] },
      samplePayload: {
        id: 'evt_3Mjjkw2eZvKYlo2C0Q6v3p2A',
        object: 'event',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: 'pi_3Mjjkw2eZvKYlo2C0Q6v3p2A',
            amount: 14900,
            currency: 'eur',
            customer: 'cus_N624a9vL0k',
            status: 'succeeded',
            metadata: {
              order_id: '1042',
              customer_name: 'Max Mustermann Bau GmbH',
            },
          },
        },
      },
    },
    {
      id: 'ep_github_ci',
      name: 'GitHub Webhook Deployment',
      provider: 'github',
      eventTopic: 'push',
      targetTableId: defaultTable,
      secretToken: 'gh_webhook_secret_x99a',
      autoInsert: false,
      active: true,
      jsonSchema: { type: 'object', required: ['ref'] },
      samplePayload: {
        ref: 'refs/heads/main',
        repository: {
          name: 'db-studio-enterprise-backend',
          full_name: 'enterprise/db-studio-backend',
        },
        pusher: {
          name: 'lead-dev',
          email: 'dev@enterprise-bau.de',
        },
        head_commit: {
          id: 'b7a94f1c',
          message: 'feat(db): update migration schema v3.0',
          timestamp: new Date().toISOString(),
        },
      },
    },
    {
      id: 'ep_custom_bau',
      name: 'Baudokumentation Sensor / App',
      provider: 'custom',
      eventTopic: 'construction.daily_log',
      targetTableId: defaultTable,
      secretToken: 'custom_sec_bau_2026',
      autoInsert: true,
      active: true,
      jsonSchema: { type: 'object', required: ['baustelle_id'] },
      samplePayload: {
        baustelle_id: 'BS-2026-Berlin',
        projektleiter: 'Dipl.-Ing. Schmidt',
        temperatur_celsius: 18.5,
        wetter: 'Sonnig',
        fortschritt_prozent: 64.2,
        dokumentiert_am: new Date().toISOString().split('T')[0],
      },
    },
  ];
}

export async function computeClientHmacSha256(secret: string, bodyText: string): Promise<string> {
  if (!secret || typeof window === 'undefined' || !window.crypto?.subtle) return '';
  const enc = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await window.crypto.subtle.sign('HMAC', key, enc.encode(bodyText));
  const hex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

export function simulateWebhookIngestion(
  endpoint: WebhookEndpoint,
  rawPayload: Record<string, any>,
  tables: Table[]
): IngestionLogEntry {
  const startTime = performance.now();
  const targetTable = tables.find((t) => t.id === endpoint.targetTableId) || tables[0];

  let normalizedData = rawPayload;
  if (endpoint.provider === 'stripe' && rawPayload.data?.object) {
    const obj = rawPayload.data.object;
    normalizedData = { ...obj, ...(obj.metadata || {}) };
  }

  const validationResult = targetTable
    ? validatePayloadAgainstTable(normalizedData, targetTable)
    : { isValid: true, issues: [], mappedRecord: normalizedData, unmappedFields: [] };

  return {
    id: `ingest_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    hookId: endpoint.id,
    timestamp: new Date().toLocaleTimeString(),
    endpointName: endpoint.name,
    provider: endpoint.provider,
    status: validationResult.isValid ? 'SUCCESS' : 'VALIDATION_FAILED',
    durationMs: Math.round(performance.now() - startTime),
    payload: rawPayload,
    validationResult,
    insertedId: validationResult.isValid ? Math.floor(1000 + Math.random() * 9000) : undefined,
  };
}

export async function sendRealWebhookIngest(
  endpoint: WebhookEndpoint,
  rawJsonText: string,
  tables: Table[],
  overrideSignature?: string
): Promise<IngestionLogEntry> {
  const parsedPayload = JSON.parse(rawJsonText);
  const localTableCheck = simulateWebhookIngestion(endpoint, parsedPayload, tables);

  const signature =
    overrideSignature !== undefined
      ? overrideSignature
      : await computeClientHmacSha256(endpoint.secretToken, rawJsonText);

  const res = await fetch(getApiUrl(`/api/webhooks/ingest/${encodeURIComponent(endpoint.id)}`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(signature ? { 'X-DB-Studio-Signature': signature } : {}),
    },
    body: rawJsonText,
  });

  const data = await res.json();
  const serverIssues = Array.isArray(data.issues)
    ? data.issues
    : res.status === 401
      ? [{ field: 'signature', type: 'error' as const, message: data.error || 'HMAC-Signatur ungültig.' }]
      : [];

  const combinedIssues = [...serverIssues, ...localTableCheck.validationResult.issues];

  return {
    id: data.eventId || localTableCheck.id,
    hookId: endpoint.id,
    timestamp: new Date().toLocaleTimeString(),
    endpointName: endpoint.name,
    provider: endpoint.provider,
    status:
      res.status === 401
        ? 'REJECTED'
        : res.ok && localTableCheck.validationResult.isValid
          ? 'QUEUED'
          : 'VALIDATION_FAILED',
    signatureValid: res.status !== 401,
    durationMs: data.durationMs ?? localTableCheck.durationMs,
    payload: parsedPayload,
    validationResult: {
      ...localTableCheck.validationResult,
      isValid: res.ok && localTableCheck.validationResult.isValid,
      issues: combinedIssues,
      mappedRecord: data.mappedRecord || localTableCheck.validationResult.mappedRecord,
    },
    error: data.error,
  };
}

export async function fetchWebhookQueue(): Promise<IngestionLogEntry[]> {
  try {
    const res = await fetch(getApiUrl('/api/webhooks/queue'), { headers: getAuthHeaders() });
    if (!res.ok) return [];
    const items = await res.json();
    if (!Array.isArray(items)) return [];
    return items.map((item: any) => ({
      id: item.id,
      hookId: item.hookId,
      timestamp: item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : '',
      endpointName: item.endpointName || item.hookId,
      provider: item.provider || 'custom',
      status: item.status || 'QUEUED',
      signatureValid: item.signatureValid,
      durationMs: item.durationMs ?? 0,
      payload: item.payload || {},
      validationResult: {
        isValid: item.status === 'QUEUED' || item.status === 'PROCESSED',
        issues: item.issues || [],
        mappedRecord: item.mappedRecord || item.payload || {},
        unmappedFields: [],
      },
      error: item.error,
    }));
  } catch {
    return [];
  }
}

export async function ackWebhookQueueEvent(eventId: string): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl(`/api/webhooks/queue/${encodeURIComponent(eventId)}/ack`), {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
