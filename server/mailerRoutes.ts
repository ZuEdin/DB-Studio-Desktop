import { Router } from "express";
import crypto from "crypto";
import fs from "fs";
import nodemailer from "nodemailer";
import { SENT_EMAILS_FILE } from "./utils";
import {
  MASKED_SECRET,
  decryptSecret,
  encryptSecret,
  maskSecretValue,
  requireAdmin,
  requireAuth,
  sanitizeDownloadFilename,
} from "./security";
import { persistServerState, state } from "./state";

export const mailerRouter = Router();
mailerRouter.use(requireAuth);

interface EffectiveSmtpSettings {
  source: "SMTP_ENV" | "SMTP_UI" | "DEMO_FALLBACK";
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function resolveEffectiveSmtp(): EffectiveSmtpSettings {
  const envHost = process.env.SMTP_HOST?.trim();
  if (envHost) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secureRaw = (process.env.SMTP_SECURE || "").trim().toLowerCase();
    return {
      source: "SMTP_ENV",
      host: envHost,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure: secureRaw === "true" || port === 465,
      user: process.env.SMTP_USER?.trim() || "",
      pass: process.env.SMTP_PASS || "",
      from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || "noreply@dbstudio.local",
    };
  }

  const ui = state.smtpConfig;
  if (ui && ui.enabled && ui.host?.trim()) {
    return {
      source: "SMTP_UI",
      host: ui.host.trim(),
      port: ui.port || 587,
      secure: Boolean(ui.secure),
      user: ui.user || "",
      pass: decryptSecret(ui.passEncrypted),
      from: ui.from?.trim() || ui.user || "noreply@dbstudio.local",
    };
  }

  return {
    source: "DEMO_FALLBACK",
    host: "",
    port: 587,
    secure: false,
    user: "",
    pass: "",
    from: "noreply@dbstudio.local",
  };
}

