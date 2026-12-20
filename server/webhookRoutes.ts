import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import {
  decryptSecret,
  encryptSecret,
  maskSecretValue,
  requireAdmin,
  requireAuth,
  timingSafeStringEqual,
} from "./security";
import { StoredWebhookEndpoint, StoredWebhookEvent } from "./persistence";
import { persistServerState, state } from "./state";

export const webhookRouter = Router();

function ensureDefaultWebhookEndpoints(): void {
  if (state.webhookEndpoints.length > 0) return;
  state.webhookEndpoints = [
    {
      id: "ep_stripe_charge",
      name: "Stripe Payment Ingestion",
      provider: "stripe",
      eventTopic: "payment_intent.succeeded",
      secretEncrypted: encryptSecret("whsec_test_51MzQ849201948"),
      autoInsert: true,
      active: true,
      jsonSchema: {
        type: "object",
        required: ["id", "type"],
        properties: {
          id: { type: "string" },
          type: { type: "string" },
        },
      },
    },
    {
      id: "ep_github_ci",
      name: "GitHub Webhook Deployment",
      provider: "github",
      eventTopic: "push",
      secretEncrypted: encryptSecret("gh_webhook_secret_x99a"),
      autoInsert: false,
      active: true,
      jsonSchema: {
        type: "object",
        required: ["ref"],
        properties: {
          ref: { type: "string" },
        },
      },
    },
    {
      id: "ep_custom_bau",
      name: "Baudokumentation Sensor / App",
      provider: "custom",
      eventTopic: "construction.daily_log",
      secretEncrypted: encryptSecret("custom_sec_bau_2026"),
      autoInsert: true,
      active: true,
      jsonSchema: {
        type: "object",
        required: ["baustelle_id"],
        properties: {
          baustelle_id: { type: "string" },
          temperatur_celsius: { type: "number" },
        },
      },
    },
  ];
  persistServerState();
}

export function validateJsonSchema(
  payload: unknown,
  schema?: Record<string, any>
): Array<{ field: string; type: string; message: string }> {
  const issues: Array<{ field: string; type: string; message: string }> = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    issues.push({
      field: "$root",
      type: "error",
      message: "Webhook-Payload muss ein JSON-Objekt sein.",
    });
    return issues;
  }

  if (!schema || typeof schema !== "object") return issues;
  const obj = payload as Record<string, any>;

  if (Array.isArray(schema.required)) {
    for (const reqField of schema.required) {
      if (obj[reqField] === undefined || obj[reqField] === null || obj[reqField] === "") {
        issues.push({
          field: String(reqField),
          type: "error",
          message: `Pflichtfeld '${reqField}' gemäß JSON-Schema fehlt oder ist leer.`,
        });
      }
    }
  }

  if (schema.properties && typeof schema.properties === "object") {
    for (const [propName, propRule] of Object.entries<any>(schema.properties)) {
      const val = obj[propName];
      if (val === undefined || val === null) continue;
      const expected = propRule?.type;
      if (!expected) continue;
      if (expected === "number" && (typeof val !== "number" || Number.isNaN(val))) {
        issues.push({
          field: propName,
          type: "error",
          message: `Feld '${propName}' erwartet Typ 'number', erhalten: '${typeof val}'.`,
        });
      } else if (expected === "string" && typeof val !== "string") {
        issues.push({
          field: propName,
          type: "error",
          message: `Feld '${propName}' erwartet Typ 'string', erhalten: '${typeof val}'.`,
        });
      } else if (expected === "boolean" && typeof val !== "boolean") {
        issues.push({
          field: propName,
          type: "error",
          message: `Feld '${propName}' erwartet Typ 'boolean', erhalten: '${typeof val}'.`,
        });
      } else if (expected === "array" && !Array.isArray(val)) {
        issues.push({
          field: propName,
          type: "error",
          message: `Feld '${propName}' erwartet Typ 'array'.`,
        });
      } else if (expected === "object" && (typeof val !== "object" || Array.isArray(val))) {
        issues.push({
          field: propName,
          type: "error",
          message: `Feld '${propName}' erwartet Typ 'object'.`,
        });
      }
    }
  }

  return issues;
}

function verifyHmacSignature(req: Request, secret: string): boolean {
  if (!secret) return true;
  const rawBody: Buffer =
    (req as any).rawBody instanceof Buffer
      ? (req as any).rawBody
      : Buffer.from(JSON.stringify(req.body ?? {}));

  const sigHeader =
    (req.headers["x-db-studio-signature"] as string) ||
    (req.headers["x-hub-signature-256"] as string) ||
    (req.headers["x-webhook-signature"] as string) ||
    "";

  if (sigHeader) {
    const cleanSig = sigHeader.trim().replace(/^sha256=/i, "").toLowerCase();
    const expectedHex = crypto.createHmac("sha256", secret).update(rawBody).digest("hex").toLowerCase();
    return timingSafeStringEqual(cleanSig, expectedHex);
  }

  const secretHeader =
    (req.headers["x-webhook-secret"] as string) ||
    (req.headers["x-device-id"] as string) ||
    "";
  if (secretHeader) {
    return timingSafeStringEqual(secretHeader.trim(), secret);
  }

  return false;
}

