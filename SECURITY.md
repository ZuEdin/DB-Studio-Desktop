# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `2.6.x` (Public Beta) | Yes |
| `< 2.6.0` | No |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them responsibly via:
- **GitHub Security Advisories** (preferred): open a private vulnerability report in the repository's *Security* tab at `https://github.com/ZuEdin/DB-Studio-Desktop/security/advisories/new`.
- If private advisories are unavailable, contact the maintainer directly via the repository profile.

Please include:
1. Affected component (Desktop UI, Rust/Tauri core, CLI, or a specific generated backend/frontend stack)
2. Steps to reproduce or a minimal proof of concept
3. Expected vs. actual security impact

## Response Targets

- **Acknowledgement:** within 72 hours
- **Triage & severity assessment:** within 7 days
- **Fix & coordinated disclosure:** as soon as a verified patch and regression test are available

## Security Architecture Notes

- **CSP:** The desktop app enforces a strict Content Security Policy without `unsafe-eval`. Formulas, conditions, and scripts are evaluated via a recursive parser (`frontend/utils/safeExpressionParser.ts`).
- **Secrets & Passwords:** Connection secrets use the operating system keyring; local user passwords use Argon2id with random salts (`OsRng`).
- **Generated Backends:** Authentication is fail-closed (`JWT_SECRET` required, HS256 constant-time signature verification, no unsigned role-header bypasses).
- **LAN Team Server:** Binds to `127.0.0.1` by default, disables HTTP when HTTPS is enabled, and requires a per-session 256-bit pairing token.