function appendSentEmailLog(entry: any) {
  let emails: any[] = [];
  if (fs.existsSync(SENT_EMAILS_FILE)) {
    try {
      emails = JSON.parse(fs.readFileSync(SENT_EMAILS_FILE, "utf-8")) || [];
    } catch {
      emails = [];
    }
  }
  emails.unshift(entry);
  if (emails.length > 100) emails = emails.slice(0, 100);
  const tmpFile = `${SENT_EMAILS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(emails, null, 2), { encoding: "utf-8", mode: 0o600 });
  fs.renameSync(tmpFile, SENT_EMAILS_FILE);
}

// Get effective & masked SMTP configuration (Admin only)
mailerRouter.get("/config", requireAdmin, (_req, res) => {
  const effective = resolveEffectiveSmtp();
  const ui = state.smtpConfig;
  res.json({
    activeSource: effective.source,
    envConfigured: Boolean(process.env.SMTP_HOST?.trim()),
    config: {
      enabled: Boolean(ui?.enabled),
      host: ui?.host || "",
      port: ui?.port || 587,
      secure: Boolean(ui?.secure),
      user: ui?.user || "",
      pass: maskSecretValue(decryptSecret(ui?.passEncrypted)),
      from: ui?.from || "",
    },
  });
});

// Save SMTP UI configuration (Admin only, password AES-256-GCM encrypted at rest)
mailerRouter.post("/config", requireAdmin, (req, res) => {
  try {
    const { enabled, host, port, secure, user, pass, from } = req.body || {};
    const parsedPort = Number(port || 587);
    if (!Number.isFinite(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      res.status(400).json({ error: "Ungültiger SMTP-Port (1–65535)." });
      return;
    }

    const previousPassEncrypted = state.smtpConfig?.passEncrypted || "";
    const passEncrypted =
      typeof pass === "string" && pass.length > 0 && pass !== MASKED_SECRET
        ? encryptSecret(pass)
        : pass === ""
          ? ""
          : previousPassEncrypted;

    state.smtpConfig = {
      enabled: Boolean(enabled),
      host: typeof host === "string" ? host.trim() : "",
      port: parsedPort,
      secure: Boolean(secure),
      user: typeof user === "string" ? user.trim() : "",
      passEncrypted,
      from: typeof from === "string" ? from.trim() : "",
    };
    persistServerState();

    const effective = resolveEffectiveSmtp();
    res.json({
      success: true,
      activeSource: effective.source,
      config: {
        ...state.smtpConfig,
        pass: maskSecretValue(decryptSecret(state.smtpConfig.passEncrypted)),
        passEncrypted: undefined,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Verify active SMTP connection via nodemailer
mailerRouter.post("/test", requireAdmin, async (_req, res) => {
  const smtp = resolveEffectiveSmtp();
  if (smtp.source === "DEMO_FALLBACK") {
    res.json({
      success: true,
      mode: "DEMO_FALLBACK",
      message: "Kein SMTP-Server in .env oder UI-Einstellungen aktiviert — Demo-Fallback ist aktiv.",
    });
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 8000,
    });
    await transporter.verify();
    res.json({
      success: true,
      mode: smtp.source,
      message: `SMTP-Verbindung zu ${smtp.host}:${smtp.port} erfolgreich verifiziert.`,
    });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      mode: smtp.source,
      error: `SMTP-Verbindung fehlgeschlagen: ${err.message}`,
    });
  }
});

// Get all sent emails
mailerRouter.get("/sent", (_req, res) => {
  try {
    if (!fs.existsSync(SENT_EMAILS_FILE)) {
      res.json([]);
      return;
    }
    const content = fs.readFileSync(SENT_EMAILS_FILE, "utf-8");
    res.json(JSON.parse(content) || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Send email: real nodemailer delivery when configured, with clean Demo fallback
mailerRouter.post("/send", async (req, res) => {
  try {
    const { to, subject, body, attachments, objectContext } = req.body || {};

    if (!to || typeof to !== "string" || !to.includes("@") || !to.includes(".")) {
      res.status(400).json({ error: "Ungültige E-Mail-Adresse des Empfängers." });
      return;
    }

    if (!subject || typeof subject !== "string") {
      res.status(400).json({ error: "E-Mail-Betreff darf nicht leer sein." });
      return;
    }

    const smtp = resolveEffectiveSmtp();
    const timestamp = new Date().toISOString();

    if (smtp.source !== "DEMO_FALLBACK") {
      try {
        const transporter = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
          connectionTimeout: 10000,
        });

        const formattedAttachments = Array.isArray(attachments)
          ? attachments
              .filter((att: any) => att && typeof att.filename === "string" && att.content)
              .map((att: any) => ({
                filename: sanitizeDownloadFilename(att.filename),
                content: String(att.content),
                contentType: typeof att.contentType === "string" ? att.contentType : undefined,
              }))
          : undefined;

        const info = await transporter.sendMail({
          from: smtp.from,
          to: to.trim(),
          subject: subject.trim(),
          text: typeof body === "string" ? body : "",
          attachments: formattedAttachments,
        });

        const liveLog = [
          `Connected to ${smtp.host}:${smtp.port} (TLS=${smtp.secure ? "SMTPS" : "STARTTLS"}) [${smtp.source}]`,
          `Envelope: <${smtp.from}> -> <${to.trim()}>`,
          `Message-ID: ${info.messageId}`,
          `Server response: ${info.response || "250 OK"}`,
        ];

        appendSentEmailLog({
          id: crypto.randomUUID(),
          messageId: info.messageId,
          to: to.trim(),
          from: smtp.from,
          subject: subject.trim(),
          body: typeof body === "string" ? body : "",
          attachments: attachments || [],
          objectContext: objectContext || null,
          timestamp,
          deliveryMode: smtp.source,
          securityLog: liveLog,
          status: "DELIVERED",
        });

        res.json({
          success: true,
          deliveryMode: smtp.source,
          messageId: info.messageId,
          recipient: to.trim(),
          timestamp,
          smtpLog: liveLog,
          status: "DELIVERED",
        });
        return;
      } catch (smtpErr: any) {
        res.status(502).json({
          error: `SMTP-Zustellung über ${smtp.host}:${smtp.port} fehlgeschlagen: ${smtpErr.message}`,
          deliveryMode: smtp.source,
        });
        return;
      }
    }

    // Demo fallback when no SMTP server is configured
    const domain = to.split("@")[1];
    const mailId = "msg-" + crypto.randomBytes(8).toString("hex") + "@db-studio-pro.local";
    const securityLog = [
      "[DEMO-FALLBACK] Kein produktiver SMTP-Host in .env oder System-Einstellungen konfiguriert.",
      `Target MX domain: ${domain}`,
      `Simulated envelope: <noreply@dbstudio.local> -> <${to.trim()}>`,
      `Local Queue-ID: ${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    ];

    appendSentEmailLog({
      id: crypto.randomUUID(),
      messageId: mailId,
      to: to.trim(),
      from: "noreply@dbstudio.local",
      subject: subject.trim(),
      body: typeof body === "string" ? body : "",
      attachments: attachments || [],
      objectContext: objectContext || null,
      timestamp,
      deliveryMode: "DEMO_FALLBACK",
      securityLog,
      status: "DEMO_QUEUED",
    });

    res.json({
      success: true,
      deliveryMode: "DEMO_FALLBACK",
      messageId: mailId,
      recipient: to.trim(),
      timestamp,
      smtpLog: securityLog,
      status: "DEMO_QUEUED",
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// JSON backup download router endpoint
export const backupRouter = Router();
backupRouter.use(requireAuth);

backupRouter.post("/download", (req, res) => {
  try {
    const { filename, content } = req.body || {};
    const safeFilename = sanitizeDownloadFilename(typeof filename === "string" ? filename : "backup.json");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.send(typeof content === "string" ? content : JSON.stringify(content ?? {}));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
