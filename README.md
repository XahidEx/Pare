# Pare

A calm, self-hosted subscription ledger. Know what hits your card before it does, catch silent price hikes, and plan for annual renewals without handing your bank login to anyone.

Built with **TanStack Start**, **Drizzle ORM**, **SQLite / libSQL**, **Better Auth**, and **Tailwind CSS v4**. Runs in a single Docker container with zero external database setup.

## Why Pare

Most subscription trackers are either bank-connected SaaS apps that want your credentials, or static CRUD tables that overwrite history whenever a service raises its price.

Pare focuses on the things that actually keep recurring spending under control:

- **Automatic price history** — Editing a billed price logs a dated snapshot so you can see every hike over time (`$12.99 -> $14.99 -> $16.99`).
- **Annual-spike forecast & sinking fund** — A 12-month cash-flow strip flags spike months caused by quarterly/annual bills and tells you one number to set aside monthly.
- **What-if pare mode (`W`)** — Check off subscriptions to preview monthly and yearly savings before cancelling.
- **Personal & household workspaces + splits** — Separate personal bills from household expenses, and track split shares (`1/2`, `1/4`, etc.).
- **Natural-language quick add (`⌘K` or `N`)** — Type `Netflix 17.99/mo on the 14th` or `Linear 10/mo trial 14d` and press Enter. Built-in local catalog includes direct cancellation URLs.
- **Local CSV / OFX statement importer** — Drop a bank or credit-card statement to detect recurring charges right in your browser. Nothing is uploaded until you pick what to import.
- **Offline-ready PWA & mobile layout** — Installable on iOS and Android home screens with self-hosted fonts (zero external CDN requests), IndexedDB ledger mirror, offline edit outbox with automatic server sync (`/api/v1/sync`), and a mobile bottom tab bar.
- **Locked by default & safe live backups** — Guided first-run setup with rate-limited auth (or opt into `PARE_LOCAL_MODE=true` for private VPN/Tailscale homelabs), tracked SQL migrations, and atomic live SQLite `VACUUM INTO` backups (`/api/v1/backup`).
- **Free exchange rates, alerts, REST & MCP in one process** — ECB rates via Frankfurter (no API key), daily deduplicated reminders via SMTP/Resend/ntfy/Gotify/Pushover/Webhooks, iCal `.ics` feeds, OpenAPI REST API, and a built-in Streamable HTTP MCP endpoint (`/api/mcp`).

## Quick start (Docker)

```bash
docker compose up -d
```

Open `http://localhost:3000`. On first boot, Pare walks you through creating your owner account, locks public sign-ups automatically, and lets you start blank or preload sample subscriptions.

All data lives in `./data/pare.db`.

### Deploying on a VPS (Oracle Cloud ARM64 / AMD64, Hetzner, etc.)

1. Point a domain (e.g. `https://pare.yourdomain.com`) through Caddy, Traefik, Nginx, or Cloudflare Tunnel to port `3000` (HTTPS is required for PWA install and offline Service Worker support).
2. Set `PARE_URL=https://pare.yourdomain.com` and `BETTER_AUTH_SECRET=$(openssl rand -hex 32)` in `docker-compose.yml`.
3. Run `docker compose up -d --build` (or pull the prebuilt multi-arch `ghcr.io/xahidex/pare:latest` image built by GitHub Actions).

## Local development

Requires Node 22+ and pnpm:

```bash
pnpm install
cp .env.example .env
pnpm dev
```

To skip login locally while developing:

```bash
PARE_LOCAL_MODE=true pnpm dev
```

## API & MCP

Generate a workspace API key in **Settings**, then pass it as a Bearer token:

```bash
# List subscriptions
curl -H "Authorization: Bearer pare_..." http://localhost:3000/api/v1/subscriptions

# Summary & 12-month forecast
curl -H "Authorization: Bearer pare_..." http://localhost:3000/api/v1/summary

# Built-in MCP (Streamable HTTP)
curl -X POST http://localhost:3000/api/mcp \
  -H "Authorization: Bearer pare_..." \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## License

MIT
