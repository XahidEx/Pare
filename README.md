# Pare

A calm, self-hosted subscription ledger. Know what hits your card before it does, catch silent price hikes, and plan ahead for annual renewals without handing your bank login to anyone.

Runs in a single Docker container on embedded SQLite with zero external database setup. Built with **TanStack Start**, **Drizzle ORM**, **Better Auth**, and **Tailwind CSS v4**.

<p align="center">
  <img src="docs/screenshots/desktop-ledger.png" alt="Pare desktop ledger showing monthly commitment, 12-month cash outflow chart, trial and cancellation alerts, and subscriptions" width="100%" />
</p>

<details>
  <summary>Mobile PWA view (390×844)</summary>
  <p align="center">
    <img src="docs/screenshots/mobile-ledger.png" alt="Pare mobile PWA ledger view with website icons and bottom navigation bar" width="320" />
  </p>
</details>

---

## Features

- **Automatic price history** — Editing a subscription's billed price automatically records a dated snapshot so you can track every price hike over time (`$12.99 → $14.99 → $16.99`) and see percentage deltas right in the ledger.
- **Annual-spike forecast & sinking fund** — A 12-month cash-flow bar strip highlights months where quarterly or annual renewals spike above average, and calculates one monthly sinking-fund reserve so annual bills never surprise you.
- **What-if pare mode (`W`)** — Check off subscriptions to preview monthly and yearly savings before cancelling.
- **Personal & household workspaces + splits** — Separate personal expenses from shared household or studio bills, and track per-subscription cost splits (`1/2`, `1/4`, etc.).
- **Natural-language quick add (`⌘K` or `N`)** — Type `Netflix 17.99/mo on the 14th` or `Linear 10/mo trial 14d` and hit Enter. Includes a local catalog with direct cancellation URLs.
- **Privacy-safe website icons** — Fetches site icons once on your server (`/api/icon?domain=...`), caches them locally on disk (`/app/data/icons/`), and serves them offline in the PWA so your browser never pings third-party favicon APIs.
- **Offline-ready mobile PWA** — Installable on iOS and Android home screens with self-hosted fonts (zero external CDN requests), IndexedDB ledger mirroring, and an offline edit outbox that syncs automatically via `/api/v1/sync` when reconnected.
- **Lossless migration & local statement import** — Import existing JSON exports from **SubTrackr** or **Pare**, or drop a bank/credit-card CSV/OFX statement to detect recurring charges entirely in your browser.
- **Locked by default & safe live backups** — Guided first-run setup creates your owner account and automatically locks public sign-ups (`PARE_ALLOW_SIGNUPS=false`), with rate-limited auth, tracked SQL migrations, and atomic live SQLite `VACUUM INTO` backups (`/api/v1/backup`).
- **Free FX, alerts, iCal, REST & built-in MCP** — API-key-free ECB exchange rates (Frankfurter), daily deduplicated reminders via **ntfy**, **Gotify**, **Pushover**, **Discord/Slack/Webhooks**, and **Email (SMTP / Resend)**, tokenized `.ics` calendar feeds, OpenAPI REST endpoints, and a built-in Streamable HTTP MCP server (`/api/mcp`) inside the same process.

---

## Quick start (Docker)

Multi-arch images (`linux/amd64` and `linux/arm64` — works out of the box on x86_64 servers, Raspberry Pi, and Oracle Cloud Ampere) are published to GitHub Container Registry:

```yaml
services:
  pare:
    image: ghcr.io/xahidex/pare:latest
    container_name: pare
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - PARE_URL=https://pare.yourdomain.com
      - DATABASE_URL=file:/app/data/pare.db
      - BETTER_AUTH_SECRET=replace-with-output-of-openssl-rand-hex-32
      - PARE_ALLOW_SIGNUPS=false
      - PARE_LOCAL_MODE=false
```

```bash
docker compose up -d
```

Put port `3000` behind Caddy, Traefik, Nginx, or Cloudflare Tunnel for HTTPS (required by browsers for PWA install and offline Service Worker support). On first visit, Pare opens `/setup` to create your account and locks sign-ups immediately after.

To build from source instead of pulling the prebuilt image:

```bash
git clone https://github.com/XahidEx/Pare.git pare
cd pare
docker compose up -d --build
```

---

## Migrating from SubTrackr

1. In SubTrackr, export your subscriptions as **JSON**.
2. In Pare, open **Import → SubTrackr / Pare JSON**.
3. Drop the `.json` file (or paste it directly), review the preview, and import.

Start dates, renewal dates, schedules, currencies, splits, autopay flags, categories, usage, tags, and notes are preserved automatically.

---

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PARE_URL` | `http://localhost:3000` | Public HTTPS URL where Pare is reached (used for auth callbacks, iCal links, and API snippets). |
| `DATABASE_URL` | `file:/app/data/pare.db` | Local SQLite file path (recommended) or remote libSQL/Turso URL. |
| `BETTER_AUTH_SECRET` | auto-generated in `./data/.auth-secret` | 32-byte hex secret (`openssl rand -hex 32`) for signing session cookies. |
| `PARE_ALLOW_SIGNUPS` | `false` | Public sign-ups lock automatically after the first owner account exists. Set `true` only to allow open registration. |
| `PARE_LOCAL_MODE` | `false` | Set `true` **only** on private LAN/Tailscale networks if you want single-user mode without login. |
| `PARE_SEED_DEMO` | `false` | In local mode, set `true` to seed realistic sample subscriptions on first boot. |
| `PARE_DEFAULT_CURRENCY` | `USD` | Default ISO 4217 currency code for newly created workspaces. |
| `PUID` / `PGID` | `1000` / `1000` | User/group ID used by the Docker entrypoint for `/app/data` ownership. |

---

## REST API & built-in MCP

Create a workspace API key in **Settings**, then pass it as a Bearer token:

```bash
# List subscriptions
curl -H "Authorization: Bearer pare_..." https://pare.yourdomain.com/api/v1/subscriptions

# Summary, sinking fund, and 12-month forecast
curl -H "Authorization: Bearer pare_..." https://pare.yourdomain.com/api/v1/summary

# Live atomic SQLite backup (.db)
curl -H "Authorization: Bearer pare_..." -o pare-backup.db https://pare.yourdomain.com/api/v1/backup

# OpenAPI 3.1 spec
curl https://pare.yourdomain.com/api/v1/openapi/json

# Built-in MCP server (Streamable HTTP JSON-RPC)
curl -X POST https://pare.yourdomain.com/api/mcp \
  -H "Authorization: Bearer pare_..." \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

---

## Local development

Requires Node 22+ and pnpm 10+:

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Skip login locally with sample data while developing:

```bash
PARE_LOCAL_MODE=true PARE_SEED_DEMO=true pnpm dev
```

Run checks:

```bash
pnpm test
pnpm typecheck
pnpm build
```

## Contributing & Security

- Contributions are welcome—see [CONTRIBUTING.md](CONTRIBUTING.md).
- To report a security issue privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
