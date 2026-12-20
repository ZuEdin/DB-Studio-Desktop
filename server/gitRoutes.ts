import { Router, type Response } from "express";
import {
  decryptSecret,
  encryptSecret,
  maskSecretValue,
  requireAuth,
  type AuthenticatedRequest,
} from "./security";
import { persistServerState, state } from "./state";
import {
  buildGitAuthHeaders,
  callGitApi,
  getGitScopeKey,
  resolveGitParams,
} from "./gitProviderClient";

export const gitRouter = Router();

gitRouter.get("/config", requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const projectId = String(req.query.projectId || "default");
  const saved = state.gitRemotes[getGitScopeKey(req, projectId)];
  if (!saved) {
    res.json({ connected: false, provider: null, repoName: "", username: "", baseUrl: "", hasToken: false });
    return;
  }
  res.json({
    connected: saved.connected,
    provider: saved.provider,
    repoName: saved.repoName,
    username: saved.username,
    baseUrl: saved.baseUrl || "",
    token: maskSecretValue(decryptSecret(saved.tokenEncrypted)),
    hasToken: Boolean(saved.tokenEncrypted),
  });
});

gitRouter.post("/connect", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const projectId = String(req.body?.projectId || "default");
  const scopeKey = getGitScopeKey(req, projectId);

  if (req.body?.disconnect) {
    delete state.gitRemotes[scopeKey];
    persistServerState();
    res.json({ connected: false });
    return;
  }

  try {
    const params = await resolveGitParams(req, req.body || {});
    const headers = buildGitAuthHeaders(params.provider, params.token);

    let repoMeta: any;
    if (params.provider === "github") {
      const [owner, repo] = params.repoName.split("/");
      repoMeta = await callGitApi(`${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers,
      });
    } else {
      const encoded = encodeURIComponent(params.repoName);
      repoMeta = await callGitApi(`${params.baseUrl}/api/v4/projects/${encoded}`, { headers });
    }

    state.gitRemotes[scopeKey] = {
      projectId,
      provider: params.provider,
      repoName: params.repoName,
      username: params.username,
      baseUrl: params.baseUrl,
      tokenEncrypted: params.token ? encryptSecret(params.token) : "",
      connected: true,
      updatedAt: Date.now(),
    };
    persistServerState();

    res.json({
      connected: true,
      provider: params.provider,
      repoName: repoMeta?.full_name || repoMeta?.path_with_namespace || params.repoName,
      defaultBranch: repoMeta?.default_branch || "main",
      visibility: repoMeta?.visibility || (repoMeta?.private ? "private" : "public"),
      hasToken: Boolean(params.token),
    });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || "Git-Verbindung fehlgeschlagen." });
  }
});

gitRouter.post("/branches", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const params = await resolveGitParams(req, req.body || {});
    const headers = buildGitAuthHeaders(params.provider, params.token);

    if (req.body?.createBranch) {
      const newBranch = String(req.body.createBranch).trim();
      const baseBranch = String(req.body.baseBranch || "main").trim();
      if (!newBranch) throw new Error("Branch-Name erforderlich.");

      if (params.provider === "github") {
        const [owner, repo] = params.repoName.split("/");
        const refData = await callGitApi(
          `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
          { headers }
        );
        await callGitApi(
          `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ ref: `refs/heads/${newBranch}`, sha: refData?.object?.sha }),
          }
        );
      } else {
        const encoded = encodeURIComponent(params.repoName);
        await callGitApi(`${params.baseUrl}/api/v4/projects/${encoded}/repository/branches`, {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ branch: newBranch, ref: baseBranch }),
        });
      }
    }

    const [owner, repo] = params.repoName.split("/");
    const branchEndpoint =
      params.provider === "github"
        ? `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=50`
        : `${params.baseUrl}/api/v4/projects/${encodeURIComponent(params.repoName)}/repository/branches?per_page=50`;
    const rawBranches = await callGitApi(branchEndpoint, { headers });

    const branches = (Array.isArray(rawBranches) ? rawBranches : []).map((b: any) => ({
      name: b.name,
      isProtected: Boolean(b.protected),
      sha: b.commit?.sha || b.commit?.id || "",
      createdAt: Date.now(),
    }));
    res.json({ branches });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || "Branches konnten nicht geladen werden." });
  }
});

gitRouter.post("/pull", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const params = await resolveGitParams(req, req.body || {});
    const branch = String(req.body?.branch || "main");
    const headers = buildGitAuthHeaders(params.provider, params.token);
    const schemaPath = ".dbstudio/schema.json";

    let remoteSchema: any = null;
    let rawCommits: any[] = [];

    if (params.provider === "github") {
      const [owner, repo] = params.repoName.split("/");
      rawCommits = await callGitApi(
        `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=15`,
        { headers }
      );
      try {
        const fileRes = await callGitApi(
          `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${schemaPath}?ref=${encodeURIComponent(branch)}`,
          { headers }
        );
        if (fileRes?.content) remoteSchema = JSON.parse(Buffer.from(fileRes.content, "base64").toString("utf8"));
      } catch (e: any) {
        if (e?.status !== 404) throw e;
      }
    } else {
      const encoded = encodeURIComponent(params.repoName);
      rawCommits = await callGitApi(
        `${params.baseUrl}/api/v4/projects/${encoded}/repository/commits?ref_name=${encodeURIComponent(branch)}&per_page=15`,
        { headers }
      );
      try {
        const fileRes = await callGitApi(
          `${params.baseUrl}/api/v4/projects/${encoded}/repository/files/${encodeURIComponent(schemaPath)}?ref=${encodeURIComponent(branch)}`,
          { headers }
        );
        if (fileRes?.content) remoteSchema = JSON.parse(Buffer.from(fileRes.content, "base64").toString("utf8"));
      } catch (e: any) {
        if (e?.status !== 404) throw e;
      }
    }

    const commits = (Array.isArray(rawCommits) ? rawCommits : []).map((c: any) => ({
      sha: String(c.sha || c.id || "").slice(0, 7),
      message: c.commit?.message || c.title || c.message || "Commit",
      author: c.commit?.author?.name || c.author_name || params.username,
      timestamp: new Date(c.commit?.author?.date || c.created_at || Date.now()).getTime(),
      branch,
    }));

    res.json({ branch, commits, remoteSchema });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || "Git Pull fehlgeschlagen." });
  }
});

gitRouter.post("/push", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const params = await resolveGitParams(req, req.body || {});
    if (!params.token) throw new Error("Für Push/Commits ist ein gültiger Personal Access Token erforderlich.");
    const branch = String(req.body?.branch || "main");
    const commitMessage = String(req.body?.message || "chore(schema): update DB Studio Pro schema");
    const schemaJson = JSON.stringify(
      { tables: req.body?.tables || [], relationships: req.body?.relationships || [], updatedAt: new Date().toISOString() },
      null,
      2
    );
    const headers = buildGitAuthHeaders(params.provider, params.token);
    const schemaPath = ".dbstudio/schema.json";

    if (params.provider === "github") {
      const [owner, repo] = params.repoName.split("/");
      let existingSha: string | undefined;
      try {
        const current = await callGitApi(
          `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${schemaPath}?ref=${encodeURIComponent(branch)}`,
          { headers }
        );
        existingSha = current?.sha;
      } catch (e: any) {
        if (e?.status !== 404) throw e;
      }

      const pushed = await callGitApi(
        `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${schemaPath}`,
        {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: commitMessage,
            content: Buffer.from(schemaJson, "utf8").toString("base64"),
            branch,
            ...(existingSha ? { sha: existingSha } : {}),
          }),
        }
      );
      res.json({ success: true, sha: pushed?.commit?.sha?.slice(0, 7) || "pushed", branch });
      return;
    }

    const encoded = encodeURIComponent(params.repoName);
    let action: "create" | "update" = "create";
    try {
      await callGitApi(
        `${params.baseUrl}/api/v4/projects/${encoded}/repository/files/${encodeURIComponent(schemaPath)}?ref=${encodeURIComponent(branch)}`,
        { headers }
      );
      action = "update";
    } catch (e: any) {
      if (e?.status !== 404) throw e;
    }

    const pushed = await callGitApi(`${params.baseUrl}/api/v4/projects/${encoded}/repository/commits`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        branch,
        commit_message: commitMessage,
        actions: [{ action, file_path: schemaPath, content: schemaJson }],
      }),
    });
    res.json({ success: true, sha: String(pushed?.short_id || pushed?.id || "pushed"), branch });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || "Git Push fehlgeschlagen." });
  }
});

gitRouter.post("/pr", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const params = await resolveGitParams(req, req.body || {});
    if (!params.token) throw new Error("Für Pull/Merge Requests ist ein gültiger Personal Access Token erforderlich.");
    const { title, description, sourceBranch, targetBranch } = req.body || {};
    if (!title || !sourceBranch || !targetBranch) {
      throw new Error("Titel, Quell-Branch und Ziel-Branch sind erforderlich.");
    }
    const headers = buildGitAuthHeaders(params.provider, params.token);

    if (params.provider === "github") {
      const [owner, repo] = params.repoName.split("/");
      const pr = await callGitApi(
        `${params.baseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ title, body: description || "", head: sourceBranch, base: targetBranch }),
        }
      );
      res.json({ success: true, number: pr?.number, url: pr?.html_url, sha: pr?.head?.sha?.slice(0, 7) || "pr" });
      return;
    }

    const encoded = encodeURIComponent(params.repoName);
    const mr = await callGitApi(`${params.baseUrl}/api/v4/projects/${encoded}/merge_requests`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ title, description: description || "", source_branch: sourceBranch, target_branch: targetBranch }),
    });
    res.json({ success: true, number: mr?.iid, url: mr?.web_url, sha: String(mr?.sha || "mr").slice(0, 7) });
  } catch (err: any) {
    res.status(err?.status || 400).json({ error: err?.message || "PR/MR konnte nicht erstellt werden." });
  }
});
