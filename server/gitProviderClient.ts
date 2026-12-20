import { assertSafeExternalUrl, decryptSecret, type AuthenticatedRequest } from "./security";
import { state } from "./state";

export interface GitResolvedParams {
  provider: "github" | "gitlab";
  repoName: string;
  username: string;
  baseUrl: string;
  token: string;
}

export function getGitScopeKey(req: AuthenticatedRequest, projectId: string): string {
  const userKey = req.authUser?.sub || "default";
  return `${userKey}:${projectId || "default"}`;
}

export async function resolveGitParams(
  req: AuthenticatedRequest,
  body: Record<string, any>
): Promise<GitResolvedParams> {
  const projectId = String(body.projectId || "default");
  const saved = state.gitRemotes[getGitScopeKey(req, projectId)];

  const provider = (body.provider || saved?.provider) as "github" | "gitlab";
  if (provider !== "github" && provider !== "gitlab") {
    throw new Error("Provider muss 'github' oder 'gitlab' sein.");
  }

  const repoName = String(body.repoName || saved?.repoName || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  if (!repoName || !repoName.includes("/")) {
    throw new Error("Repository-Pfad muss im Format 'owner/repo' angegeben werden.");
  }

  const rawBaseUrl = String(
    body.baseUrl ||
      saved?.baseUrl ||
      (provider === "github" ? "https://api.github.com" : "https://gitlab.com")
  )
    .trim()
    .replace(/\/+$/, "");

  await assertSafeExternalUrl(rawBaseUrl);

  const rawToken =
    typeof body.token === "string" && body.token.trim() && !body.token.includes("••")
      ? body.token.trim()
      : decryptSecret(saved?.tokenEncrypted);

  return {
    provider,
    repoName,
    username: String(body.username || saved?.username || "git-developer").trim(),
    baseUrl: rawBaseUrl,
    token: rawToken,
  };
}

export async function callGitApi(url: string, init: RequestInit): Promise<any> {
  await assertSafeExternalUrl(url);
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const errMsg = data?.message || data?.error || `HTTP ${res.status}`;
    const err: any = new Error(errMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function buildGitAuthHeaders(
  provider: "github" | "gitlab",
  token: string
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "DBStudioPro-GitSync/2.5",
  };
  if (token) {
    if (provider === "github") {
      headers.Authorization = `Bearer ${token}`;
      headers["X-GitHub-Api-Version"] = "2022-11-28";
    } else {
      headers["PRIVATE-TOKEN"] = token;
    }
  }
  return headers;
}
