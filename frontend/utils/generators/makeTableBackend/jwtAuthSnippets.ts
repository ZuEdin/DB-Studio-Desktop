/**
 * Fail-closed HS256 JWT verification helpers for generated backends
 * (Python/FastAPI, Node/Express, Laravel 12, .NET 10).
 *
 * Security rules (Audit B3):
 *  - NEVER trust unsigned `X-User-Role` headers.
 *  - NEVER accept `Bearer dummy-jwt-token-for-*` tokens.
 *  - Require a server-side `JWT_SECRET` (>= 16 chars); fail closed when unset.
 *  - Verify HS256 HMAC signature in constant time and check `exp` if present.
 */

export const PYTHON_JWT_ACTOR_HELPER = `
import base64 as _jwt_b64
import hashlib as _jwt_hashlib
import hmac as _jwt_hmac
import os as _jwt_os
import time as _jwt_time


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return _jwt_b64.urlsafe_b64decode(segment + padding)


def _verify_jwt_actor(request: Request) -> Dict[str, Any]:
    secret = (_jwt_os.getenv("JWT_SECRET") or "").strip()
    if len(secret) < 16:
        return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
    auth = request.headers.get("authorization") or ""
    if not auth.startswith("Bearer "):
        return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
    token = auth[7:].strip()
    parts = token.split(".")
    if len(parts) != 3:
        return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
    try:
        header = json.loads(_b64url_decode(parts[0]).decode("utf-8"))
        if header.get("alg") != "HS256":
            return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
        signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
        expected_sig = _jwt_hmac.new(secret.encode("utf-8"), signing_input, _jwt_hashlib.sha256).digest()
        actual_sig = _b64url_decode(parts[2])
        if not _jwt_hmac.compare_digest(expected_sig, actual_sig):
            return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
        payload = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
        exp = payload.get("exp")
        if exp is not None and float(exp) < _jwt_time.time():
            return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
        role = str(payload.get("role") or "user").strip().lower()
        actor_id = str(payload.get("sub") or payload.get("username") or "authenticated").strip()
        return {
            "id": actor_id,
            "role": role,
            "is_admin": role in ("admin", "administrator"),
            "authenticated": True,
        }
    except Exception:
        return {"id": "anonymous", "role": "guest", "is_admin": False, "authenticated": False}
`;

export const NODE_JWT_ACTOR_HELPER = `
function verifyJwtActor(req) {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (secret.length < 16) {
    return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
  }
  const auth = String(req.headers.authorization || '');
  if (!auth.startsWith('Bearer ')) {
    return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
  }
  const token = auth.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
  }
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (header.alg !== 'HS256') {
      return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
    }
    const expected = crypto.createHmac('sha256', secret).update(\`\${parts[0]}.\${parts[1]}\`).digest();
    const actual = Buffer.from(parts[2], 'base64url');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
    }
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (payload.exp !== undefined && Number(payload.exp) < Math.floor(Date.now() / 1000)) {
      return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
    }
    const role = String(payload.role || 'user').trim().toLowerCase();
    const id = String(payload.sub || payload.username || 'authenticated').trim();
    return { id, role, isAdmin: role === 'admin' || role === 'administrator', authenticated: true };
  } catch {
    return { id: 'anonymous', role: 'guest', isAdmin: false, authenticated: false };
  }
}
`;

export const LARAVEL_JWT_ACTOR_METHODS = `
    private function base64UrlDecode(string $segment): string {
        $rem = strlen($segment) % 4;
        if ($rem > 0) $segment .= str_repeat('=', 4 - $rem);
        return (string) base64_decode(strtr($segment, '-_', '+/'), true);
    }

    private function verifyJwtActor(Request $request): array {
        $secret = trim((string) env('JWT_SECRET', ''));
        if (strlen($secret) < 16) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $auth = (string) $request->header('Authorization', '');
        if (!str_starts_with($auth, 'Bearer ')) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $parts = explode('.', trim(substr($auth, 7)));
        if (count($parts) !== 3) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $header = json_decode($this->base64UrlDecode($parts[0]), true);
        if (!is_array($header) || ($header['alg'] ?? '') !== 'HS256') {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $expected = hash_hmac('sha256', $parts[0] . '.' . $parts[1], $secret, true);
        $actual = $this->base64UrlDecode($parts[2]);
        if (!hash_equals($expected, $actual)) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $payload = json_decode($this->base64UrlDecode($parts[1]), true);
        if (!is_array($payload)) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        if (isset($payload['exp']) && (int) $payload['exp'] < time()) {
            return ['id' => 'anonymous', 'role' => 'guest', 'is_admin' => false, 'authenticated' => false];
        }
        $role = strtolower(trim((string) ($payload['role'] ?? 'user')));
        $id = trim((string) ($payload['sub'] ?? $payload['username'] ?? 'authenticated'));
        return [
            'id' => $id,
            'role' => $role,
            'is_admin' => in_array($role, ['admin', 'administrator'], true),
            'authenticated' => true,
        ];
    }
`;

export const DOTNET_JWT_ACTOR_METHODS = `
        private static byte[] Base64UrlDecode(string segment)
        {
            var s = segment.Replace('-', '+').Replace('_', '/');
            var pad = s.Length % 4;
            if (pad > 0) s = s.PadRight(s.Length + (4 - pad), '=');
            return Convert.FromBase64String(s);
        }

        private (string Id, string Role, bool IsAdmin, bool Authenticated) VerifyJwtActor()
        {
            var secret = (Environment.GetEnvironmentVariable("JWT_SECRET") ?? "").Trim();
            if (secret.Length < 16) return ("anonymous", "guest", false, false);
            var auth = Request.Headers["Authorization"].FirstOrDefault() ?? "";
            if (!auth.StartsWith("Bearer ")) return ("anonymous", "guest", false, false);
            var parts = auth[7..].Trim().Split('.');
            if (parts.Length != 3) return ("anonymous", "guest", false, false);
            try
            {
                using var headerDoc = JsonDocument.Parse(Base64UrlDecode(parts[0]));
                if (!headerDoc.RootElement.TryGetProperty("alg", out var algEl) || algEl.GetString() != "HS256")
                    return ("anonymous", "guest", false, false);
                using var hmac = new System.Security.Cryptography.HMACSHA256(Encoding.UTF8.GetBytes(secret));
                var expected = hmac.ComputeHash(Encoding.ASCII.GetBytes($"{parts[0]}.{parts[1]}"));
                var actual = Base64UrlDecode(parts[2]);
                if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(expected, actual))
                    return ("anonymous", "guest", false, false);
                using var payloadDoc = JsonDocument.Parse(Base64UrlDecode(parts[1]));
                var root = payloadDoc.RootElement;
                if (root.TryGetProperty("exp", out var expEl) && expEl.TryGetInt64(out var expSec) && expSec < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                    return ("anonymous", "guest", false, false);
                var role = (root.TryGetProperty("role", out var roleEl) ? roleEl.GetString() : "user")?.Trim().ToLowerInvariant() ?? "user";
                var id = (root.TryGetProperty("sub", out var subEl) ? subEl.GetString() : (root.TryGetProperty("username", out var uEl) ? uEl.GetString() : "authenticated")) ?? "authenticated";
                return (id, role, role is "admin" or "administrator", true);
            }
            catch
            {
                return ("anonymous", "guest", false, false);
            }
        }
`;
