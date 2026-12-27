<p align="left">
  <img src="public/icons/icon.svg" alt="Pare logo" width="44" height="44" />
</p>

# Pare

A self-hosted subscription ledger. Keep track of recurring charges, spot price increases over time, and plan ahead for quarterly or annual renewals in a single Docker container backed by SQLite.

**[Live demo (no sign-up required)](https://pare.xahidex.com/demo)** · **[Homepage](https://pare.xahidex.com)** · Built with TanStack Start, Drizzle ORM, Better Auth, and Tailwind CSS v4.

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

## What it does

- **Price history:** Whenever you change a subscription's price, Pare saves a dated snapshot so you can see increases over time (`$12.99 → $14.99 → $16.99`) and percentage changes in the ledger.
- **12-month forecast & sinking fund:** Maps renewals across the next year, flags months where annual or quarterly bills spike above your average, and works out a single monthly amount to set aside for infrequent charges.
- **What-if pare mode (`W`):** Check off subscriptions to preview monthly and annual savings before you cancel anything.
- **Workspaces & splits:** Keep personal subscriptions separate from shared household or studio bills, with per-item splits (`1/2`, `1/4`, etc.).
- **Quick add (`⌘K` or `N`):** Add entries in plain text (like `Netflix 17.99/mo on the 14th` or `Linear 10/mo trial 14d`) with a built-in service catalog and direct cancellation links.
- **Local icon cache:** Fetches service favicons once on the server (`/api/icon?domain=...`) and caches them in `/app/data/icons/`, so your browser never calls third-party icon APIs.
- **Offline mobile PWA:** Installable on iOS and Android with self-hosted fonts, IndexedDB caching, and an offline edit queue that syncs via `/api/v1/sync` once you're back online.
- **Imports & backups:** Import JSON exports or scan bank CSV/OFX statements locally in your browser from **Settings → Import**, and pull live SQLite backups (`VACUUM INTO`) from `/api/v1/backup`.
- **Single-user safe by default:** First visit opens `/setup` to create your account and locks public registration (`PARE_ALLOW_SIGNUPS=false`). Auth endpoints are rate-limited and schema upgrades run through tracked SQL migrations.
- **FX, reminders, iCal, REST & MCP:** ECB exchange rates via Frankfurter (no API key needed), daily deduplicated alerts over ntfy, Gotify, Pushover, webhooks (Discord/Slack), or email (SMTP / Resend), tokenized `.ics` calendar feeds, an OpenAPI REST API, and an embedded Streamable HTTP MCP server at `/api/mcp`.

---

## Quick start (Docker)

Multi-arch images (`linux/amd64` and `linux/arm64`) are published to GitHub Container Registry:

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

Put port `3000` behind Caddy, Traefik, Nginx, or a Cloudflare Tunnel so browsers serve it over HTTPS (needed for PWA install and the offline Service Worker). On first visit, open `/setup` to create your account.

To build from source instead:

```bash
git clone https://github.com/XahidEx/Pare.git pare
cd pare
docker compose up -d --build
```

---

## Configuration

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PARE_URL` | `http://localhost:3000` | Public URL where Pare is reached (used for auth callbacks, iCal links, and API snippets). |
| `DATABASE_URL` | `file:/app/data/pare.db` | Local SQLite file path or remote libSQL / Turso URL. |
| `BETTER_AUTH_SECRET` | auto-generated in `./data/.auth-secret` | 32-byte hex secret (`openssl rand -hex 32`) for signing session cookies. |
| `PARE_ALLOW_SIGNUPS` | `false` | Public sign-ups lock once the first owner account exists. Set `true` only to allow open registration. |
| `PARE_PUBLIC_SITE` | `false` | Set `true` on a public demo deployment to show the Pare homepage to signed-out visitors at `/` and enable the in-browser `/demo` sandbox. |
| `PARE_LOCAL_MODE` | `false` | Set `true` only on private LAN or Tailscale networks to run without login. |
| `PARE_SEED_DEMO` | `false` | In local mode, seeds sample subscriptions on first boot. |
| `PARE_DEFAULT_CURRENCY` | `USD` | Default ISO 4217 currency for newly created workspaces. |
| `PUID` / `PGID` | `1000` / `1000` | User and group ID used by the Docker entrypoint for `/app/data`. |

---

## REST API & MCP

Create a workspace API key in **Settings**, then send it as a Bearer token:

```bash
# List subscriptions
curl -H "Authorization: Bearer pare_..." https://pare.yourdomain.com/api/v1/subscriptions

# Summary, sinking fund, and 12-month forecast
curl -H "Authorization: Bearer pare_..." https://pare.yourdomain.com/api/v1/summary

# Live SQLite backup (.db)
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

To skip login locally and preload sample data:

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

- Pull requests and bug reports are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).
- For security vulnerabilities, please report privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