function handleIngest(req: Request, res: Response): void {
  const startedAt = Date.now();
  ensureDefaultWebhookEndpoints();

  const hookId = String(req.params.hookId || "custom");
  const endpoint: StoredWebhookEndpoint =
    state.webhookEndpoints.find((ep) => ep.id === hookId || ep.provider === hookId) || {
      id: hookId,
      name: `Dynamic Hook (${hookId})`,
      provider: hookId,
      eventTopic: "webhook.ingest",
      secretEncrypted: "",
      autoInsert: false,
      active: true,
    };

  if (!endpoint.active) {
    res.status(403).json({ error: `Webhook-Endpunkt '${hookId}' ist deaktiviert.` });
    return;
  }

  const secret = decryptSecret(endpoint.secretEncrypted);
  const signatureValid = verifyHmacSignature(req, secret);

  if (!signatureValid) {
    const rejectedEvt: StoredWebhookEvent = {
      id: `evt_${crypto.randomUUID()}`,
      hookId,
      endpointName: endpoint.name,
      provider: endpoint.provider,
      timestamp: new Date().toISOString(),
      status: "REJECTED",
      signatureValid: false,
      durationMs: Date.now() - startedAt,
      payload: typeof req.body === "object" && req.body ? req.body : {},
      error: "HMAC-SHA256 Signaturprüfung fehlgeschlagen.",
    };
    state.webhookQueue.unshift(rejectedEvt);
    state.webhookQueue = state.webhookQueue.slice(0, 200);
    persistServerState();
    res.status(401).json({
      error: "Ungültige HMAC-Signatur.",
      eventId: rejectedEvt.id,
      status: "REJECTED",
    });
    return;
  }

  const payload = req.body;
  const schemaIssues = validateJsonSchema(payload, endpoint.jsonSchema);
  const isValid = !schemaIssues.some((i) => i.type === "error");

  const mappedRecord =
    endpoint.provider === "stripe" && payload?.data?.object
      ? { ...payload.data.object, ...(payload.data.object.metadata || {}) }
      : payload && typeof payload === "object"
        ? payload
        : {};

  const eventEntry: StoredWebhookEvent = {
    id: `evt_${crypto.randomUUID()}`,
    hookId,
    endpointName: endpoint.name,
    provider: endpoint.provider,
    timestamp: new Date().toISOString(),
    status: isValid ? "QUEUED" : "VALIDATION_FAILED",
    signatureValid: true,
    durationMs: Date.now() - startedAt,
    payload: typeof payload === "object" && payload ? payload : {},
    mappedRecord,
    issues: schemaIssues,
  };

  state.webhookQueue.unshift(eventEntry);
  state.webhookQueue = state.webhookQueue.slice(0, 200);
  persistServerState();

  res.status(isValid ? 202 : 422).json({
    accepted: isValid,
    eventId: eventEntry.id,
    hookId,
    status: eventEntry.status,
    signatureValid: true,
    issues: schemaIssues,
    mappedRecord,
    durationMs: eventEntry.durationMs,
  });
}

// Public inbound webhook ingestion endpoints (authenticated via HMAC-SHA256 per endpoint)
webhookRouter.post("/ingest/:hookId", handleIngest);
webhookRouter.post("/inbound/:hookId", handleIngest);

// Protected management & queue endpoints
webhookRouter.get("/endpoints", requireAuth, (_req, res) => {
  ensureDefaultWebhookEndpoints();
  res.json(
    state.webhookEndpoints.map((ep) => ({
      ...ep,
      secretToken: maskSecretValue(decryptSecret(ep.secretEncrypted)),
      secretEncrypted: undefined,
    }))
  );
});

webhookRouter.post("/endpoints", requireAdmin, (req, res) => {
  ensureDefaultWebhookEndpoints();
  const { id, name, provider, eventTopic, targetTableId, secretToken, autoInsert, active, jsonSchema } = req.body || {};
  if (!id || !name) {
    res.status(400).json({ error: "Endpunkt-ID und Name sind erforderlich." });
    return;
  }

  const existingIdx = state.webhookEndpoints.findIndex((ep) => ep.id === id);
  const prevEncrypted = existingIdx >= 0 ? state.webhookEndpoints[existingIdx].secretEncrypted : "";
  const nextSecretEncrypted =
    typeof secretToken === "string" && secretToken.length > 0 && !secretToken.includes("••")
      ? encryptSecret(secretToken)
      : prevEncrypted;

  const updated: StoredWebhookEndpoint = {
    id: String(id).trim(),
    name: String(name).trim(),
    provider: String(provider || "custom").trim(),
    eventTopic: String(eventTopic || "custom.event").trim(),
    targetTableId: typeof targetTableId === "string" ? targetTableId : undefined,
    secretEncrypted: nextSecretEncrypted,
    autoInsert: Boolean(autoInsert),
    active: active !== false,
    jsonSchema: jsonSchema && typeof jsonSchema === "object" ? jsonSchema : undefined,
  };

  if (existingIdx >= 0) {
    state.webhookEndpoints[existingIdx] = updated;
  } else {
    state.webhookEndpoints.push(updated);
  }
  persistServerState();

  res.json({
    success: true,
    endpoint: {
      ...updated,
      secretToken: maskSecretValue(decryptSecret(updated.secretEncrypted)),
      secretEncrypted: undefined,
    },
  });
});

webhookRouter.get("/queue", requireAuth, (_req, res) => {
  res.json(state.webhookQueue);
});

webhookRouter.post("/queue/:eventId/ack", requireAuth, (req, res) => {
  const evt = state.webhookQueue.find((e) => e.id === req.params.eventId);
  if (!evt) {
    res.status(404).json({ error: "Webhook-Event nicht in der Queue gefunden." });
    return;
  }
  evt.status = "PROCESSED";
  persistServerState();
  res.json({ success: true, event: evt });
});
