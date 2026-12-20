import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";

// Import modular routers
import { authRouter, chatRouter, adRouter } from "./server/authRoutes";
import { dbRouter } from "./server/dbRoutes";
import { projectRouter } from "./server/projectRoutes";
import { deployRouter } from "./server/deployRoutes";
import { apiRouter } from "./server/apiRoutes";
import { mailerRouter, backupRouter } from "./server/mailerRoutes";
import { aiRouter } from "./server/aiRoutes";
import { reportRouter } from "./server/reportRoutes";
import { webhookRouter } from "./server/webhookRoutes";
import { gitRouter } from "./server/gitRoutes";
import { accessRouter } from "./server/accessRoutes";
import { attachOptionalAuth } from "./server/security";
import { setupCollabWebSocket } from "./server/collabWsServer";

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  // Global parsing middleware (retain rawBody buffer for HMAC signature verification)
  app.use(
    express.json({
      limit: "50mb",
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  // Base API Health Check Endpoint (public)
  app.get("/api/health", (_req, res) => {
    res.json({
      Status: "ok",
      Service: "DB Studio Pro Live Backend Engine",
      Version: "2.5.0",
      Environment: "Production Cloud Engine",
      Features: ["TeamProjects", "LiveDeployment", "DynamicRunnerPorts", "Auth", "Webhooks", "CollabWS", "GitSync", "AccessMigration"]
    });
  });

  // Attach verified auth identity (if Bearer token present) to all /api requests
  app.use("/api", attachOptionalAuth);

  // Mount API Routers
  app.use("/api/auth", authRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/ad", adRouter);
  app.use("/api/db", dbRouter);
  app.use("/api/deploy", deployRouter);
  app.use("/api/backend-apis", apiRouter);
  app.use("/api/mailer", mailerRouter);
  app.use("/api/backup", backupRouter);
  app.use("/api/reports", reportRouter);
  app.use("/api/webhooks", webhookRouter);
  app.use("/api/git", gitRouter);
  app.use("/api/access", accessRouter);

  // Mount remaining project and AI assistant routes directly to /api
  app.use("/api", projectRouter);
  app.use("/api", aiRouter);

  // Fallback 404 handler for missing /api/ endpoints so Vite SPA fallback doesn't return 200 OK HTML
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: `API endpoint ${req.originalUrl} nicht gefunden` });
      return;
    }
    next();
  });

  // Attach live WebSocket collaboration engine onto the port 3000 HTTP server
  setupCollabWebSocket(httpServer);

  // Vite middleware for development vs static asset serving in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      root: path.join(process.cwd(), "frontend"),
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "frontend", "dist");
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server & WebSocket running on http://localhost:${PORT}`);
  });
}

startServer();
