# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Pare (authentication bypass, SSRF, SQL injection, data exposure, etc.), please **do not** open a public GitHub issue.

Instead, report it privately using **GitHub Security Advisories** on this repository (`Security → Advisories → Report a vulnerability`), or email the maintainer directly with reproduction steps and impact. You'll get an acknowledgement as quickly as possible so a fix can be shipped before public disclosure.

## Self-Hosting Security Checklist

- Always run Pare behind HTTPS (Caddy, Traefik, Nginx, or Cloudflare Tunnel) when exposed beyond localhost.
- Set a strong 32-byte `BETTER_AUTH_SECRET` (`openssl rand -hex 32`) in your environment.
- Keep `PARE_ALLOW_SIGNUPS=false` (default) so registration locks automatically once your owner account is created.
- Keep `PARE_LOCAL_MODE=false` (default) whenever Pare is reachable on a public network.
- Restrict access to `/api/v1/backup` and your workspace API keys (`pare_...`), as they grant full access to your ledger.
